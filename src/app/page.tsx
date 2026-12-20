"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { ArrowRight, Check, Mic, MicOff } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { IconBadge } from "@/components/IconBadge";
import { useRescue } from "@/components/RescueContext";
import { DEMO_SCENARIOS, QUICK_INJURY_BUTTONS } from "@/lib/offlineData";
import { UI_COPY } from "@/lib/i18n";
import type { DemoScenario } from "@/lib/types";

function pickRecorderMimeType(): string {
  if (typeof MediaRecorder === "undefined") return "";
  for (const t of [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/mp4",
    "audio/ogg;codecs=opus",
  ]) {
    if (MediaRecorder.isTypeSupported(t)) return t;
  }
  return "";
}

export default function HomePage() {
  const router = useRouter();
  const {
    lang,
    uiLang,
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
  const [transcribing, setTranscribing] = useState(false);
  const [recSeconds, setRecSeconds] = useState(0);
  const [voiceError, setVoiceError] = useState<string | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const copy = UI_COPY[uiLang];

  // Live recording timer + auto-stop after 25s so clips stay small & fast
  useEffect(() => {
    if (!listening) {
      setRecSeconds(0);
      return;
    }
    const id = setInterval(() => {
      setRecSeconds((s) => {
        if (s + 1 >= 25) {
          recorderRef.current?.stop();
        }
        return s + 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [listening]);

  // Clean up mic stream on unmount
  useEffect(() => {
    return () => {
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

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

  const stopRecording = () => {
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
    }
    setListening(false);
  };

  const toggleVoice = async () => {
    setVoiceError(null);

    if (listening) {
      stopRecording();
      return;
    }

    if (isOffline) {
      goToAid();
      return;
    }

    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      setVoiceError(
        lang === "hi"
          ? "इस ब्राउज़र में माइक उपलब्ध नहीं है — नीचे से स्थिति चुनें।"
          : "Microphone recording is unavailable in this browser — tap icons below."
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const mimeType = pickRecorderMimeType();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      chunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunksRef.current.push(e.data);
      };

      recorder.onerror = () => {
        setListening(false);
        stream.getTracks().forEach((t) => t.stop());
        setVoiceError(
          lang === "hi"
            ? "माइक रिकॉर्डिंग में त्रुटि — दोबारा कोशिश करें या नीचे से चुनें।"
            : "Recording error — please try again or tap icons below."
        );
      };

      recorder.onstop = async () => {
        setListening(false);
        stream.getTracks().forEach((t) => t.stop());
        streamRef.current = null;

        const baseMime = (recorder.mimeType || mimeType || "audio/webm")
          .split(";")[0]
          .trim();
        const ext = baseMime.includes("mp4")
          ? "m4a"
          : baseMime.includes("ogg")
            ? "ogg"
            : "webm";
        const blob = new Blob(chunksRef.current, { type: baseMime });

        if (blob.size < 1200) {
          setVoiceError(
            lang === "hi"
              ? "आवाज़ बहुत छोटी थी — दबाकर 2–3 सेकंड बोलें और फिर रोकें।"
              : "Recording too short — tap, speak for 2–3 seconds, then tap to stop."
          );
          return;
        }

        setTranscribing(true);
        try {
          const form = new FormData();
          form.append("audio", blob, `crash.${ext}`);
          form.append("lang", uiLang);

          const res = await fetch("/api/transcribe", {
            method: "POST",
            body: form,
          });
          const payload = await res.json().catch(() => ({}));

          if (!res.ok || !payload?.text) {
            setVoiceError(
              payload?.error ||
                (lang === "hi"
                  ? "आवाज़ समझ नहीं आई — दोबारा बोलें या नीचे विकल्प चुनें।"
                  : "Could not transcribe audio — try again or tap icons below.")
            );
            return;
          }

          const spokenText = String(payload.text).trim();
          setTranscript(spokenText);
          await goToAid({ overrideTranscript: spokenText });
        } catch {
          setVoiceError(
            lang === "hi"
              ? "इंटरनेट धीमा है — नीचे चित्र विकल्प दबाएं।"
              : "Network issue while transcribing — tap icons below."
          );
        } finally {
          setTranscribing(false);
        }
      };

      recorderRef.current = recorder;
      setTranscript("");
      setListening(true);
      recorder.start();
    } catch (err) {
      setListening(false);
      const name = err instanceof Error ? err.name : "";
      if (name === "NotAllowedError" || name === "PermissionDeniedError") {
        setVoiceError(
          lang === "hi"
            ? "माइक की अनुमति बंद है — ब्राउज़र सेटिंग में Microphone Allow करें।"
            : "Microphone permission blocked — allow Microphone in your browser address bar."
        );
      } else if (name === "NotFoundError") {
        setVoiceError(
          lang === "hi"
            ? "कोई माइक नहीं मिला — नीचे चित्र विकल्प चुनें।"
            : "No microphone detected — tap the icons below."
        );
      } else {
        setVoiceError(
          lang === "hi"
            ? "माइक शुरू नहीं हो सका — दोबारा दबाएं या नीचे विकल्प चुनें।"
            : "Could not start microphone — try again or tap icons below."
        );
      }
    }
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
              {copy.heading}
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
            {copy.subheading}
          </p>
        </div>

        {/* Primary Voice Control */}
        <div className="py-5">
          <button
            type="button"
            onClick={toggleVoice}
            disabled={loading || transcribing}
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
                {transcribing
                  ? lang === "hi"
                    ? "आवाज़ समझ रहे हैं…"
                    : "Transcribing speech…"
                  : loading
                    ? lang === "hi"
                      ? "योजना बन रही है…"
                      : "Preparing steps…"
                    : listening
                      ? `${copy.listening} (${recSeconds}s)`
                      : isOffline
                        ? copy.offlineStart
                        : copy.tapSpeak}
              </span>
              <span className="mt-1 block text-[12px] font-medium text-white/85">
                {listening
                  ? lang === "hi"
                    ? "बोलकर पूरा करें फिर दबाएं"
                    : "Speak clearly, then tap to stop"
                  : isOffline
                    ? copy.offlineSub
                    : copy.speakSub}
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

          {voiceError && (
            <p className="mt-3 bg-[#F9EED9] px-3 py-2.5 text-[12px] font-semibold leading-snug text-[#8A3D00]">
              {voiceError}
            </p>
          )}

          {transcript && (
            <p className="mt-3 border-l-2 border-[#111110] pl-3 text-[13px] leading-relaxed text-[#111110]">
              {transcript}
            </p>
          )}
        </div>

        {/* Ruled Injury Selector */}
        <section className="border-t border-[#D8D4C8] pt-3">
          <p className="mb-1 text-[11px] font-bold uppercase tracking-[0.08em] text-[#6A6760]">
            {copy.orCondition}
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
                : copy.showPlan}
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
              {copy.cashlessSub}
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
              {copy.rewardSub}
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
