import type { HospitalCandidate, InjuryCode } from "../types";

export function generateReceiptCode(): string {
  const stamp = Date.now().toString(36).toUpperCase().slice(-5);
  const rand = Math.random().toString(36).toUpperCase().slice(2, 5);
  return `RV-${stamp}-${rand}`;
}

export function buildPmRahatNotice(opts: {
  hospitalName: string;
  locationLabel?: string | null;
  highwayRef?: string | null;
  injuryTags: InjuryCode[];
  timestampIso: string;
}): string {
  const loc = opts.highwayRef
    ? `${opts.highwayRef} (${opts.locationLabel ?? "Highway stretch"})`
    : opts.locationLabel ?? "GPS attached";
  const tags = opts.injuryTags
    .map((t) => t.replaceAll("_", " "))
    .join(", ");

  return [
    "PM-RAHAT EMERGENCY STABILIZATION NOTICE",
    `Time: ${new Date(opts.timestampIso).toLocaleString("en-IN")}`,
    `Location: ${loc}`,
    `Reported condition: ${tags}`,
    `Destination: ${opts.hospitalName}`,
    "Under PM-RAHAT (MoRTH / NHA TMS 2.0), eligible road crash victims receive up to Rs 1,50,000 cashless care for 7 days, with mandatory 24-48h stabilization without upfront deposit.",
    "Helper is protected under the Rah-Veer (Good Samaritan) Scheme.",
  ].join("\n");
}

export function buildErBrief(opts: {
  severity: string;
  victimCount: number;
  vehicleType?: string;
  injuryTags: InjuryCode[];
  lat?: number | null;
  lng?: number | null;
  highwayRef?: string | null;
  locationLabel?: string | null;
  topHospital?: HospitalCandidate | null;
  recommendedCall: string;
}): string {
  const gps =
    typeof opts.lat === "number" && typeof opts.lng === "number"
      ? `${opts.lat.toFixed(5)}, ${opts.lng.toFixed(5)}`
      : "Pending GPS";
  const etaPart = opts.topHospital?.etaMinutes
    ? `ETA ~${opts.topHospital.etaMinutes} min (${opts.topHospital.distanceKm} km)`
    : opts.topHospital
      ? `~${opts.topHospital.distanceKm} km (straight-line)`
      : "Routing pending";

  return `CRASH ALERT [${opts.severity}] | ${opts.victimCount} victim(s), ${opts.vehicleType ?? "road crash"} | ${opts.injuryTags.join(", ")} | Loc: ${opts.highwayRef ? `${opts.highwayRef} ` : ""}${opts.locationLabel ?? gps} (${gps}) | Target: ${opts.topHospital?.name ?? "Nearest Trauma ER"} (${etaPart}) | Helpline: ${opts.recommendedCall}`;
}

export function buildSmsHref(opts: {
  injuryTags: InjuryCode[];
  lat?: number | null;
  lng?: number | null;
  recommendedCall: string;
}): string {
  const gps =
    typeof opts.lat === "number" && typeof opts.lng === "number"
      ? `Lat ${opts.lat.toFixed(5)}, Lon ${opts.lng.toFixed(5)}`
      : "GPS unavailable";
  const maps =
    typeof opts.lat === "number" && typeof opts.lng === "number"
      ? `https://maps.google.com/?q=${opts.lat.toFixed(5)},${opts.lng.toFixed(5)}`
      : "";
  const body = `ROAD CRASH! Need ${opts.recommendedCall}. ${gps}. Signs: ${opts.injuryTags
    .map((t) => t.replaceAll("_", " "))
    .join(", ")}. ${maps}`.trim();
  return `sms:?&body=${encodeURIComponent(body)}`;
}
