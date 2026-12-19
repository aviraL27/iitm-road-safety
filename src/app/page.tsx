"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { ArrowRight, Check, Mic, MicOff } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { IconBadge } from "@/components/IconBadge";
import { useRescue } from "@/components/RescueContext";
import { DEMO_SCENARIOS, QUICK_INJURY_BUTTONS } from "@/lib/offlineData";
import type { DemoScenario } from "@/lib/types";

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

export default function HomePage() {
  const router = useRouter();
  const {
    lang,
    isOffline,
    coords,
    setCoords,
    gpsStatus,
    requestGps,
    selectedTags,
    toggleQuickTag,
    transcript,
    setTranscript,
    loading,
    runRescue,
    speakText,
  } = useRescue();

  const [listening, setListening] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  const goToAid = async (opts?: {
    overrideTranscript?: string;
    overrideCoords?: { lat: number; lng: number } | null;
  }) => {
    const data = await runRescue(opts);
    const first = data.firstAidSteps[0];
    if (first) {
      speakText(
        lang === "hi"
          ? `${first.titleHi}. ${first.stepHi}`
          : `${first.titleEn}. ${first.stepEn}`,
        lang
      );
    }
    router.push("/aid");
  };

  const toggleVoice = () => {
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor || isOffline) {
      goToAid();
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
        goToAid({ overrideTranscript: finalSpoken.trim() });
      }
    };

    recognitionRef.current = rec;
    setTranscript("");
    setListening(true);
    rec.start();
  };

  const runDemoScenario = (sc: DemoScenario) => {
    setCoords({ lat: sc.lat, lng: sc.lng });
    setTranscript(sc.transcript);
    goToAid({
      overrideTranscript: sc.transcript,
      overrideCoords: { lat: sc.lat, lng: sc.lng },
    });
  };

  return (
    <AppShell>
      <motion.div
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.16 }}
        className="flex flex-col"
      >
        <div className="border-b border-[#D8D4C8] pb-4 pt-5">
          <div className="flex items-baseline justify-between gap-2">
            <h1 className="text-[28px] font-bold leading-[1.08] tracking-[-0.03em] text-[#111110]">
              {lang === "hi" ? "सड़क हादसे में मदद" : "Road crash help"}
            </h1>
            <span className="num-tab shrink-0 font-mono text-[11px] font-medium text-[#6A6760]">
              {gpsStatus === "ready" && coords ? (
                `${coords.lat.toFixed(3)}, ${coords.lng.toFixed(3)}`
              ) : gpsStatus === "locating" ? (
                "GPS…"
              ) : (
                <button
                  type="button"
                  onClick={requestGps}
                  className="text-[#111110] underline underline-offset-2"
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

        {/* Primary Voice Control */}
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

        {/* Ruled Injury Selector */}
        <section className="border-t border-[#D8D4C8] pt-3">
          <p className="mb-1 text-[11px] font-bold uppercase tracking-[0.08em] text-[#6A6760]">
            {lang === "hi" ? "या स्थिति चुनें (बिना बोले)" : "Or select condition"}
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
            onClick={() => goToAid()}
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

        {/* Rights Strip */}
        <section className="mt-6 grid grid-cols-2 border-y border-[#D8D4C8]">
          <button
            type="button"
            onClick={() => router.push("/rights")}
            className="tap-press border-r border-[#D8D4C8] py-3.5 pr-3 text-left"
          >
            <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#0B6B62]">
              PM-RAHAT
            </p>
            <p className="num-tab mt-1 text-[20px] font-bold leading-none tracking-[-0.02em]">
              ₹1.5L
            </p>
            <p className="mt-1 text-[12px] text-[#4A4843]">
              {lang === "hi" ? "कैशलेस इलाज (7 दिन)" : "Cashless care (7 days)"}
            </p>
          </button>
          <button
            type="button"
            onClick={() => router.push("/rights")}
            className="tap-press py-3.5 pl-4 text-left"
          >
            <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#4A4843]">
              Rah-Veer
            </p>
            <p className="num-tab mt-1 text-[20px] font-bold leading-none tracking-[-0.02em]">
              ₹25,000
            </p>
            <p className="mt-1 text-[12px] text-[#4A4843]">
              {lang === "hi" ? "इनाम + क़ानूनी सुरक्षा" : "Reward + legal shield"}
            </p>
          </button>
        </section>

        {/* Sample Crash Inputs */}
        <section className="mt-5 pb-2">
          <div className="mb-1.5 flex items-baseline justify-between">
            <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#6A6760]">
              {lang === "hi" ? "डेमो परीक्षण" : "Sample crash inputs"}
            </p>
            <Link
              href="/log"
              className="text-[11px] font-bold text-[#0B6B62] underline underline-offset-2"
            >
              {lang === "hi" ? "लाइव लॉग ↗" : "Incident log ↗"}
            </Link>
          </div>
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
    </AppShell>
  );
}
