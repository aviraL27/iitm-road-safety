import type { HospitalCandidate } from "./types";

const EARTH_RADIUS_KM = 6371;

export function haversineKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return EARTH_RADIUS_KM * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

async function fetchWithTimeout(
  url: string,
  options: RequestInit = {},
  timeoutMs = 5500
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function detectRoadContext(
  lat: number,
  lng: number,
  transcriptHint?: string
): Promise<{
  isNationalHwy: boolean;
  highwayRef: string | null;
  locationLabel: string | null;
}> {
  const hintMatch = transcriptHint?.match(/\b(NH[\s-]?\d+[A-Z]?)\b/i);
  let isNationalHwy = Boolean(hintMatch);
  let highwayRef: string | null = hintMatch
    ? hintMatch[1].toUpperCase().replace(/\s+/g, "-")
    : null;
  let locationLabel: string | null = null;

  try {
    const nomRes = await fetchWithTimeout(
      `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=16&addressdetails=1`,
      {
        headers: {
          "User-Agent": "RahSaathi-RoadSafetyHackathon/1.0",
        },
      },
      4500
    );
    if (nomRes.ok) {
      const data = await nomRes.json();
      const addr = data?.address ?? {};
      const parts = [
        addr.road,
        addr.suburb || addr.village || addr.town,
        addr.city || addr.state_district,
      ].filter(Boolean);
      if (parts.length > 0) {
        locationLabel = parts.slice(0, 3).join(", ");
      } else if (data?.display_name) {
        locationLabel = String(data.display_name)
          .split(",")
          .slice(0, 3)
          .join(", ");
      }
      const roadStr = `${addr.road ?? ""} ${data?.display_name ?? ""}`;
      const nhMatch = roadStr.match(/\b(NH[\s-]?\d+[A-Z]?|National Highway)\b/i);
      if (nhMatch) {
        isNationalHwy = true;
        if (!highwayRef) {
          highwayRef = nhMatch[1].toUpperCase().replace(/\s+/g, "-");
        }
      }
    }
  } catch {
    // Graceful silent fallback when Nominatim is slow/unreachable
  }

  return { isNationalHwy, highwayRef, locationLabel };
}

interface OverpassElement {
  id: number;
  type: string;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
}

/**
 * Format driving ETA cleanly (never show "347m" — show "5h 47m").
 */
export function formatEta(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
}

/**
 * Primary fast live hospital search using Nominatim structured amenity=hospital
 * with a tight bounding box around the user's exact GPS coordinates.
 */
export async function fetchNominatimHospitals(
  lat: number,
  lng: number,
  radiusKm = 12
): Promise<HospitalCandidate[]> {
  const latDelta = radiusKm / 111;
  const lngDelta = radiusKm / Math.max(25, 111 * Math.cos((lat * Math.PI) / 180));
  const viewbox = [
    (lng - lngDelta).toFixed(4), // left (min lon)
    (lat + latDelta).toFixed(4), // top (max lat)
    (lng + lngDelta).toFixed(4), // right (max lon)
    (lat - latDelta).toFixed(4), // bottom (min lat)
  ].join(",");

  try {
    const url = `https://nominatim.openstreetmap.org/search?amenity=hospital&format=json&limit=20&bounded=1&viewbox=${viewbox}&extratags=1&addressdetails=1`;
    const res = await fetchWithTimeout(
      url,
      {
        headers: {
          "User-Agent": "RahSaathi-RoadSafetyHackathon/1.0",
        },
      },
      6000
    );
    if (!res.ok) return [];

    const rows = (await res.json()) as Array<{
      place_id: number;
      name?: string;
      display_name?: string;
      lat: string;
      lon: string;
      address?: Record<string, string>;
      extratags?: Record<string, string>;
    }>;

    const candidates: HospitalCandidate[] = [];
    const seen = new Set<string>();

    for (const r of rows) {
      const name =
        r.name?.trim() || r.display_name?.split(",")[0]?.trim() || "";
      const hLat = Number(r.lat);
      const hLng = Number(r.lon);
      if (!name || !Number.isFinite(hLat) || !Number.isFinite(hLng)) continue;

      const key = name.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);

      const lower = name.toLowerCase();
      // Never route a road-crash trauma victim to non-trauma specialty clinics
      if (
        /\b(eye|dental|teeth|skin|derma|fertility|ivf|maternity|gynae|gyne|ent\b|ayurved|homeo|homeopath|veterinary|pet\b|animal|rehab|de-?addiction|mental|psychiat|cosmetic|hair)\b/.test(
          lower
        )
      ) {
        continue;
      }

      const extra = r.extratags ?? {};
      const isTrauma =
        extra.healthcare === "trauma_centre" ||
        lower.includes("trauma") ||
        lower.includes("medical college") ||
        lower.includes("aiims") ||
        lower.includes("kgmu") ||
        lower.includes("sgpgi") ||
        lower.includes("rml") ||
        lower.includes("general hospital") ||
        lower.includes("district hospital") ||
        lower.includes("civil hospital");

      const distanceKm = Number(haversineKm(lat, lng, hLat, hLng).toFixed(1));
      if (distanceKm > radiusKm * 1.5) continue;

      const traumaLevel = isTrauma
        ? "LEVEL_1"
        : extra.emergency === "yes"
          ? "EMERGENCY"
          : "GENERAL";

      candidates.push({
        id: `nom-${r.place_id}`,
        name,
        city: r.address?.city || r.address?.town || r.address?.state_district || "",
        state: r.address?.state || "",
        corridor: r.address?.road || r.address?.suburb || null,
        lat: hLat,
        lng: hLng,
        phone: extra.phone || extra["contact:phone"] || null,
        traumaLevel,
        isPmRahatReady:
          isTrauma ||
          lower.includes("govt") ||
          lower.includes("government") ||
          lower.includes("district") ||
          lower.includes("civil") ||
          lower.includes("medical"),
        hasEmergency: true,
        source: "OSM_LIVE",
        distanceKm,
        etaMinutes: null,
        routeGeoJson: null,
        confidenceNote:
          isTrauma || extra.emergency === "yes"
            ? "Emergency / major hospital on OpenStreetMap"
            : "Nearby hospital on OSM — call ahead to confirm trauma ER",
      });
    }

    candidates.sort((a, b) => {
      const capScore = (h: HospitalCandidate) =>
        h.traumaLevel === "LEVEL_1" ? 0 : h.traumaLevel === "EMERGENCY" ? 2.5 : 4.5;
      return capScore(a) + a.distanceKm - (capScore(b) + b.distanceKm);
    });

    return candidates.slice(0, 5);
  } catch {
    return [];
  }
}

/**
 * Fetch nearby hospitals & trauma centers live from OpenStreetMap.
 * Tries Nominatim structured viewbox first (fast & reliable), then Overpass API.
 */
export async function fetchLiveOsmHospitals(
  lat: number,
  lng: number,
  radiusMeters = 12000
): Promise<HospitalCandidate[]> {
  const fromNominatim = await fetchNominatimHospitals(lat, lng, radiusMeters / 1000);
  if (fromNominatim.length > 0) return fromNominatim;

  const query = `
[out:json][timeout:6];
(
  node["amenity"="hospital"](around:${radiusMeters},${lat},${lng});
  way["amenity"="hospital"](around:${radiusMeters},${lat},${lng});
  node["healthcare"="trauma_centre"](around:${radiusMeters},${lat},${lng});
  way["healthcare"="trauma_centre"](around:${radiusMeters},${lat},${lng});
);
out center 25;
`;

  try {
    const res = await fetchWithTimeout(
      "https://overpass-api.de/api/interpreter",
      {
        method: "POST",
        headers: { "Content-Type": "text/plain" },
        body: query,
      },
      6500
    );
    if (!res.ok) return [];

    const json = await res.json();
    const elements: OverpassElement[] = Array.isArray(json?.elements)
      ? json.elements
      : [];

    const candidates: HospitalCandidate[] = [];
    const seen = new Set<string>();

    for (const el of elements) {
      const tags = el.tags ?? {};
      const name = tags.name?.trim();
      const hLat = el.lat ?? el.center?.lat;
      const hLng = el.lon ?? el.center?.lon;
      if (!name || typeof hLat !== "number" || typeof hLng !== "number") {
        continue;
      }

      const key = name.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);

      const lower = name.toLowerCase();
      const isTrauma =
        tags.healthcare === "trauma_centre" ||
        lower.includes("trauma") ||
        lower.includes("medical college") ||
        lower.includes("aiims") ||
        lower.includes("general hospital");
      const hasEmergency =
        tags.emergency === "yes" ||
        isTrauma ||
        lower.includes("hospital");

      const distanceKm = Number(haversineKm(lat, lng, hLat, hLng).toFixed(1));
      const traumaLevel = isTrauma
        ? "LEVEL_1"
        : tags.emergency === "yes"
          ? "EMERGENCY"
          : "GENERAL";

      candidates.push({
        id: `osm-${el.type}-${el.id}`,
        name,
        city: tags["addr:city"] || "",
        state: tags["addr:state"] || "",
        corridor: tags["addr:street"] || null,
        lat: hLat,
        lng: hLng,
        phone: tags.phone || tags["contact:phone"] || null,
        traumaLevel,
        isPmRahatReady: isTrauma || lower.includes("govt") || lower.includes("government") || lower.includes("district") || lower.includes("civil"),
        hasEmergency,
        source: "OSM_LIVE",
        distanceKm,
        etaMinutes: null,
        routeGeoJson: null,
        confidenceNote:
          tags.emergency === "yes" || isTrauma
            ? "Emergency/trauma tagged on OpenStreetMap"
            : "Hospital listed on OSM — call ahead to confirm trauma care",
      });
    }

    // Score: prefer trauma/emergency capability, then shorter distance
    candidates.sort((a, b) => {
      const capScore = (h: HospitalCandidate) =>
        h.traumaLevel === "LEVEL_1" ? 0 : h.traumaLevel === "EMERGENCY" ? 2.5 : 6;
      return capScore(a) + a.distanceKm - (capScore(b) + b.distanceKm);
    });

    return candidates.slice(0, 4);
  } catch {
    return [];
  }
}

/**
 * Fetch real road drive ETA and route polyline from OSRM public server.
 */
export async function enrichWithOsrmRoute(
  fromLat: number,
  fromLng: number,
  hospital: HospitalCandidate
): Promise<HospitalCandidate> {
  try {
    const url = `https://router.project-osrm.org/route/v1/driving/${fromLng},${fromLat};${hospital.lng},${hospital.lat}?overview=simplified&geometries=geojson`;
    const res = await fetchWithTimeout(url, {}, 4500);
    if (!res.ok) return hospital;
    const data = await res.json();
    const route = data?.routes?.[0];
    if (!route) return hospital;

    const distanceKm = Number((route.distance / 1000).toFixed(1));
    const etaMinutes = Math.max(1, Math.round(route.duration / 60));
    const coords: [number, number][] | null = Array.isArray(
      route.geometry?.coordinates
    )
      ? route.geometry.coordinates.map(([lon, lat]: [number, number]) => [
          lat,
          lon,
        ])
      : null;

    return {
      ...hospital,
      distanceKm,
      etaMinutes,
      routeGeoJson: coords,
    };
  } catch {
    return hospital;
  }
}

export function buildGoogleMapsDirUrl(
  toLat: number,
  toLng: number,
  fromLat?: number | null,
  fromLng?: number | null
): string {
  const params = new URLSearchParams({
    api: "1",
    destination: `${toLat},${toLng}`,
    travelmode: "driving",
  });
  if (typeof fromLat === "number" && typeof fromLng === "number") {
    params.set("origin", `${fromLat},${fromLng}`);
  }
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}
