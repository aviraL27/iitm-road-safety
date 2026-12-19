"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  ExternalLink,
  HeartHandshake,
  MapPin,
  MessageSquare,
  Mic,
  MicOff,
  Navigation,
  Phone,
  ShieldCheck,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
  Zap,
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
    <div className="flex h-[220px] w-full items-center justify-center rounded-2xl border border-[#E3DFD7] bg-[#EAE6DD] text-xs font-medium text-[#5C5953]">
      Loading map…
    </div>
  ),
});

type ActiveTab = "aid" | "map" | "rights";

// Minimal Web Speech API typing for browser compatibility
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

  // Track real connectivity + register PWA service worker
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

  // Attempt satellite GPS passively (works even offline)
  const requestGps = useCallback(() => {
    if (!("geolocation" in navigator)) {
      setGpsStatus("error");
      return;
    }
    setGpsStatus("locating");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        });
        setGpsStatus("ready");
      },
      () => {
        setGpsStatus("error");
      },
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

  // Stop speech when unmounting or navigating away from steps
  useEffect(() => () => stopSpeaking(), [stopSpeaking]);

  const buildOfflineResult = useCallback(
    (tags: InjuryCode[], spoken: string, lat: number | null, lng: number | null): TriageResult => {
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
        confidenceNote:
          "Saved offline hospital index — call ahead to confirm trauma care",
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
          "Offline mode active: showing verified Red Cross first-aid steps and saved hospitals using satellite GPS.",
        triageSummaryHi:
          "ऑफ़लाइन मोड चालू: बिना इंटरनेट के सत्यापित प्राथमिक उपचार और सेव किए गए अस्पताल दिखाए जा रहे हैं।",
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

      if (isOffline) {
        const offlineRes = buildOfflineResult(
          activeTags,
          activeTranscript,
          activeCoords?.lat ?? null,
          activeCoords?.lng ?? null
        );
        setResult(offlineRes);
        setSelectedHospitalId(offlineRes.hospitals[0]?.id ?? null);
        setStepIdx(0);
        setActiveTab("aid");
        setLoading(false);
        const firstStep = offlineRes.firstAidSteps[0];
        if (firstStep) {
          speakText(
            lang === "hi" ? `${firstStep.titleHi}. ${firstStep.stepHi}` : `${firstStep.titleEn}. ${firstStep.stepEn}`,
            lang
          );
        }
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
        const data = (await res.json()) as TriageResult;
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
      } catch {
        // Seamless automatic downgrade to offline mode
        const offlineRes = buildOfflineResult(
          activeTags,
          activeTranscript,
          activeCoords?.lat ?? null,
          activeCoords?.lng ?? null
        );
        setResult(offlineRes);
        setSelectedHospitalId(offlineRes.hospitals[0]?.id ?? null);
        setStepIdx(0);
        setActiveTab("aid");
      } finally {
        setLoading(false);
      }
    },
    [transcript, selectedTags, coords, isOffline, buildOfflineResult, lang, speakText, stopSpeaking]
  );

  const toggleVoice = () => {
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor || isOffline) {
      // No browser STT or offline → jump right into offline icon flow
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
    rec.onerror = () => {
      setListening(false);
    };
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
    const tags = result?.injuryTags ?? (selectedTags.length > 0 ? selectedTags : ["UNCONSCIOUS"]);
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

  const ui = {
    tagline: lang === "hi" ? "बोलें या दबाएं — तुरंत मदद" : "Tap or speak — instant help",
    micIdle: lang === "hi" ? "बोलने के लिए दबाएं" : "Tap & Speak",
    micListening: lang === "hi" ? "सुन रहे हैं…" : "Listening…",
    micSub:
      isOffline
        ? lang === "hi"
          ? "ऑफ़लाइन: नीचे चित्र चुनें"
          : "Offline: tap pictures below"
        : lang === "hi"
          ? "हिंदी / हिंग्लिश / अंग्रेज़ी में बोलें"
          : "Speak Hindi, Hinglish, or English",
    quickHeading:
      lang === "hi"
        ? "या चित्र दबाएं (बिना बोले / ऑफ़लाइन)"
        : "Or tap pictures (no voice / offline)",
    getHelpBtn:
      lang === "hi" ? "तुरंत मदद और अस्पताल दिखाएं" : "Show First Aid & Hospital",
    demoLabel:
      lang === "hi" ? "डेमो परिदृश्य (1-टैप):" : "Try live scenario:",
  };

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[460px] flex-col bg-[#FAF9F6] shadow-[0_0_0_1px_#E3DFD7] sm:my-4 sm:min-h-[calc(100dvh-2rem)] sm:overflow-hidden sm:rounded-[28px]">
      {/* Slim Top Bar */}
      <header className="sticky top-0 z-20 flex items-center justify-between border-b border-[#E3DFD7] bg-[#FAF9F6]/95 px-4 py-3 backdrop-blur-sm">
        <div className="flex items-center gap-2.5">
          {result ? (
            <button
              type="button"
              onClick={() => {
                stopSpeaking();
                setResult(null);
              }}
              className="tap-press flex h-9 w-9 items-center justify-center rounded-full border border-[#E3DFD7] bg-white text-[#141413]"
              aria-label="Back to home"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
          ) : (
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#D92D20] text-white">
              <ShieldCheck className="h-5 w-5" strokeWidth={2.2} />
            </div>
          )}
          <div className="leading-tight">
            <p className="text-[15px] font-bold tracking-tight text-[#141413]">
              Rah-Saathi
            </p>
            <p className="text-[11px] font-medium text-[#5C5953]">
              {ui.tagline}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {/* Online / Offline Demo Switch */}
          <button
            type="button"
            onClick={() => setDemoOffline((v) => !v)}
            className={`tap-press inline-flex items-center gap-1 rounded-full border px-2.5 py-1.5 text-[11px] font-semibold ${
              isOffline
                ? "border-[#FCD34D] bg-[#FEF3C7] text-[#92400E]"
                : "border-[#CCE7E3] bg-[#E6F4F1] text-[#0F766E]"
            }`}
            title="Toggle simulated offline mode"
          >
            {isOffline ? (
              <>
                <WifiOff className="h-3.5 w-3.5" />
                {lang === "hi" ? "ऑफ़लाइन" : "Offline"}
              </>
            ) : (
              <>
                <Wifi className="h-3.5 w-3.5" />
                {lang === "hi" ? "ऑनलाइन" : "Online"}
              </>
            )}
          </button>

          {/* Language Toggle */}
          <button
            type="button"
            onClick={() => setLang((l) => (l === "hi" ? "en" : "hi"))}
            className="tap-press rounded-full border border-[#E3DFD7] bg-white px-2.5 py-1.5 text-[11px] font-bold text-[#141413]"
          >
            {lang === "hi" ? "EN" : "हिं"}
          </button>
        </div>
      </header>

      {/* Main Scrollable Content */}
      <main className="flex-1 overflow-y-auto px-4 pb-28 pt-5">
        <AnimatePresence mode="wait">
          {!result ? (
            <motion.div
              key="intake"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
              className="flex flex-col"
            >
              {/* Status Line: GPS */}
              <div className="mb-5 flex items-center justify-between rounded-xl border border-[#E3DFD7] bg-white px-3.5 py-2.5 text-xs">
                <div className="flex items-center gap-2 text-[#141413]">
                  <MapPin
                    className={`h-4 w-4 ${
                      gpsStatus === "ready"
                        ? "text-[#0F766E]"
                        : "text-[#B54708]"
                    }`}
                  />
                  <span className="font-medium">
                    {gpsStatus === "ready" && coords
                      ? `${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)}`
                      : gpsStatus === "locating"
                        ? lang === "hi"
                          ? "GPS ढूँढ रहे हैं…"
                          : "Finding satellite GPS…"
                        : lang === "hi"
                          ? "GPS बंद — डेमो चुनें या चालू करें"
                          : "GPS off — enable or pick demo"}
                  </span>
                </div>
                {gpsStatus !== "ready" && (
                  <button
                    type="button"
                    onClick={requestGps}
                    className="font-bold text-[#0F766E]"
                  >
                    {lang === "hi" ? "चालू करें" : "Retry"}
                  </button>
                )}
              </div>

              {/* Hero: Giant Tactile Mic Button */}
              <div className="mb-6 flex flex-col items-center text-center">
                <div className="relative flex items-center justify-center">
                  {listening && (
                    <motion.span
                      className="absolute h-44 w-44 rounded-full bg-[#D92D20]/15"
                      initial={{ scale: 0.85, opacity: 0.8 }}
                      animate={{ scale: 1.25, opacity: 0 }}
                      transition={{
                        repeat: Infinity,
                        duration: 1.4,
                        ease: "easeOut",
                      }}
                    />
                  )}
                  <button
                    type="button"
                    onClick={toggleVoice}
                    disabled={loading}
                    className={`tap-press relative flex h-40 w-40 flex-col items-center justify-center rounded-full text-white shadow-[0_14px_32px_rgba(217,45,32,0.28)] ${
                      listening
                        ? "bg-[#B42318]"
                        : isOffline
                          ? "bg-[#141413] shadow-[0_12px_28px_rgba(20,20,19,0.22)]"
                          : "bg-[#D92D20] hover:bg-[#C4251A]"
                    }`}
                    aria-label={ui.micIdle}
                  >
                    {listening ? (
                      <MicOff className="mb-2 h-11 w-11" strokeWidth={2.2} />
                    ) : (
                      <Mic className="mb-2 h-11 w-11" strokeWidth={2.2} />
                    )}
                    <span className="px-3 text-[15px] font-bold leading-tight">
                      {loading
                        ? lang === "hi"
                          ? "मदद बन रही…"
                          : "Analyzing…"
                        : listening
                          ? ui.micListening
                          : isOffline
                            ? lang === "hi"
                              ? "ऑफ़लाइन मदद"
                              : "Offline Aid"
                            : ui.micIdle}
                    </span>
                  </button>
                </div>

                <p className="mt-4 text-xs font-medium text-[#5C5953]">
                  {ui.micSub}
                </p>

                {transcript && (
                  <div className="mt-3 w-full rounded-xl border border-[#E3DFD7] bg-white px-3.5 py-2.5 text-left text-sm font-medium text-[#141413]">
                    “{transcript}”
                  </div>
                )}
              </div>

              {/* 4 Big Picture Buttons (Zero-Typing / Offline Fallback) */}
              <section className="mb-4">
                <p className="mb-2.5 text-xs font-bold uppercase tracking-wider text-[#5C5953]">
                  {ui.quickHeading}
                </p>
                <div className="grid grid-cols-2 gap-2.5">
                  {QUICK_INJURY_BUTTONS.map((btn) => {
                    const active = selectedTags.includes(btn.code);
                    return (
                      <button
                        key={btn.code}
                        type="button"
                        onClick={() => toggleQuickTag(btn.code)}
                        className={`tap-press flex flex-col items-start rounded-2xl border p-3.5 text-left ${
                          active
                            ? "border-[#141413] bg-[#141413] text-white"
                            : "border-[#E3DFD7] bg-white text-[#141413] hover:border-[#CBC5B9]"
                        }`}
                      >
                        <div
                          className={`mb-2.5 flex h-10 w-10 items-center justify-center rounded-xl ${
                            active
                              ? "bg-white/15 text-white"
                              : btn.accent === "red"
                                ? "bg-[#FEE4E2] text-[#D92D20]"
                                : btn.accent === "amber"
                                  ? "bg-[#FEF3C7] text-[#B54708]"
                                  : btn.accent === "teal"
                                    ? "bg-[#E6F4F1] text-[#0F766E]"
                                    : "bg-[#EFECE6] text-[#3F3D38]"
                          }`}
                        >
                          <IconBadge iconKey={btn.iconKey} className="h-5 w-5" />
                        </div>
                        <span className="text-sm font-bold leading-snug">
                          {lang === "hi" ? btn.labelHi : btn.labelEn}
                        </span>
                        <span
                          className={`mt-0.5 text-[11px] font-medium ${
                            active ? "text-white/75" : "text-[#5C5953]"
                          }`}
                        >
                          {lang === "hi" ? btn.subHi : btn.subEn}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  disabled={loading}
                  onClick={() => runRescue()}
                  className="tap-press mt-3 flex w-full items-center justify-center gap-2 rounded-2xl bg-[#0F766E] px-4 py-3.5 text-sm font-bold text-white shadow-sm hover:bg-[#0D625C] disabled:opacity-60"
                >
                  {loading
                    ? lang === "hi"
                      ? "मदद तैयार हो रही है…"
                      : "Preparing rescue plan…"
                    : ui.getHelpBtn}
                  <ArrowRight className="h-4 w-4" />
                </button>
              </section>

              {/* Rights Promise Strip (Instant Trust) */}
              <div className="mb-5 grid grid-cols-2 gap-2.5">
                <div className="rounded-2xl border border-[#CCE7E3] bg-[#E6F4F1]/70 p-3">
                  <p className="text-[11px] font-bold uppercase tracking-wide text-[#0F766E]">
                    PM-RAHAT
                  </p>
                  <p className="mt-0.5 text-sm font-bold text-[#141413]">
                    ₹1.5L {lang === "hi" ? "कैशलेस" : "Cashless"}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#3F3D38]">
                    {lang === "hi" ? "पहले पैसे नहीं" : "No upfront deposit"}
                  </p>
                </div>
                <div className="rounded-2xl border border-[#E3DFD7] bg-white p-3">
                  <p className="text-[11px] font-bold uppercase tracking-wide text-[#5C5953]">
                    Rah-Veer
                  </p>
                  <p className="mt-0.5 text-sm font-bold text-[#141413]">
                    ₹25,000 {lang === "hi" ? "इनाम" : "Reward"}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#5C5953]">
                    {lang === "hi" ? "पूरी क़ानूनी सुरक्षा" : "Full legal shield"}
                  </p>
                </div>
              </div>

              {/* Compact 1-tap Demo Scenarios (great for hackathon evaluators) */}
              <section className="rounded-2xl border border-dashed border-[#D3CEC3] bg-[#F6F4EF] p-3">
                <p className="mb-2 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#5C5953]">
                  <Zap className="h-3.5 w-3.5 text-[#B54708]" />
                  {ui.demoLabel}
                </p>
                <div className="flex flex-col gap-1.5">
                  {DEMO_SCENARIOS.map((sc) => (
                    <button
                      key={sc.id}
                      type="button"
                      onClick={() => runDemoScenario(sc)}
                      className="tap-press flex items-center justify-between rounded-xl border border-[#E3DFD7] bg-white px-3 py-2 text-left text-xs font-semibold text-[#141413] hover:border-[#0F766E]"
                    >
                      <span>{lang === "hi" ? sc.labelHi : sc.labelEn}</span>
                      <span className="rounded-md bg-[#F3F1EC] px-1.5 py-0.5 text-[10px] font-bold text-[#5C5953]">
                        {sc.highwayHint}
                      </span>
                    </button>
                  ))}
                </div>
              </section>
            </motion.div>
          ) : (
            <motion.div
              key="results"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              transition={{ duration: 0.22 }}
              className="flex flex-col gap-3.5"
            >
              {/* Result Mode Banner */}
              <div className="flex items-center justify-between rounded-xl border border-[#E3DFD7] bg-white px-3 py-2 text-[11px]">
                <span className="font-bold text-[#141413]">
                  {result.mode === "ONLINE_AI"
                    ? "Groq AI Triage"
                    : result.mode === "OFFLINE_FALLBACK"
                      ? lang === "hi"
                        ? "ऑफ़लाइन सत्यापित नियम"
                        : "Offline Verified Rules"
                      : lang === "hi"
                        ? "त्वरित नियम मोड"
                        : "Rule-Based Fallback"}
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 font-bold ${
                    result.isNationalHwy
                      ? "bg-[#FEF3C7] text-[#92400E]"
                      : "bg-[#FEE4E2] text-[#B42318]"
                  }`}
                >
                  {result.isNationalHwy
                    ? `${result.highwayRef ?? "NH"} → 1033`
                    : `${lang === "hi" ? "कॉल" : "CALL"} ${result.recommendedCall}`}
                </span>
              </div>

              {/* Clean 3-Tab Switcher */}
              <div className="grid grid-cols-3 gap-1 rounded-2xl border border-[#E3DFD7] bg-[#EFECE6] p-1">
                {(
                  [
                    { id: "aid", labelHi: "1. उपचार", labelEn: "1. First Aid" },
                    { id: "map", labelHi: "2. अस्पताल", labelEn: "2. Hospital" },
                    { id: "rights", labelHi: "3. ₹1.5L कार्ड", labelEn: "3. Care Card" },
                  ] as const
                ).map((t) => {
                  const active = activeTab === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setActiveTab(t.id)}
                      className={`tap-press rounded-xl py-2.5 text-xs font-bold ${
                        active
                          ? "bg-white text-[#141413] shadow-sm"
                          : "text-[#5C5953]"
                      }`}
                    >
                      {lang === "hi" ? t.labelHi : t.labelEn}
                    </button>
                  );
                })}
              </div>

              {/* TAB 1: Out-Loud Step-by-Step First Aid */}
              {activeTab === "aid" && currentStep && (
                <div className="flex flex-col gap-3">
                  <div className="rounded-2xl border border-[#E3DFD7] bg-white p-4">
                    <p className="text-xs font-medium text-[#5C5953]">
                      {lang === "hi"
                        ? result.triageSummaryHi
                        : result.triageSummaryEn}
                    </p>
                  </div>

                  <motion.div
                    key={currentStep.code}
                    initial={{ opacity: 0, x: 10 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.18 }}
                    className="rounded-3xl border border-[#E3DFD7] bg-white p-5 shadow-sm"
                  >
                    <div className="mb-4 flex items-center justify-between">
                      <span className="rounded-full bg-[#FEE4E2] px-3 py-1 text-xs font-bold text-[#B42318]">
                        {lang === "hi"
                          ? `कदम ${stepIdx + 1} / ${result.firstAidSteps.length}`
                          : `Step ${stepIdx + 1} of ${result.firstAidSteps.length}`}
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
                        className="tap-press inline-flex items-center gap-1.5 rounded-full border border-[#E3DFD7] bg-[#FAF9F6] px-3 py-1.5 text-xs font-bold text-[#141413]"
                      >
                        {speaking ? (
                          <>
                            <VolumeX className="h-3.5 w-3.5 text-[#D92D20]" />
                            {lang === "hi" ? "रोकें" : "Stop"}
                          </>
                        ) : (
                          <>
                            <Volume2 className="h-3.5 w-3.5 text-[#0F766E]" />
                            {lang === "hi" ? "सुनें" : "Listen"}
                          </>
                        )}
                      </button>
                    </div>

                    <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#141413] text-white">
                      <IconBadge
                        iconKey={currentStep.iconKey}
                        className="h-7 w-7"
                      />
                    </div>

                    <h2 className="text-xl font-bold leading-snug tracking-tight text-[#141413]">
                      {lang === "hi" ? currentStep.titleHi : currentStep.titleEn}
                    </h2>
                    <p className="mt-2.5 text-[15px] leading-relaxed text-[#2D2B27]">
                      {lang === "hi" ? currentStep.stepHi : currentStep.stepEn}
                    </p>

                    {(currentStep.warningEn || currentStep.warningHi) && (
                      <div className="mt-4 rounded-xl border border-[#FCD34D] bg-[#FEF3C7] px-3.5 py-2.5 text-xs font-bold text-[#92400E]">
                        {lang === "hi"
                          ? currentStep.warningHi
                          : currentStep.warningEn}
                      </div>
                    )}

                    {/* Step Navigation */}
                    <div className="mt-5 flex items-center gap-2">
                      <button
                        type="button"
                        disabled={stepIdx === 0}
                        onClick={() => {
                          const next = Math.max(0, stepIdx - 1);
                          setStepIdx(next);
                          const s = result.firstAidSteps[next];
                          speakText(
                            lang === "hi"
                              ? `${s.titleHi}. ${s.stepHi}`
                              : `${s.titleEn}. ${s.stepEn}`,
                            lang
                          );
                        }}
                        className="tap-press flex h-12 flex-1 items-center justify-center gap-1 rounded-xl border border-[#E3DFD7] bg-[#FAF9F6] text-sm font-bold text-[#141413] disabled:opacity-40"
                      >
                        <ArrowLeft className="h-4 w-4" />
                        {lang === "hi" ? "पिछला" : "Back"}
                      </button>
                      {stepIdx < result.firstAidSteps.length - 1 ? (
                        <button
                          type="button"
                          onClick={() => {
                            const next = stepIdx + 1;
                            setStepIdx(next);
                            const s = result.firstAidSteps[next];
                            speakText(
                              lang === "hi"
                                ? `${s.titleHi}. ${s.stepHi}`
                                : `${s.titleEn}. ${s.stepEn}`,
                              lang
                            );
                          }}
                          className="tap-press flex h-12 flex-[1.6] items-center justify-center gap-1 rounded-xl bg-[#141413] text-sm font-bold text-white"
                        >
                          {lang === "hi" ? "अगला कदम" : "Next Step"}
                          <ArrowRight className="h-4 w-4" />
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setActiveTab("map")}
                          className="tap-press flex h-12 flex-[1.6] items-center justify-center gap-1 rounded-xl bg-[#0F766E] text-sm font-bold text-white"
                        >
                          {lang === "hi" ? "अस्पताल देखें" : "See Hospital"}
                          <Navigation className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </motion.div>
                </div>
              )}

              {/* TAB 2: Trauma-Capable Hospital Map & Routing */}
              {activeTab === "map" && (
                <div className="flex flex-col gap-3">
                  {coords && !isOffline && (
                    <HospitalMap
                      userLat={coords.lat}
                      userLng={coords.lng}
                      hospitals={result.hospitals}
                      selectedId={activeHospital?.id ?? null}
                      onSelect={(h) => setSelectedHospitalId(h.id)}
                    />
                  )}

                  {isOffline && (
                    <div className="rounded-xl border border-[#FCD34D] bg-[#FEF3C7] px-3.5 py-2.5 text-xs font-semibold text-[#92400E]">
                      {lang === "hi"
                        ? "ऑफ़लाइन: लाइव मैप बंद है। सैटेलाइट GPS से सीधी दूरी दिखाई जा रही है।"
                        : "Offline: live map tiles paused. Showing straight-line distance via satellite GPS."}
                    </div>
                  )}

                  <div className="flex flex-col gap-2.5">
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
                          className={`cursor-pointer rounded-2xl border p-3.5 transition ${
                            active
                              ? "border-[#0F766E] bg-[#E6F4F1]/45"
                              : "border-[#E3DFD7] bg-white"
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <span
                                className={`inline-block rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                                  h.traumaLevel === "LEVEL_1"
                                    ? "bg-[#0F766E] text-white"
                                    : "bg-[#EFECE6] text-[#3F3D38]"
                                }`}
                              >
                                {h.traumaLevel.replace("_", " ")}
                              </span>
                              <h3 className="mt-1 text-sm font-bold leading-snug text-[#141413]">
                                {h.name}
                              </h3>
                              <p className="mt-0.5 text-[11px] text-[#5C5953]">
                                {h.confidenceNote}
                              </p>
                            </div>
                            <div className="shrink-0 text-right">
                              <p className="text-base font-extrabold text-[#141413]">
                                {h.etaMinutes
                                  ? `${h.etaMinutes}m`
                                  : `${h.distanceKm} km`}
                              </p>
                              <p className="text-[10px] font-medium text-[#5C5953]">
                                {h.etaMinutes
                                  ? `${h.distanceKm} km`
                                  : "approx."}
                              </p>
                            </div>
                          </div>

                          <div className="mt-3 flex gap-2">
                            <a
                              href={gmapsUrl}
                              target="_blank"
                              rel="noreferrer"
                              onClick={(e) => e.stopPropagation()}
                              className="tap-press flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#0F766E] py-2.5 text-xs font-bold text-white"
                            >
                              <Navigation className="h-3.5 w-3.5" />
                              {lang === "hi" ? "रास्ता खोलें" : "Navigate"}
                              <ExternalLink className="h-3 w-3 opacity-80" />
                            </a>
                            {h.phone && (
                              <a
                                href={`tel:${h.phone}`}
                                onClick={(e) => e.stopPropagation()}
                                className="tap-press flex items-center justify-center gap-1 rounded-xl border border-[#E3DFD7] bg-white px-3.5 py-2.5 text-xs font-bold text-[#141413]"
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

              {/* TAB 3: PM-RAHAT + Rah-Veer Desk Card */}
              {activeTab === "rights" && (
                <div className="flex flex-col gap-3">
                  {/* PM-RAHAT Cashless Desk Card */}
                  <div className="rounded-2xl border-2 border-[#0F766E] bg-white p-4">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[#0F766E]">
                        <ShieldCheck className="h-4 w-4" />
                        PM-RAHAT
                      </span>
                      <span className="rounded-md bg-[#E6F4F1] px-2 py-0.5 text-[10px] font-bold text-[#0F766E]">
                        {lang === "hi" ? "अस्पताल डेस्क पर दिखाएं" : "Show at ER Desk"}
                      </span>
                    </div>
                    <h3 className="mt-2 text-lg font-extrabold text-[#141413]">
                      {lang === "hi"
                        ? pmRahatDoc.headlineHi
                        : pmRahatDoc.headlineEn}
                    </h3>
                    <ul className="mt-2.5 space-y-1.5 text-xs leading-relaxed text-[#2D2B27]">
                      {(lang === "hi"
                        ? pmRahatDoc.bulletsHi
                        : pmRahatDoc.bulletsEn
                      ).map((b, i) => (
                        <li key={i} className="flex gap-2">
                          <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-[#0F766E]" />
                          <span>{b}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {/* Rah-Veer Good Samaritan Card */}
                  <div className="rounded-2xl border border-[#E3DFD7] bg-white p-4">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[#141413]">
                        <HeartHandshake className="h-4 w-4 text-[#B54708]" />
                        Rah-Veer
                      </span>
                      {result.receiptCode && (
                        <span className="font-mono text-[11px] font-bold text-[#5C5953]">
                          #{result.receiptCode}
                        </span>
                      )}
                    </div>
                    <h3 className="mt-2 text-base font-extrabold text-[#141413]">
                      {lang === "hi"
                        ? rahVeerDoc.headlineHi
                        : rahVeerDoc.headlineEn}
                    </h3>
                    <ul className="mt-2.5 space-y-1.5 text-xs leading-relaxed text-[#2D2B27]">
                      {(lang === "hi"
                        ? rahVeerDoc.bulletsHi
                        : rahVeerDoc.bulletsEn
                      ).map((b, i) => (
                        <li key={i} className="flex gap-2">
                          <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-[#B54708]" />
                          <span>{b}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {/* Structured ER Handover Brief */}
                  <div className="rounded-2xl border border-[#E3DFD7] bg-[#F6F4EF] p-3.5">
                    <div className="mb-2 flex items-center justify-between">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-[#5C5953]">
                        {lang === "hi" ? "अस्पताल/ER संक्षिप्त संदेश" : "ER Pre-Arrival Brief"}
                      </p>
                      <button
                        type="button"
                        onClick={handleCopyBrief}
                        className="tap-press inline-flex items-center gap-1 rounded-lg border border-[#E3DFD7] bg-white px-2.5 py-1 text-[11px] font-bold text-[#141413]"
                      >
                        {copiedBrief ? (
                          <>
                            <Check className="h-3 w-3 text-[#0F766E]" />
                            Copied
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" />
                            Copy
                          </>
                        )}
                      </button>
                    </div>
                    <p className="font-mono text-[11px] leading-relaxed text-[#2D2B27]">
                      {result.erBrief}
                    </p>
                  </div>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* Always-Visible Sticky Emergency Dial Bar */}
      <footer className="fixed bottom-0 left-1/2 z-30 w-full max-w-[460px] -translate-x-1/2 border-t border-[#E3DFD7] bg-[#FAF9F6]/95 px-3 py-2.5 backdrop-blur-md sm:bottom-4 sm:rounded-b-[28px]">
        <div className="grid grid-cols-4 gap-1.5">
          {(
            [
              {
                num: "1033",
                label: lang === "hi" ? "हाईवे" : "NH Hwy",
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
              className={`tap-press flex flex-col items-center justify-center rounded-xl py-2 text-center ${
                call.highlight
                  ? "bg-[#D92D20] text-white"
                  : "border border-[#E3DFD7] bg-white text-[#141413]"
              }`}
            >
              <span className="flex items-center gap-1 text-sm font-extrabold leading-none">
                <Phone className="h-3 w-3" />
                {call.num}
              </span>
              <span
                className={`mt-1 text-[10px] font-semibold ${
                  call.highlight ? "text-white/90" : "text-[#5C5953]"
                }`}
              >
                {call.label}
              </span>
            </a>
          ))}

          <a
            href={smsHref}
            className="tap-press flex flex-col items-center justify-center rounded-xl border border-[#141413] bg-[#141413] py-2 text-center text-white"
          >
            <span className="flex items-center gap-1 text-xs font-extrabold leading-none">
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
