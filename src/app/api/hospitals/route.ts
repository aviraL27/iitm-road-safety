import { NextRequest, NextResponse } from "next/server";
import { OFFLINE_HOSPITALS } from "@/lib/offlineData";
import {
  enrichWithOsrmRoute,
  fetchLiveOsmHospitals,
  haversineKm,
} from "@/lib/geo";
import { prisma } from "@/lib/prisma";
import type { HospitalCandidate } from "@/lib/types";

export async function GET(req: NextRequest) {
  const rawLat = req.nextUrl.searchParams.get("lat");
  const rawLng = req.nextUrl.searchParams.get("lng");
  const lat = rawLat !== null && rawLat !== "" ? Number(rawLat) : NaN;
  const lng = rawLng !== null && rawLng !== "" ? Number(rawLng) : NaN;

  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return NextResponse.json(
      { error: "Valid lat and lng query parameters are required." },
      { status: 400 }
    );
  }

  let hospitals = await fetchLiveOsmHospitals(lat, lng, 12000);

  if (hospitals.length === 0) {
    // Fallback 1: Neon Postgres cached/seeded hospitals
    let dbRows: typeof OFFLINE_HOSPITALS = [];
    if (
      process.env.DATABASE_URL &&
      !process.env.DATABASE_URL.includes("USER:PASSWORD")
    ) {
      try {
        const rows = await prisma.hospital.findMany({ take: 60 });
        dbRows = rows.map((r) => ({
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
      } catch {
        dbRows = [];
      }
    }

    const baseRows = dbRows.length > 0 ? dbRows : OFFLINE_HOSPITALS;
    const source: HospitalCandidate["source"] =
      dbRows.length > 0 ? "DB_SEED" : "OFFLINE_CACHE";

    hospitals = baseRows
      .map((h) => ({
        ...h,
        source,
        distanceKm: Number(haversineKm(lat, lng, h.lat, h.lng).toFixed(1)),
        etaMinutes: null,
        routeGeoJson: null,
        confidenceNote:
          "Verified corridor trauma centre — call ahead to confirm ICU/bed availability",
      }))
      .sort((a, b) => a.distanceKm - b.distanceKm)
      .slice(0, 4);
  }

  // Enrich top 2 hospitals with real OSRM road driving ETA & route geometry
  const enriched = await Promise.all(
    hospitals.map((h, idx) =>
      idx < 2 ? enrichWithOsrmRoute(lat, lng, h) : Promise.resolve(h)
    )
  );

  return NextResponse.json({
    lat,
    lng,
    source: enriched[0]?.source ?? "OFFLINE_CACHE",
    hospitals: enriched,
  });
}
