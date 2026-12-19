export type Lang = "hi" | "en";

export type InjuryCode =
  | "BLEEDING"
  | "UNCONSCIOUS"
  | "HELMET_ON"
  | "NOT_BREATHING"
  | "TRAPPED"
  | "FRACTURE"
  | "SHOCK"
  | "MULTIPLE_VICTIMS";

export interface FirstAidStep {
  code: string;
  category: string;
  priority: number;
  iconKey: string;
  titleEn: string;
  titleHi: string;
  stepEn: string;
  stepHi: string;
  warningEn?: string;
  warningHi?: string;
}

export interface PolicyItem {
  code: "PM_RAHAT" | "RAH_VEER" | "NHAI_1033";
  titleEn: string;
  titleHi: string;
  headlineEn: string;
  headlineHi: string;
  summaryEn: string;
  summaryHi: string;
  bulletsEn: string[];
  bulletsHi: string[];
  sourceRef: string;
}

export interface HospitalCandidate {
  id: string;
  name: string;
  city: string;
  state: string;
  corridor?: string | null;
  lat: number;
  lng: number;
  phone?: string | null;
  traumaLevel: string; // LEVEL_1 | LEVEL_2 | EMERGENCY | GENERAL
  isPmRahatReady: boolean;
  hasEmergency: boolean;
  source: "OSM_LIVE" | "DB_SEED" | "OFFLINE_CACHE";
  distanceKm: number;
  etaMinutes?: number | null;
  routeGeoJson?: [number, number][] | null; // [lat, lng][]
  confidenceNote: string;
}

export interface TriageResult {
  mode: "ONLINE_AI" | "OFFLINE_FALLBACK" | "RULE_FALLBACK";
  language: Lang;
  rawTranscript: string;
  injuryTags: InjuryCode[];
  severity: "CRITICAL" | "URGENT" | "MODERATE";
  victimCount: number;
  vehicleType?: string;
  triageSummaryEn: string;
  triageSummaryHi: string;
  erBrief: string;
  recommendedCall: "1033" | "108" | "112";
  isNationalHwy: boolean;
  highwayRef?: string | null;
  locationLabel?: string | null;
  firstAidSteps: FirstAidStep[];
  hospitals: HospitalCandidate[];
  incidentId?: string | null;
  receiptCode?: string | null;
  aiErrorNote?: string | null;
}

export interface DemoScenario {
  id: string;
  labelEn: string;
  labelHi: string;
  transcript: string;
  lat: number;
  lng: number;
  highwayHint: string;
}
