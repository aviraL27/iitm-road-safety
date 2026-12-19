"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { ArrowLeft, ArrowRight, Volume2, VolumeX } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useRescue } from "@/components/RescueContext";

export default function FirstAidPage() {
  const router = useRouter();
  const {
    lang,
    ensureDefaultResult,
    stepIdx,
    setStepIdx,
    speaking,
    speakText,
    stopSpeaking,
  } = useRescue();

  const data = ensureDefaultResult();
  const safeIdx = Math.min(stepIdx, Math.max(0, data.firstAidSteps.length - 1));
  const currentStep = data.firstAidSteps[safeIdx];

  useEffect(() => () => stopSpeaking(), [stopSpeaking]);

  const goStep = (next: number) => {
    const clamped = Math.max(0, Math.min(data.firstAidSteps.length - 1, next));
    setStepIdx(clamped);
    const s = data.firstAidSteps[clamped];
    speakText(
      lang === "hi" ? `${s.titleHi}. ${s.stepHi}` : `${s.titleEn}. ${s.stepEn}`,
      lang
    );
  };

  return (
    <AppShell>
      <div className="flex items-center justify-between border-b border-[#D8D4C8] py-3 text-[12px]">
        <span className="font-semibold text-[#4A4843]">
          {data.mode === "ONLINE_AI"
            ? "Live AI triage"
            : data.mode === "OFFLINE_FALLBACK"
              ? lang === "hi"
                ? "ऑफ़लाइन सत्यापित नियम"
                : "Offline verified rules"
              : lang === "hi"
                ? "त्वरित नियम मोड"
                : "Rule-based fallback"}
        </span>
        <span className="num-tab font-mono text-[11px] font-semibold text-[#C8281E]">
          {data.isNationalHwy
            ? `${data.highwayRef ?? "NH"} · CALL 1033`
            : `${data.severity} · CALL ${data.recommendedCall}`}
        </span>
      </div>

      <div className="pt-5">
        <p className="mb-5 text-[13px] leading-relaxed text-[#4A4843]">
          {lang === "hi" ? data.triageSummaryHi : data.triageSummaryEn}
        </p>

        {currentStep && (
          <motion.div
            key={currentStep.code}
            initial={{ opacity: 0, x: 8 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.14 }}
          >
            <div className="mb-4 flex items-center justify-between border-b border-[#D8D4C8] pb-3">
              <span className="num-tab font-mono text-[12px] font-semibold text-[#C8281E]">
                {String(safeIdx + 1).padStart(2, "0")} /{" "}
                {String(data.firstAidSteps.length).padStart(2, "0")}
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

            <h1 className="text-[26px] font-bold leading-[1.15] tracking-[-0.025em] text-[#111110]">
              {lang === "hi" ? currentStep.titleHi : currentStep.titleEn}
            </h1>
            <p className="mt-3 max-w-[60ch] text-[16px] leading-[1.55] text-[#2A2926]">
              {lang === "hi" ? currentStep.stepHi : currentStep.stepEn}
            </p>

            {(currentStep.warningEn || currentStep.warningHi) && (
              <p className="mt-4 bg-[#F9EED9] px-3.5 py-3 text-[13px] font-semibold leading-snug text-[#8A3D00]">
                {lang === "hi" ? currentStep.warningHi : currentStep.warningEn}
              </p>
            )}

            <div className="mt-6 flex gap-2">
              <button
                type="button"
                disabled={safeIdx === 0}
                onClick={() => goStep(safeIdx - 1)}
                className="tap-press flex h-12 flex-1 items-center justify-center gap-1.5 border border-[#111110] text-[14px] font-bold text-[#111110] disabled:opacity-35"
              >
                <ArrowLeft className="h-4 w-4" />
                {lang === "hi" ? "पिछला" : "Prev"}
              </button>
              {safeIdx < data.firstAidSteps.length - 1 ? (
                <button
                  type="button"
                  onClick={() => goStep(safeIdx + 1)}
                  className="tap-press flex h-12 flex-[1.7] items-center justify-center gap-1.5 bg-[#111110] text-[14px] font-bold text-white"
                >
                  {lang === "hi" ? "अगला कदम" : "Next step"}
                  <ArrowRight className="h-4 w-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => router.push("/hospitals")}
                  className="tap-press flex h-12 flex-[1.7] items-center justify-center gap-1.5 bg-[#0B6B62] text-[14px] font-bold text-white"
                >
                  {lang === "hi" ? "अस्पताल देखें" : "Open hospitals"}
                  <ArrowRight className="h-4 w-4" />
                </button>
              )}
            </div>
          </motion.div>
        )}
      </div>
    </AppShell>
  );
}
