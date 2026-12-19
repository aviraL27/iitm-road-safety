"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Check,
  Copy,
  MessageSquare,
  Mic,
  MicOff,
  Phone,
  Volume2,
  VolumeX,
} from "lucide-react";
import { IconBadge } from "./IconBadge";
import {
  DEMO_SCENARIOS,
  OFFLINE_HOSPITALS,
  POLICY_DOCS,
  QUICK_INJURY_BUTTONS,
  selectOfflineRules,
} from "@/lib/offlineData";
import { buildGoogleMapsDirUrl, haversineKm } from "@/lib/geo";
import {
  buildErBrief,
  buildSmsHref,
  generateReceiptCode,
} from "@/lib/agents/rightsAgent";
import type {
  DemoScenario,
  HospitalCandidate,
  InjuryCode,
  Lang,
  TriageResult,
} from "@/lib/types";

const HospitalMap = dynamic(() => import("./HospitalMap"), {
  ssr: false,
  loading: () => (
    <div className="flex h-[220px] w-full items-center justify-center border border-[#D8D4C8] bg-[#ECEAE2] text-xs font-medium text-[#4A4843]">
      Loading map…
    </div>
  ),
});

type ActiveTab = "aid" | "map" | "rights";

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((e: { results: ArrayLike<{ 0: { transcript: string } }> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

function getSpeechRecognitionCtor(): (new () => SpeechRecognitionLike) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export default function RahSaathiApp() {
  const [lang, setLang] = useState<Lang>("hi");
  const [isOnlineReal, setIsOnlineReal] = useState(true);
  const [demoOffline, setDemoOffline] = useState(false);
  const isOffline = !isOnlineReal || demoOffline;

  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [gpsStatus, setGpsStatus] = useState<"idle" | "locating" | "ready" | "error">("idle");

  const [selectedTags, setSelectedTags] = useState<InjuryCode[]>([]);
  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [loading, setLoading] = useState(false);

  const [result, setResult] = useState<TriageResult | null>(null);
  const [activeTab, setActiveTab] = useState<ActiveTab>("aid");
  const [stepIdx, setStepIdx] = useState(0);
  const [selectedHospitalId, setSelectedHospitalId] = useState<string | null>(null);
  const [speaking, setSpeaking] = useState(false);
  const [copiedBrief, setCopiedBrief] = useState(false);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  useEffect(() => {
    setIsOnlineReal(navigator.onLine);
    const onOnline = () => setIsOnlineReal(true);
    const onOffline = () => setIsOnlineReal(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);

    if ("serviceWorker" in navigator) {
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
        setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setGpsStatus("ready");
      },
      () => setGpsStatus("error"),
      { enableHighAccuracy: true, timeout: 7000, maximumAge: 60000 }
    );
  }, []);

  useEffect(() => {
    requestGps();
  }, [requestGps]);

  const stopSpeaking = useCallback(() => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setSpeaking(false);
  }, []);

  const speakText = useCallback(
    (text: string, targetLang: Lang) => {
      if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
      stopSpeaking();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = targetLang === "hi" ? "hi-IN" : "en-IN";
      utter.rate = 0.94;
      utter.onstart = () => setSpeaking(true);
      utter.onend = () => setSpeaking(false);
      utter.onerror = () => setSpeaking(false);
      window.speechSynthesis.speak(utter);
    },
    [stopSpeaking]
  );

  useEffect(() => () => stopSpeaking(), [stopSpeaking]);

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
        .slice(0, 3);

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

  const runRescue = useCallback(
    async (opts?: {
      overrideTranscript?: string;
      overrideTags?: InjuryCode[];
      overrideCoords?: { lat: number; lng: number } | null;
    }) => {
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
        setActiveTab("aid");
        const firstStep = data.firstAidSteps[0];
        if (firstStep) {
          speakText(
            lang === "hi"
              ? `${firstStep.titleHi}. ${firstStep.stepHi}`
              : `${firstStep.titleEn}. ${firstStep.stepEn}`,
            lang
          );
        }
      };

      if (isOffline) {
        apply(
          buildOfflineResult(
            activeTags,
            activeTranscript,
            activeCoords?.lat ?? null,
            activeCoords?.lng ?? null
          )
        );
        setLoading(false);
        return;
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
        apply((await res.json()) as TriageResult);
      } catch {
        apply(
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
    [
      transcript,
      selectedTags,
      coords,
      isOffline,
      buildOfflineResult,
      lang,
      speakText,
      stopSpeaking,
    ]
  );

  const toggleVoice = () => {
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor || isOffline) {
      runRescue();
      return;
    }

    const rec = new Ctor();
    rec.lang = lang === "hi" ? "hi-IN" : "en-IN";
    rec.interimResults = true;
    rec.continuous = false;

    let finalSpoken = "";
    rec.onresult = (e) => {
      let combined = "";
      for (let i = 0; i < e.results.length; i++) {
        combined += e.results[i][0].transcript + " ";
      }
      finalSpoken = combined.trim();
      setTranscript(finalSpoken);
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => {
      setListening(false);
      if (finalSpoken.trim()) {
        runRescue({ overrideTranscript: finalSpoken.trim() });
      }
    };

    recognitionRef.current = rec;
    setTranscript("");
    setListening(true);
    rec.start();
  };

  const toggleQuickTag = (code: InjuryCode) => {
    setSelectedTags((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]
    );
  };

  const runDemoScenario = (sc: DemoScenario) => {
    setCoords({ lat: sc.lat, lng: sc.lng });
    setGpsStatus("ready");
    setTranscript(sc.transcript);
    runRescue({
      overrideTranscript: sc.transcript,
      overrideCoords: { lat: sc.lat, lng: sc.lng },
    });
  };

  const activeHospital = useMemo(() => {
    if (!result) return null;
    return (
      result.hospitals.find((h) => h.id === selectedHospitalId) ??
      result.hospitals[0] ??
      null
    );
  }, [result, selectedHospitalId]);

  const currentStep = result?.firstAidSteps[stepIdx] ?? null;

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

  const pmRahatDoc = POLICY_DOCS[0];
  const rahVeerDoc = POLICY_DOCS[1];

  const handleCopyBrief = async () => {
    if (!result?.erBrief) return;
    try {
      await navigator.clipboard.writeText(result.erBrief);
      setCopiedBrief(true);
      setTimeout(() => setCopiedBrief(false), 1800);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const goStep = (next: number) => {
    if (!result) return;
    const clamped = Math.max(0, Math.min(result.firstAidSteps.length - 1, next));
    setStepIdx(clamped);
    const s = result.firstAidSteps[clamped];
    speakText(
      lang === "hi" ? `${s.titleHi}. ${s.stepHi}` : `${s.titleEn}. ${s.stepEn}`,
      lang
    );
  };

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[440px] flex-col bg-[#F6F5F0] text-[#111110] sm:border-x sm:border-[#D8D4C8]">
      {/* Architectural Top Bar — single hairline, zero pill soup */}
      <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-[#111110] bg-[#F6F5F0] px-4">
        <div className="flex items-center gap-3">
          {result ? (
            <button
              type="button"
              onClick={() => {
                stopSpeaking();
                setResult(null);
              }}
              className="tap-press -ml-1.5 flex h-11 w-11 items-center justify-center text-[#111110]"
              aria-label="Back"
            >
              <ArrowLeft className="h-5 w-5" strokeWidth={2.2} />
            </button>
          ) : (
            <span className="inline-block h-3.5 w-3.5 bg-[#C8281E]" aria-hidden />
          )}
          <span className="text-[15px] font-bold tracking-[-0.02em]">
            Rah-Saathi
          </span>
        </div>

        <div className="flex items-center gap-4 text-[12px] font-semibold">
          <button
            type="button"
            onClick={() => setDemoOffline((v) => !v)}
            className="tap-press inline-flex h-11 items-center gap-1.5"
            title="Toggle simulated offline mode"
          >
            <span
              className={`h-2 w-2 rounded-full ${
                isOffline ? "bg-[#8A3D00]" : "bg-[#0B6B62]"
              }`}
            />
            <span className={isOffline ? "text-[#8A3D00]" : "text-[#0B6B62]"}>
              {isOffline
                ? lang === "hi"
                  ? "ऑफ़लाइन"
                  : "Offline"
                : lang === "hi"
                  ? "ऑनलाइन"
                  : "Online"}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setLang((l) => (l === "hi" ? "en" : "hi"))}
            className="tap-press h-11 border-l border-[#D8D4C8] pl-4 font-bold tracking-wide text-[#111110]"
          >
            {lang === "hi" ? "EN" : "हिं"}
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 overflow-y-auto px-4 pb-28">
        <AnimatePresence mode="wait">
          {!result ? (
            <motion.div
              key="intake"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.16 }}
              className="flex flex-col"
            >
              {/* Primary Heading — crisp civic scale */}
              <div className="border-b border-[#D8D4C8] pb-4 pt-5">
                <div className="flex items-baseline justify-between gap-2">
                  <h1 className="text-[28px] font-bold leading-[1.08] tracking-[-0.03em] text-[#111110]">
                    {lang === "hi" ? "सड़क हादसे में मदद" : "Road crash help"}
                  </h1>
                  <span className="num-tab shrink-0 font-mono text-[11px] font-medium text-[#6A6760]">
                    {gpsStatus === "ready" && coords
                      ? `${coords.lat.toFixed(3)}, ${coords.lng.toFixed(3)}`
                      : gpsStatus === "locating"
                        ? "GPS…"
                        : (
                          <button
                            type="button"
                            onClick={requestGps}
                            className="underline underline-offset-2 text-[#111110]"
                          >
                            GPS off
                          </button>
                        )}
                  </span>
                </div>
                <p className="mt-1.5 text-[14px] leading-snug text-[#4A4843]">
                  {lang === "hi"
                    ? "सीधे बोलें या नीचे विकल्प चुनें। लॉगिन या टाइपिंग की ज़रूरत नहीं।"
                    : "Speak naturally or tap what you see. No login, no typing."}
                </p>
              </div>

              {/* Primary Control — flat, authoritative, zero glowing halo */}
              <div className="py-5">
                <button
                  type="button"
                  onClick={toggleVoice}
                  disabled={loading}
                  className={`tap-press flex w-full items-center justify-between px-5 py-5 text-left text-white ${
                    listening
                      ? "bg-[#A61F17]"
                      : isOffline
                        ? "bg-[#111110]"
                        : "bg-[#C8281E]"
                  }`}
                  aria-label={lang === "hi" ? "बोलने के लिए दबाएं" : "Tap and speak"}
                >
                  <div>
                    <span className="block text-[20px] font-bold leading-tight tracking-[-0.02em]">
                      {loading
                        ? lang === "hi"
                          ? "योजना बन रही है…"
                          : "Preparing steps…"
                        : listening
                          ? lang === "hi"
                            ? "सुन रहे हैं… दबाकर रोकें"
                            : "Listening… tap to stop"
                          : isOffline
                            ? lang === "hi"
                              ? "ऑफ़लाइन उपचार खोलें"
                              : "Start offline aid"
                            : lang === "hi"
                              ? "बोलने के लिए दबाएं"
                              : "Tap and speak"}
                    </span>
                    <span className="mt-1 block text-[12px] font-medium text-white/85">
                      {isOffline
                        ? lang === "hi"
                          ? "बिना इंटरनेट के सत्यापित नियम"
                          : "Verified steps without internet"
                        : lang === "hi"
                          ? "हिंदी · हिंग्लिश · अंग्रेज़ी"
                          : "Hindi · Hinglish · English"}
                    </span>
                  </div>
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center border border-white/30 bg-white/10">
                    {listening ? (
                      <MicOff className="h-6 w-6" strokeWidth={2.2} />
                    ) : (
                      <Mic className="h-6 w-6" strokeWidth={2.2} />
                    )}
                  </div>
                </button>

                {transcript && (
                  <p className="mt-3 border-l-2 border-[#111110] pl-3 text-[13px] leading-relaxed text-[#111110]">
                    {transcript}
                  </p>
                )}
              </div>

              {/* Ruled Injury Selector — zero stacked icon-tile cards */}
              <section className="border-t border-[#D8D4C8] pt-3">
                <p className="mb-1 text-[11px] font-bold uppercase tracking-[0.08em] text-[#6A6760]">
                  {lang === "hi"
                    ? "या स्थिति चुनें (बिना बोले)"
                    : "Or select condition"}
                </p>

                <div className="divide-y divide-[#D8D4C8] border-b border-[#D8D4C8]">
                  {QUICK_INJURY_BUTTONS.map((btn) => {
                    const active = selectedTags.includes(btn.code);
                    return (
                      <button
                        key={btn.code}
                        type="button"
                        onClick={() => toggleQuickTag(btn.code)}
                        className={`tap-press flex min-h-[56px] w-full items-center justify-between px-1 py-3 text-left ${
                          active ? "bg-[#111110] px-3 text-white" : "text-[#111110]"
                        }`}
                      >
                        <div className="flex items-center gap-3.5">
                          <IconBadge
                            iconKey={btn.iconKey}
                            className={`h-5 w-5 shrink-0 ${
                              active
                                ? "text-white"
                                : btn.accent === "red"
                                  ? "text-[#C8281E]"
                                  : btn.accent === "teal"
                                    ? "text-[#0B6B62]"
                                    : "text-[#111110]"
                            }`}
                          />
                          <div>
                            <span className="block text-[15px] font-semibold leading-tight">
                              {lang === "hi" ? btn.labelHi : btn.labelEn}
                            </span>
                            <span
                              className={`mt-0.5 block text-[12px] ${
                                active ? "text-white/75" : "text-[#6A6760]"
                              }`}
                            >
                              {lang === "hi" ? btn.subHi : btn.subEn}
                            </span>
                          </div>
                        </div>
                        <span
                          className={`flex h-6 w-6 items-center justify-center border ${
                            active
                              ? "border-white bg-white text-[#111110]"
                              : "border-[#B8B3A5]"
                          }`}
                        >
                          {active && <Check className="h-4 w-4" strokeWidth={2.5} />}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  disabled={loading}
                  onClick={() => runRescue()}
                  className="tap-press mt-4 flex h-12 w-full items-center justify-between bg-[#0B6B62] px-4 text-[14px] font-bold text-white disabled:opacity-60"
                >
                  <span>
                    {loading
                      ? lang === "hi"
                        ? "लोड हो रहा है…"
                        : "Loading…"
                      : lang === "hi"
                        ? "उपचार और अस्पताल दिखाएं"
                        : "Show first aid & hospital"}
                  </span>
                  <ArrowRight className="h-4 w-4" strokeWidth={2.4} />
                </button>
              </section>

              {/* Flat Rights Summary — tabular numbers, open hairline grid */}
              <section className="mt-6 grid grid-cols-2 border-y border-[#D8D4C8]">
                <div className="border-r border-[#D8D4C8] py-3.5 pr-3">
                  <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#0B6B62]">
                    PM-RAHAT
                  </p>
                  <p className="num-tab mt-1 text-[20px] font-bold leading-none tracking-[-0.02em]">
                    ₹1.5L
                  </p>
                  <p className="mt-1 text-[12px] text-[#4A4843]">
                    {lang === "hi" ? "कैशलेस इलाज (7 दिन)" : "Cashless care (7 days)"}
                  </p>
                </div>
                <div className="py-3.5 pl-4">
                  <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#4A4843]">
                    Rah-Veer
                  </p>
                  <p className="num-tab mt-1 text-[20px] font-bold leading-none tracking-[-0.02em]">
                    ₹25,000
                  </p>
                  <p className="mt-1 text-[12px] text-[#4A4843]">
                    {lang === "hi" ? "इनाम + क़ानूनी सुरक्षा" : "Reward + legal shield"}
                  </p>
                </div>
              </section>

              {/* Evaluator Quick Scenarios — understated ruled links */}
              <section className="mt-5 pb-4">
                <p className="mb-1.5 text-[11px] font-bold uppercase tracking-[0.08em] text-[#6A6760]">
                  {lang === "hi" ? "डेमो परीक्षण" : "Sample crash inputs"}
                </p>
                <div className="divide-y divide-[#D8D4C8]">
                  {DEMO_SCENARIOS.map((sc) => (
                    <button
                      key={sc.id}
                      type="button"
                      onClick={() => runDemoScenario(sc)}
                      className="tap-press flex min-h-[44px] w-full items-center justify-between py-2 text-left text-[13px] font-medium text-[#111110] hover:text-[#0B6B62]"
                    >
                      <span>{lang === "hi" ? sc.labelHi : sc.labelEn}</span>
                      <span className="num-tab font-mono text-[11px] text-[#6A6760]">
                        {sc.highwayHint} ↗
                      </span>
                    </button>
                  ))}
                </div>
              </section>
            </motion.div>
          ) : (
            <motion.div
              key="results"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.16 }}
              className="flex flex-col"
            >
              {/* Status Strip */}
              <div className="flex items-center justify-between border-b border-[#D8D4C8] py-3 text-[12px]">
                <span className="font-semibold text-[#4A4843]">
                  {result.mode === "ONLINE_AI"
                    ? "Live AI triage"
                    : result.mode === "OFFLINE_FALLBACK"
                      ? lang === "hi"
                        ? "ऑफ़लाइन सत्यापित नियम"
                        : "Offline verified rules"
                      : lang === "hi"
                        ? "त्वरित नियम मोड"
                        : "Rule-based fallback"}
                </span>
                <span className="num-tab font-mono text-[11px] font-semibold text-[#C8281E]">
                  {result.isNationalHwy
                    ? `${result.highwayRef ?? "NH"} · CALL 1033`
                    : `${result.severity} · CALL ${result.recommendedCall}`}
                </span>
              </div>

              {/* Editorial Underline Tabs */}
              <nav
                className="grid grid-cols-3 border-b border-[#D8D4C8]"
                aria-label="Rescue sections"
              >
                {(
                  [
                    { id: "aid", labelHi: "उपचार", labelEn: "First Aid" },
                    { id: "map", labelHi: "अस्पताल", labelEn: "Hospital" },
                    { id: "rights", labelHi: "₹1.5L कार्ड", labelEn: "Desk Card" },
                  ] as const
                ).map((t) => {
                  const active = activeTab === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setActiveTab(t.id)}
                      className={`tap-press -mb-px h-12 border-b-2 text-[13px] font-bold ${
                        active
                          ? "border-[#111110] text-[#111110]"
                          : "border-transparent text-[#6A6760]"
                      }`}
                    >
                      {lang === "hi" ? t.labelHi : t.labelEn}
                    </button>
                  );
                })}
              </nav>

              {/* TAB 1: First Aid */}
              {activeTab === "aid" && currentStep && (
                <div className="pt-5">
                  <p className="mb-5 text-[13px] leading-relaxed text-[#4A4843]">
                    {lang === "hi"
                      ? result.triageSummaryHi
                      : result.triageSummaryEn}
                  </p>

                  <motion.div
                    key={currentStep.code}
                    initial={{ opacity: 0, x: 8 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.14 }}
                  >
                    <div className="mb-4 flex items-center justify-between border-b border-[#D8D4C8] pb-3">
                      <span className="num-tab font-mono text-[12px] font-semibold text-[#C8281E]">
                        {String(stepIdx + 1).padStart(2, "0")} /{" "}
                        {String(result.firstAidSteps.length).padStart(2, "0")}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          if (speaking) {
                            stopSpeaking();
                          } else {
                            speakText(
                              lang === "hi"
                                ? `${currentStep.titleHi}. ${currentStep.stepHi}`
                                : `${currentStep.titleEn}. ${currentStep.stepEn}`,
                              lang
                            );
                          }
                        }}
                        className="tap-press inline-flex h-10 items-center gap-1.5 text-[13px] font-bold text-[#111110]"
                      >
                        {speaking ? (
                          <>
                            <VolumeX className="h-4 w-4 text-[#C8281E]" />
                            {lang === "hi" ? "रोकें" : "Stop audio"}
                          </>
                        ) : (
                          <>
                            <Volume2 className="h-4 w-4 text-[#0B6B62]" />
                            {lang === "hi" ? "आवाज़ में सुनें" : "Read aloud"}
                          </>
                        )}
                      </button>
                    </div>

                    <h2 className="text-[26px] font-bold leading-[1.15] tracking-[-0.025em] text-[#111110]">
                      {lang === "hi" ? currentStep.titleHi : currentStep.titleEn}
                    </h2>
                    <p className="mt-3 max-w-[60ch] text-[16px] leading-[1.55] text-[#2A2926]">
                      {lang === "hi" ? currentStep.stepHi : currentStep.stepEn}
                    </p>

                    {(currentStep.warningEn || currentStep.warningHi) && (
                      <p className="mt-4 bg-[#F9EED9] px-3.5 py-3 text-[13px] font-semibold leading-snug text-[#8A3D00]">
                        {lang === "hi"
                          ? currentStep.warningHi
                          : currentStep.warningEn}
                      </p>
                    )}

                    <div className="mt-6 flex gap-2">
                      <button
                        type="button"
                        disabled={stepIdx === 0}
                        onClick={() => goStep(stepIdx - 1)}
                        className="tap-press flex h-12 flex-1 items-center justify-center gap-1.5 border border-[#111110] text-[14px] font-bold text-[#111110] disabled:opacity-35"
                      >
                        <ArrowLeft className="h-4 w-4" />
                        {lang === "hi" ? "पिछला" : "Prev"}
                      </button>
                      {stepIdx < result.firstAidSteps.length - 1 ? (
                        <button
                          type="button"
                          onClick={() => goStep(stepIdx + 1)}
                          className="tap-press flex h-12 flex-[1.7] items-center justify-center gap-1.5 bg-[#111110] text-[14px] font-bold text-white"
                        >
                          {lang === "hi" ? "अगला कदम" : "Next step"}
                          <ArrowRight className="h-4 w-4" />
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setActiveTab("map")}
                          className="tap-press flex h-12 flex-[1.7] items-center justify-center gap-1.5 bg-[#0B6B62] text-[14px] font-bold text-white"
                        >
                          {lang === "hi" ? "अस्पताल देखें" : "Open hospitals"}
                          <ArrowRight className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </motion.div>
                </div>
              )}

              {/* TAB 2: Hospital Map & Directory */}
              {activeTab === "map" && (
                <div className="pt-4">
                  {coords && !isOffline ? (
                    <div className="mb-3">
                      <HospitalMap
                        userLat={coords.lat}
                        userLng={coords.lng}
                        hospitals={result.hospitals}
                        selectedId={activeHospital?.id ?? null}
                        onSelect={(h) => setSelectedHospitalId(h.id)}
                      />
                    </div>
                  ) : isOffline ? (
                    <p className="mb-3 bg-[#F9EED9] px-3 py-2.5 text-[12px] font-semibold text-[#8A3D00]">
                      {lang === "hi"
                        ? "ऑफ़लाइन: लाइव मैप बंद है। सैटेलाइट GPS से सीधी दूरी दिखाई जा रही है।"
                        : "Offline: live map paused. Showing straight-line distance from GPS."}
                    </p>
                  ) : null}

                  <div className="divide-y divide-[#D8D4C8] border-y border-[#D8D4C8]">
                    {result.hospitals.map((h) => {
                      const active = h.id === activeHospital?.id;
                      const gmapsUrl = buildGoogleMapsDirUrl(
                        h.lat,
                        h.lng,
                        coords?.lat,
                        coords?.lng
                      );
                      return (
                        <div
                          key={h.id}
                          onClick={() => setSelectedHospitalId(h.id)}
                          className={`cursor-pointer py-3.5 ${
                            active ? "bg-[#E7F2F0] px-3" : "px-0.5"
                          }`}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.06em] text-[#0B6B62]">
                                {h.traumaLevel.replace("_", " ")}
                              </p>
                              <h3 className="mt-0.5 text-[15px] font-bold leading-snug text-[#111110]">
                                {h.name}
                              </h3>
                              <p className="mt-0.5 text-[12px] text-[#4A4843]">
                                {h.confidenceNote}
                              </p>
                            </div>
                            <div className="num-tab shrink-0 text-right">
                              <p className="text-[18px] font-bold leading-none text-[#111110]">
                                {h.etaMinutes
                                  ? `${h.etaMinutes}m`
                                  : `${h.distanceKm} km`}
                              </p>
                              {h.etaMinutes && (
                                <p className="mt-1 text-[11px] text-[#6A6760]">
                                  {h.distanceKm} km
                                </p>
                              )}
                            </div>
                          </div>

                          <div className="mt-3 flex gap-2">
                            <a
                              href={gmapsUrl}
                              target="_blank"
                              rel="noreferrer"
                              onClick={(e) => e.stopPropagation()}
                              className="tap-press flex h-11 flex-1 items-center justify-center gap-1.5 bg-[#0B6B62] text-[13px] font-bold text-white"
                            >
                              {lang === "hi" ? "रास्ता खोलें" : "Navigate"}
                              <ArrowUpRight className="h-4 w-4" />
                            </a>
                            {h.phone && (
                              <a
                                href={`tel:${h.phone}`}
                                onClick={(e) => e.stopPropagation()}
                                className="tap-press flex h-11 items-center justify-center gap-1.5 border border-[#111110] bg-white px-4 text-[13px] font-bold text-[#111110]"
                              >
                                <Phone className="h-3.5 w-3.5" />
                                {lang === "hi" ? "कॉल" : "Call"}
                              </a>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* TAB 3: Official-Style PM-RAHAT & Rah-Veer Desk Slip */}
              {activeTab === "rights" && (
                <div className="pt-4">
                  <div className="border-2 border-[#111110] bg-white p-4">
                    <div className="flex items-center justify-between border-b border-[#D8D4C8] pb-2.5">
                      <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#0B6B62]">
                        PM-RAHAT Notice
                      </span>
                      <span className="text-[11px] font-semibold text-[#4A4843]">
                        {lang === "hi" ? "अस्पताल डेस्क पर दिखाएं" : "Show at ER desk"}
                      </span>
                    </div>

                    <p className="num-tab mt-3 text-[28px] font-bold leading-none tracking-[-0.03em] text-[#111110]">
                      ₹1,50,000
                    </p>
                    <p className="mt-1 text-[13px] font-semibold text-[#0B6B62]">
                      {lang === "hi"
                        ? "कैशलेस इलाज · 7 दिन · 24–48 घंटे ज़रूरी स्थिरीकरण"
                        : "Cashless care · 7 days · 24–48 hr mandatory stabilization"}
                    </p>

                    <ul className="mt-3 space-y-1.5 border-t border-[#D8D4C8] pt-3 text-[13px] leading-snug text-[#2A2926]">
                      {(lang === "hi"
                        ? pmRahatDoc.bulletsHi
                        : pmRahatDoc.bulletsEn
                      ).map((b, i) => (
                        <li key={i}>— {b}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="mt-4 border-y border-[#D8D4C8] py-4">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#111110]">
                        Rah-Veer (Good Samaritan)
                      </span>
                      {result.receiptCode && (
                        <span className="num-tab font-mono text-[11px] font-semibold text-[#4A4843]">
                          #{result.receiptCode}
                        </span>
                      )}
                    </div>
                    <p className="num-tab mt-1.5 text-[20px] font-bold tracking-[-0.02em] text-[#111110]">
                      {lang === "hi"
                        ? rahVeerDoc.headlineHi
                        : rahVeerDoc.headlineEn}
                    </p>
                    <ul className="mt-2.5 space-y-1.5 text-[13px] leading-snug text-[#2A2926]">
                      {(lang === "hi"
                        ? rahVeerDoc.bulletsHi
                        : rahVeerDoc.bulletsEn
                      ).map((b, i) => (
                        <li key={i}>— {b}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="mt-4 pb-4">
                    <div className="mb-1.5 flex items-center justify-between">
                      <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#6A6760]">
                        {lang === "hi" ? "अस्पताल प्री-अराइवल संदेश" : "ER handover brief"}
                      </p>
                      <button
                        type="button"
                        onClick={handleCopyBrief}
                        className="tap-press inline-flex h-9 items-center gap-1 text-[12px] font-bold text-[#111110]"
                      >
                        {copiedBrief ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-[#0B6B62]" />
                            Copied
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" />
                            Copy
                          </>
                        )}
                      </button>
                    </div>
                    <p className="border border-[#D8D4C8] bg-white p-3 font-mono text-[11px] leading-relaxed text-[#2A2926]">
                      {result.erBrief}
                    </p>
                  </div>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* Fixed Emergency Bar — hard top rule, flat high-contrast cells */}
      <footer className="fixed bottom-0 left-1/2 z-30 w-full max-w-[440px] -translate-x-1/2 border-t border-[#111110] bg-[#F6F5F0] sm:border-x sm:border-[#D8D4C8]">
        <div className="grid grid-cols-4 divide-x divide-[#D8D4C8]">
          {(
            [
              {
                num: "1033",
                label: lang === "hi" ? "हाईवे" : "NH",
                highlight: result?.recommendedCall === "1033",
              },
              {
                num: "108",
                label: lang === "hi" ? "एम्बुलेंस" : "Ambulance",
                highlight: !result || result.recommendedCall === "108",
              },
              {
                num: "112",
                label: lang === "hi" ? "पुलिस" : "ERSS",
                highlight: result?.recommendedCall === "112",
              },
            ] as const
          ).map((call) => (
            <a
              key={call.num}
              href={`tel:${call.num}`}
              className={`tap-press flex h-[60px] flex-col items-center justify-center ${
                call.highlight
                  ? "bg-[#C8281E] text-white"
                  : "bg-[#F6F5F0] text-[#111110]"
              }`}
            >
              <span className="num-tab flex items-center gap-1 text-[15px] font-bold leading-none">
                <Phone className="h-3 w-3" />
                {call.num}
              </span>
              <span
                className={`mt-1 text-[10px] font-semibold ${
                  call.highlight ? "text-white/90" : "text-[#6A6760]"
                }`}
              >
                {call.label}
              </span>
            </a>
          ))}

          <a
            href={smsHref}
            className="tap-press flex h-[60px] flex-col items-center justify-center bg-[#111110] text-white"
          >
            <span className="flex items-center gap-1 text-[13px] font-bold leading-none">
              <MessageSquare className="h-3.5 w-3.5" />
              SMS
            </span>
            <span className="mt-1 text-[10px] font-semibold text-white/80">
              {lang === "hi" ? "GPS भेजें" : "Send GPS"}
            </span>
          </a>
        </div>
      </footer>
    </div>
  );
}
