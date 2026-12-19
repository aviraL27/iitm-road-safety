import { z } from "zod";
import type { InjuryCode, Lang } from "../types";

const INJURY_VALUES: [InjuryCode, ...InjuryCode[]] = [
  "BLEEDING",
  "UNCONSCIOUS",
  "HELMET_ON",
  "NOT_BREATHING",
  "TRAPPED",
  "FRACTURE",
  "SHOCK",
  "MULTIPLE_VICTIMS",
];

const TriageSchema = z.object({
  injuryTags: z.array(z.enum(INJURY_VALUES)).min(1),
  severity: z.enum(["CRITICAL", "URGENT", "MODERATE"]),
  victimCount: z.number().int().min(1).max(50).default(1),
  vehicleType: z.string().optional().default("unknown"),
  isHighwayMentioned: z.boolean().default(false),
  highwayHint: z.string().nullable().optional(),
  triageSummaryEn: z.string(),
  triageSummaryHi: z.string(),
  recommendedFirstAidCodes: z.array(z.string()).min(1).max(5),
});

export type TriageAgentOutput = z.infer<typeof TriageSchema>;

/**
 * Deterministic keyword fallback when GROQ_API_KEY is missing or API times out.
 * Ensures the app remains honest, fast, and usable even without LLM quota.
 */
export function ruleBasedTriage(
  transcript: string,
  presetTags: InjuryCode[] = []
): TriageAgentOutput {
  const text = transcript.toLowerCase();
  const tags = new Set<InjuryCode>(presetTags);

  if (/khoon|bleed|blood|cut|sir se|sar se|rakht/.test(text)) {
    tags.add("BLEEDING");
  }
  if (/behosh|unconscious|not waking|faint|hosh nahi|gir/.test(text)) {
    tags.add("UNCONSCIOUS");
  }
  if (/helmet|helmat|हेलमेट/.test(text)) {
    tags.add("HELMET_ON");
  }
  if (/saans nahi|not breathing|no breath|cpr|सांस नहीं/.test(text)) {
    tags.add("NOT_BREATHING");
  }
  if (/fan[sz]e|trapped|car ke andar|dab gaya|stuck|फंसे|फंसा/.test(text)) {
    tags.add("TRAPPED");
  }
  if (/toot|fracture|broken|haddi|pair|haath/.test(text)) {
    tags.add("FRACTURE");
  }
  if (/kaamp|shiver|shock|dar|ghabra/.test(text)) {
    tags.add("SHOCK");
  }
  if (/do log|2 log|teen log|multiple|kai log|two|three|दो लोग/.test(text)) {
    tags.add("MULTIPLE_VICTIMS");
  }

  if (tags.size === 0) {
    tags.add("UNCONSCIOUS");
    tags.add("SHOCK");
  }

  const nhMatch = transcript.match(/\b(NH[\s-]?\d+[A-Z]?)\b/i);
  const isHighwayMentioned = Boolean(nhMatch || /highway|expressway|हाईवे/.test(text));
  const vehicleType = /bike|motorcycle|scooter|scooty|बाइक/.test(text)
    ? "two-wheeler"
    : /car|suv|auto|rickshaw|कार/.test(text)
      ? "car"
      : /truck|bus|lorry|ट्रक|बस/.test(text)
        ? "heavy-vehicle"
        : /pedestrian|paidal|पैदल/.test(text)
          ? "pedestrian"
          : "unknown";

  const critical =
    tags.has("NOT_BREATHING") ||
    tags.has("UNCONSCIOUS") ||
    tags.has("BLEEDING") ||
    tags.has("TRAPPED");

  const injuryList = Array.from(tags);
  const victimCount = tags.has("MULTIPLE_VICTIMS") ? 2 : 1;

  return {
    injuryTags: injuryList,
    severity: critical ? "CRITICAL" : "URGENT",
    victimCount,
    vehicleType,
    isHighwayMentioned,
    highwayHint: nhMatch ? nhMatch[1].toUpperCase().replace(/\s+/g, "-") : null,
    triageSummaryEn: `Crash intake flagged ${injuryList
      .map((t) => t.replaceAll("_", " ").toLowerCase())
      .join(", ")}. Prioritize scene safety, bleeding control, and rapid ambulance dispatch.`,
    triageSummaryHi: `हादसे में ये लक्षण मिले हैं: ${injuryList
      .map((t) => t.replaceAll("_", " "))
      .join(", ")}। पहले सुरक्षित दूरी रखें, खून रोकें और तुरंत एम्बुलेंस बुलाएं।`,
    recommendedFirstAidCodes: ["SCENE_SAFE", ...injuryList.filter((t) => t !== "MULTIPLE_VICTIMS"), "SHOCK"].slice(0, 5),
  };
}

/**
 * Groq-powered Intake & Triage Agent (llama-3.3-70b-versatile free tier).
 * Uses strict JSON mode + Zod validation. Never invents medical diagnoses.
 */
export async function runTriageAgent(
  transcript: string,
  lang: Lang,
  presetTags: InjuryCode[] = []
): Promise<{ output: TriageAgentOutput; usedAi: boolean; note?: string }> {
  const apiKey = process.env.GROQ_API_KEY?.trim();
  if (!apiKey || apiKey === "gsk_your_groq_api_key_here") {
    return {
      output: ruleBasedTriage(transcript, presetTags),
      usedAi: false,
      note: "GROQ_API_KEY not set — used verified rule-based triage fallback.",
    };
  }

  const model = process.env.GROQ_MODEL?.trim() || "openai/gpt-oss-120b";

  const systemPrompt = `You are the Intake & Triage Agent for Rah-Saathi, an Indian road crash emergency assistant.
Extract ONLY factual emergency cues from the bystander's speech (Hindi, Hinglish, or English).
DO NOT diagnose, prescribe medication, or tell anyone to remove a helmet unless the victim is NOT breathing.
Valid injuryTags: BLEEDING, UNCONSCIOUS, HELMET_ON, NOT_BREATHING, TRAPPED, FRACTURE, SHOCK, MULTIPLE_VICTIMS.
Valid recommendedFirstAidCodes: SCENE_SAFE, BLEEDING, HELMET_ON, UNCONSCIOUS, NOT_BREATHING, TRAPPED, FRACTURE, SHOCK.
Always include SCENE_SAFE first in recommendedFirstAidCodes.
Write ultra-short, calm, plain-language summaries suitable for a panicked bystander (preferred user language: ${lang === "hi" ? "Hindi" : "English"}).
Return ONLY valid JSON matching this exact shape:
{
  "injuryTags": ["BLEEDING"],
  "severity": "CRITICAL" | "URGENT" | "MODERATE",
  "victimCount": 1,
  "vehicleType": "two-wheeler",
  "isHighwayMentioned": true,
  "highwayHint": "NH-48" | null,
  "triageSummaryEn": "...",
  "triageSummaryHi": "...",
  "recommendedFirstAidCodes": ["SCENE_SAFE", "BLEEDING"]
}`;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    let rawContent = "";
    try {
      const apiRes = await fetch(
        "https://api.groq.com/openai/v1/chat/completions",
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${apiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model,
            temperature: 0.1,
            max_tokens: 700,
            messages: [
              { role: "system", content: systemPrompt },
              {
                role: "user",
                content: `Bystander speech: "${transcript}"\nTapped quick buttons: ${JSON.stringify(presetTags)}`,
              },
            ],
          }),
          signal: controller.signal,
        }
      );

      if (!apiRes.ok) {
        const errText = await apiRes.text().catch(() => "");
        throw new Error(`Groq HTTP ${apiRes.status}: ${errText.slice(0, 140)}`);
      }

      const data = await apiRes.json();
      rawContent = String(data?.choices?.[0]?.message?.content ?? "");
    } finally {
      clearTimeout(timer);
    }

    if (!rawContent) {
      throw new Error("Empty response from Groq");
    }

    const cleaned = rawContent
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/i, "")
      .trim();
    const jsonStart = cleaned.indexOf("{");
    const jsonEnd = cleaned.lastIndexOf("}");
    if (jsonStart === -1 || jsonEnd === -1) {
      throw new Error("No JSON object found in Groq response");
    }

    const parsed = JSON.parse(cleaned.slice(jsonStart, jsonEnd + 1));
    const validated = TriageSchema.parse(parsed);
    return { output: validated, usedAi: true };
  } catch (err) {
    return {
      output: ruleBasedTriage(transcript, presetTags),
      usedAi: false,
      note:
        err instanceof Error
          ? `AI fallback triggered: ${err.message}`
          : "AI fallback triggered",
    };
  }
}
