"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  OFFLINE_HOSPITALS,
  selectOfflineRules,
} from "@/lib/offlineData";
import { haversineKm } from "@/lib/geo";
import {
  buildErBrief,
  buildSmsHref,
  generateReceiptCode,
} from "@/lib/agents/rightsAgent";
import type { UiLang } from "@/lib/i18n";
import type {
  HospitalCandidate,
  InjuryCode,
  Lang,
  TriageResult,
} from "@/lib/types";

const STORAGE_KEY = "rah-saathi-state-v1";

interface RescueContextValue {
  lang: Lang;
  setLang: React.Dispatch<React.SetStateAction<Lang>>;
  uiLang: UiLang;
  setUiLang: (next: UiLang) => void;
  cycleUiLang: () => void;
  isOffline: boolean;
  demoOffline: boolean;
  setDemoOffline: React.Dispatch<React.SetStateAction<boolean>>;
  coords: { lat: number; lng: number } | null;
  setCoords: (c: { lat: number; lng: number } | null) => void;
  gpsStatus: "idle" | "locating" | "ready" | "error";
  requestGps: () => void;
  selectedTags: InjuryCode[];
  toggleQuickTag: (code: InjuryCode) => void;
  transcript: string;
  setTranscript: (s: string) => void;
  loading: boolean;
  result: TriageResult | null;
  clearResult: () => void;
  selectedHospitalId: string | null;
  setSelectedHospitalId: (id: string | null) => void;
  activeHospital: HospitalCandidate | null;
  stepIdx: number;
  setStepIdx: (idx: number) => void;
  speaking: boolean;
  speakText: (text: string, targetLang?: Lang) => void;
  stopSpeaking: () => void;
  smsHref: string;
  incidentStartedAt: number | null;
  goldenSecondsLeft: number | null;
  runRescue: (opts?: {
    overrideTranscript?: string;
    overrideTags?: InjuryCode[];
    overrideCoords?: { lat: number; lng: number } | null;
  }) => Promise<TriageResult>;
  ensureDefaultResult: () => TriageResult;
}

const RescueContext = createContext<RescueContextValue | null>(null);

export function RescueProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLang] = useState<Lang>("hi");
  const [uiLang, setUiLangState] = useState<UiLang>("hi");
  const setUiLang = useCallback((next: UiLang) => {
    setUiLangState(next);
    setLang(next === "hi" ? "hi" : "en");
  }, []);
  const cycleUiLang = useCallback(() => {
    const order: UiLang[] = ["hi", "en", "or", "ta"];
    setUiLangState((prev) => {
      const next = order[(order.indexOf(prev) + 1) % order.length];
      setLang(next === "hi" ? "hi" : "en");
      return next;
    });
  }, []);
  const [isOnlineReal, setIsOnlineReal] = useState(true);
  const [demoOffline, setDemoOffline] = useState(false);
  const isOffline = !isOnlineReal || demoOffline;

  const [coords, setCoordsState] = useState<{ lat: number; lng: number } | null>(null);
  const [gpsStatus, setGpsStatus] = useState<"idle" | "locating" | "ready" | "error">("idle");

  const [selectedTags, setSelectedTags] = useState<InjuryCode[]>([]);
  const [transcript, setTranscript] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<TriageResult | null>(null);
  const [selectedHospitalId, setSelectedHospitalId] = useState<string | null>(null);
  const [stepIdx, setStepIdx] = useState(0);
  const [speaking, setSpeaking] = useState(false);
  const [incidentStartedAt, setIncidentStartedAt] = useState<number | null>(null);
  const [nowTick, setNowTick] = useState<number>(() => Date.now());
  const hydratedRef = useRef(false);

  // Hydrate persisted state from sessionStorage so route refreshes keep context
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(STORAGE_KEY);
      if (raw) {
        const saved = JSON.parse(raw);
        if (saved.lang === "hi" || saved.lang === "en") setLang(saved.lang);
        if (typeof saved.demoOffline === "boolean") setDemoOffline(saved.demoOffline);
        if (saved.coords) {
          setCoordsState(saved.coords);
          setGpsStatus("ready");
        }
        if (Array.isArray(saved.selectedTags)) setSelectedTags(saved.selectedTags);
        if (typeof saved.transcript === "string") setTranscript(saved.transcript);
        if (saved.result) setResult(saved.result);
        if (saved.selectedHospitalId) setSelectedHospitalId(saved.selectedHospitalId);
        if (typeof saved.stepIdx === "number") setStepIdx(saved.stepIdx);
        if (typeof saved.incidentStartedAt === "number") {
          setIncidentStartedAt(saved.incidentStartedAt);
        }
      }
    } catch {
      // Ignore corrupt sessionStorage
    }
    hydratedRef.current = true;
  }, []);

  useEffect(() => {
    if (!hydratedRef.current) return;
    try {
      sessionStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          lang,
          demoOffline,
          coords,
          selectedTags,
          transcript,
          result,
          selectedHospitalId,
          stepIdx,
          incidentStartedAt,
        })
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [lang, demoOffline, coords, selectedTags, transcript, result, selectedHospitalId, stepIdx, incidentStartedAt]);

  // 1-second tick for the 60-minute Golden Hour countdown
  useEffect(() => {
    if (!incidentStartedAt) return;
    const id = setInterval(() => setNowTick(Date.now()), 1000);
    return () => clearInterval(id);
  }, [incidentStartedAt]);

  const goldenSecondsLeft = useMemo(() => {
    if (!incidentStartedAt) return null;
    const elapsed = Math.floor((nowTick - incidentStartedAt) / 1000);
    return Math.max(0, 3600 - elapsed);
  }, [incidentStartedAt, nowTick]);

  // Connectivity listeners + production-only SW registration (prevents dev ChunkLoadError!)
  useEffect(() => {
    setIsOnlineReal(navigator.onLine);
    const onOnline = () => setIsOnlineReal(true);
    const onOffline = () => setIsOnlineReal(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);

    if (
      process.env.NODE_ENV === "production" &&
      "serviceWorker" in navigator
    ) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }

    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  const requestGps = useCallback(() => {
    if (!("geolocation" in navigator)) {
      setGpsStatus("error");
      return;
    }
    setGpsStatus("locating");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoordsState({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setGpsStatus("ready");
      },
      () => setGpsStatus("error"),
      { enableHighAccuracy: true, timeout: 7000, maximumAge: 60000 }
    );
  }, []);

  useEffect(() => {
    if (!coords) requestGps();
  }, [coords, requestGps]);

  const setCoords = useCallback((c: { lat: number; lng: number } | null) => {
    setCoordsState(c);
    if (c) setGpsStatus("ready");
  }, []);

  const stopSpeaking = useCallback(() => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setSpeaking(false);
  }, []);

  const speakText = useCallback(
    (text: string, targetLang?: Lang) => {
      if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
      stopSpeaking();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = (targetLang ?? lang) === "hi" ? "hi-IN" : "en-IN";
      utter.rate = 0.94;
      utter.onstart = () => setSpeaking(true);
      utter.onend = () => setSpeaking(false);
      utter.onerror = () => setSpeaking(false);
      window.speechSynthesis.speak(utter);
    },
    [lang, stopSpeaking]
  );

  const buildOfflineResult = useCallback(
    (
      tags: InjuryCode[],
      spoken: string,
      lat: number | null,
      lng: number | null
    ): TriageResult => {
      const effectiveTags: InjuryCode[] =
        tags.length > 0 ? tags : ["UNCONSCIOUS", "SHOCK"];
      const steps = selectOfflineRules(effectiveTags);

      const hospitals: HospitalCandidate[] = OFFLINE_HOSPITALS.map((h) => ({
        ...h,
        source: "OFFLINE_CACHE" as const,
        distanceKm:
          lat !== null && lng !== null
            ? Number(haversineKm(lat, lng, h.lat, h.lng).toFixed(1))
            : 0,
        etaMinutes: null,
        routeGeoJson: null,
        confidenceNote: "Saved corridor index — call to confirm ER readiness",
      }))
        .sort((a, b) => a.distanceKm - b.distanceKm)
        .slice(0, 4);

      const isNh = /\bNH[\s-]?\d+/i.test(spoken);
      const recommendedCall: "1033" | "108" | "112" = isNh
        ? "1033"
        : effectiveTags.includes("TRAPPED")
          ? "112"
          : "108";

      const erBrief = buildErBrief({
        severity: "CRITICAL",
        victimCount: effectiveTags.includes("MULTIPLE_VICTIMS") ? 2 : 1,
        injuryTags: effectiveTags,
        lat,
        lng,
        highwayRef: isNh ? "NH" : null,
        topHospital: hospitals[0] ?? null,
        recommendedCall,
      });

      return {
        mode: "OFFLINE_FALLBACK",
        language: lang,
        rawTranscript: spoken,
        injuryTags: effectiveTags,
        severity: "CRITICAL",
        victimCount: 1,
        triageSummaryEn:
          "Offline mode. Verified Red Cross stabilization steps and saved hospitals using device GPS.",
        triageSummaryHi:
          "ऑफ़लाइन मोड। बिना इंटरनेट के सत्यापित प्राथमिक उपचार और सेव अस्पताल (सैटेलाइट GPS से)।",
        erBrief,
        recommendedCall,
        isNationalHwy: isNh,
        highwayRef: isNh ? "NH" : null,
        locationLabel:
          lat !== null && lng !== null
            ? `${lat.toFixed(4)}, ${lng.toFixed(4)}`
            : null,
        firstAidSteps: steps,
        hospitals,
        receiptCode: generateReceiptCode(),
      };
    },
    [lang]
  );

  const ensureDefaultResult = useCallback((): TriageResult => {
    if (result) return result;
    const fallback = buildOfflineResult(
      selectedTags,
      transcript,
      coords?.lat ?? null,
      coords?.lng ?? null
    );
    return fallback;
  }, [result, buildOfflineResult, selectedTags, transcript, coords]);

  const runRescue = useCallback(
    async (opts?: {
      overrideTranscript?: string;
      overrideTags?: InjuryCode[];
      overrideCoords?: { lat: number; lng: number } | null;
    }): Promise<TriageResult> => {
      const activeTranscript = (opts?.overrideTranscript ?? transcript).trim();
      const activeTags = opts?.overrideTags ?? selectedTags;
      const activeCoords =
        opts?.overrideCoords !== undefined ? opts.overrideCoords : coords;

      setLoading(true);
      stopSpeaking();

      const apply = (data: TriageResult) => {
        setResult(data);
        setSelectedHospitalId(data.hospitals[0]?.id ?? null);
        setStepIdx(0);
        setIncidentStartedAt(Date.now());
        setNowTick(Date.now());
        return data;
      };

      if (isOffline) {
        const offlineData = apply(
          buildOfflineResult(
            activeTags,
            activeTranscript,
            activeCoords?.lat ?? null,
            activeCoords?.lng ?? null
          )
        );
        setLoading(false);
        return offlineData;
      }

      try {
        const res = await fetch("/api/triage", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            transcript: activeTranscript,
            language: lang,
            lat: activeCoords?.lat ?? null,
            lng: activeCoords?.lng ?? null,
            presetTags: activeTags,
          }),
        });
        if (!res.ok) throw new Error("API error");
        return apply((await res.json()) as TriageResult);
      } catch {
        return apply(
          buildOfflineResult(
            activeTags,
            activeTranscript,
            activeCoords?.lat ?? null,
            activeCoords?.lng ?? null
          )
        );
      } finally {
        setLoading(false);
      }
    },
    [transcript, selectedTags, coords, isOffline, buildOfflineResult, lang, stopSpeaking]
  );

  const clearResult = useCallback(() => {
    stopSpeaking();
    setResult(null);
    setStepIdx(0);
    setIncidentStartedAt(null);
  }, [stopSpeaking]);

  const toggleQuickTag = useCallback((code: InjuryCode) => {
    setSelectedTags((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]
    );
  }, []);

  const activeHospital = useMemo(() => {
    if (!result) return null;
    return (
      result.hospitals.find((h) => h.id === selectedHospitalId) ??
      result.hospitals[0] ??
      null
    );
  }, [result, selectedHospitalId]);

  const smsHref = useMemo(() => {
    const tags =
      result?.injuryTags ??
      (selectedTags.length > 0 ? selectedTags : ["UNCONSCIOUS"]);
    return buildSmsHref({
      injuryTags: tags,
      lat: coords?.lat ?? null,
      lng: coords?.lng ?? null,
      recommendedCall: result?.recommendedCall ?? "108",
    });
  }, [result, selectedTags, coords]);

  return (
    <RescueContext.Provider
      value={{
        lang,
        setLang,
        uiLang,
        setUiLang,
        cycleUiLang,
        isOffline,
        demoOffline,
        setDemoOffline,
        coords,
        setCoords,
        gpsStatus,
        requestGps,
        selectedTags,
        toggleQuickTag,
        transcript,
        setTranscript,
        loading,
        result,
        clearResult,
        selectedHospitalId,
        setSelectedHospitalId,
        activeHospital,
        stepIdx,
        setStepIdx,
        speaking,
        speakText,
        stopSpeaking,
        smsHref,
        incidentStartedAt,
        goldenSecondsLeft,
        runRescue,
        ensureDefaultResult,
      }}
    >
      {children}
    </RescueContext.Provider>
  );
}

export function useRescue() {
  const ctx = useContext(RescueContext);
  if (!ctx) {
    throw new Error("useRescue must be used inside RescueProvider");
  }
  return ctx;
}
