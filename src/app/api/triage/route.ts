import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { runTriageAgent } from "@/lib/agents/triageAgent";
import {
  buildErBrief,
  buildPmRahatNotice,
  generateReceiptCode,
} from "@/lib/agents/rightsAgent";
import {
  detectRoadContext,
  enrichWithOsrmRoute,
  fetchLiveOsmHospitals,
  haversineKm,
} from "@/lib/geo";
import {
  OFFLINE_FIRST_AID_RULES,
  OFFLINE_HOSPITALS,
} from "@/lib/offlineData";
import { prisma } from "@/lib/prisma";
import type {
  FirstAidStep,
  HospitalCandidate,
  InjuryCode,
  TriageResult,
} from "@/lib/types";

const RequestSchema = z.object({
  transcript: z.string().max(1500).default(""),
  language: z.enum(["hi", "en"]).default("hi"),
  lat: z.number().nullable().optional(),
  lng: z.number().nullable().optional(),
  presetTags: z
    .array(
      z.enum([
        "BLEEDING",
        "UNCONSCIOUS",
        "HELMET_ON",
        "NOT_BREATHING",
        "TRAPPED",
        "FRACTURE",
        "SHOCK",
        "MULTIPLE_VICTIMS",
      ])
    )
    .optional()
    .default([]),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = RequestSchema.parse(body);

    // Agent 1: Intake & Triage (Groq free tier with deterministic fallback)
    const { output: triage, usedAi, note: aiErrorNote } = await runTriageAgent(
      parsed.transcript || parsed.presetTags.join(", "),
      parsed.language,
      parsed.presetTags
    );

    const hasGps =
      typeof parsed.lat === "number" && typeof parsed.lng === "number";

    // Run Road Context + Live Hospital Lookup in parallel when GPS is available
    const [roadCtx, liveHospitals] = hasGps
      ? await Promise.all([
          detectRoadContext(
            parsed.lat!,
            parsed.lng!,
            triage.highwayHint ?? parsed.transcript
          ),
          fetchLiveOsmHospitals(parsed.lat!, parsed.lng!, 12000),
        ])
      : [
          {
            isNationalHwy: triage.isHighwayMentioned,
            highwayRef: triage.highwayHint ?? null,
            locationLabel: null,
          },
          [] as HospitalCandidate[],
        ];

    // Agent 2: Grounded First-Aid Rules (DB-first, offline fallback second)
    let rulePool: FirstAidStep[] = OFFLINE_FIRST_AID_RULES;
    const dbReady =
      Boolean(process.env.DATABASE_URL) &&
      !process.env.DATABASE_URL?.includes("USER:PASSWORD");

    if (dbReady) {
      try {
        const dbRules = await prisma.firstAidRule.findMany({
          orderBy: { priority: "asc" },
        });
        if (dbRules.length > 0) {
          rulePool = dbRules.map((r) => ({
            code: r.code,
            category: r.category,
            priority: r.priority,
            iconKey: r.iconKey,
            titleEn: r.titleEn,
            titleHi: r.titleHi,
            stepEn: r.stepEn,
            stepHi: r.stepHi,
            warningEn: r.warningEn ?? undefined,
            warningHi: r.warningHi ?? undefined,
          }));
        }
      } catch {
        // Keep OFFLINE_FIRST_AID_RULES
      }
    }

    const codeSet = new Set<string>(["SCENE_SAFE", ...triage.recommendedFirstAidCodes]);
    const firstAidSteps = rulePool
      .filter((r) => codeSet.has(r.code))
      .sort((a, b) => a.priority - b.priority);

    // Agent 3: Hospital Routing & Selection (Live OSM -> Neon DB -> Local Cache)
    let hospitals = liveHospitals;
    if (hospitals.length === 0) {
      let fallbackSource: HospitalCandidate["source"] = "OFFLINE_CACHE";
      let baseRows = OFFLINE_HOSPITALS;

      if (dbReady) {
        try {
          const rows = await prisma.hospital.findMany({ take: 50 });
          if (rows.length > 0) {
            fallbackSource = "DB_SEED";
            baseRows = rows.map((r) => ({
              id: r.id,
              name: r.name,
              city: r.city,
              state: r.state,
              corridor: r.corridor ?? "",
              lat: r.lat,
              lng: r.lng,
              phone: r.phone ?? "",
              traumaLevel: r.traumaLevel,
              isPmRahatReady: r.isPmRahatReady,
              hasEmergency: r.hasEmergency,
            }));
          }
        } catch {
          // Keep OFFLINE_HOSPITALS
        }
      }

      hospitals = baseRows
        .map((h) => ({
          ...h,
          source: fallbackSource,
          distanceKm: hasGps
            ? Number(haversineKm(parsed.lat!, parsed.lng!, h.lat, h.lng).toFixed(1))
            : 0,
          etaMinutes: null,
          routeGeoJson: null,
          confidenceNote:
            "Verified corridor trauma centre — call ahead to confirm ICU availability",
        }))
        .sort((a, b) => a.distanceKm - b.distanceKm)
        .slice(0, 3);
    }

    if (hasGps && hospitals.length > 0) {
      hospitals = await Promise.all(
        hospitals.map((h, i) =>
          i < 2 ? enrichWithOsrmRoute(parsed.lat!, parsed.lng!, h) : Promise.resolve(h)
        )
      );
    }

    const isNationalHwy = roadCtx.isNationalHwy || triage.isHighwayMentioned;
    const recommendedCall: "1033" | "108" | "112" = isNationalHwy
      ? "1033"
      : triage.injuryTags.includes("TRAPPED")
        ? "112"
        : "108";

    const topHospital = hospitals[0] ?? null;
    const erBrief = buildErBrief({
      severity: triage.severity,
      victimCount: triage.victimCount,
      vehicleType: triage.vehicleType,
      injuryTags: triage.injuryTags as InjuryCode[],
      lat: parsed.lat,
      lng: parsed.lng,
      highwayRef: roadCtx.highwayRef,
      locationLabel: roadCtx.locationLabel,
      topHospital,
      recommendedCall,
    });

    // Save incident + Rah-Veer receipt to Neon Postgres when configured
    let incidentId: string | null = null;
    const receiptCode = generateReceiptCode();

    if (dbReady) {
      try {
        const nowIso = new Date().toISOString();
        const pmNotice = buildPmRahatNotice({
          hospitalName: topHospital?.name ?? "Nearest Trauma Hospital",
          locationLabel: roadCtx.locationLabel,
          highwayRef: roadCtx.highwayRef,
          injuryTags: triage.injuryTags as InjuryCode[],
          timestampIso: nowIso,
        });

        const validSeedId =
          topHospital?.source === "DB_SEED" ? topHospital.id : null;

        const saved = await prisma.incident.create({
          data: {
            mode: usedAi ? "ONLINE_AI" : "RULE_FALLBACK",
            language: parsed.language,
            rawTranscript: parsed.transcript || null,
            lat: parsed.lat ?? null,
            lng: parsed.lng ?? null,
            locationLabel: roadCtx.locationLabel,
            highwayRef: roadCtx.highwayRef,
            isNationalHwy,
            recommendedCall,
            injuryTagsJson: JSON.stringify(triage.injuryTags),
            triageSummaryEn: triage.triageSummaryEn,
            triageSummaryHi: triage.triageSummaryHi,
            erBrief,
            selectedHospId: validSeedId,
            selectedHospName: topHospital?.name ?? null,
            receipt: {
              create: {
                receiptCode,
                hospitalName: topHospital?.name ?? "Nearest Trauma Hospital",
                pmRahatNotice: pmNotice,
              },
            },
          },
        });
        incidentId = saved.id;
      } catch (dbErr) {
        console.warn("Incident DB save skipped:", dbErr);
      }
    }

    const response: TriageResult = {
      mode: usedAi ? "ONLINE_AI" : "RULE_FALLBACK",
      language: parsed.language,
      rawTranscript: parsed.transcript,
      injuryTags: triage.injuryTags as InjuryCode[],
      severity: triage.severity,
      victimCount: triage.victimCount,
      vehicleType: triage.vehicleType,
      triageSummaryEn: triage.triageSummaryEn,
      triageSummaryHi: triage.triageSummaryHi,
      erBrief,
      recommendedCall,
      isNationalHwy,
      highwayRef: roadCtx.highwayRef,
      locationLabel: roadCtx.locationLabel,
      firstAidSteps,
      hospitals,
      incidentId,
      receiptCode,
      aiErrorNote: aiErrorNote ?? null,
    };

    return NextResponse.json(response);
  } catch (err) {
    console.error("/api/triage error:", err);
    return NextResponse.json(
      { error: "Unable to process crash triage request." },
      { status: 400 }
    );
  }
}
