"use client";

import { useMemo, useState } from "react";
import { Check, Copy, Printer, Share2, Volume2, VolumeX } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useRescue } from "@/components/RescueContext";
import { POLICY_DOCS } from "@/lib/offlineData";

export default function RightsPage() {
  const {
    lang,
    coords,
    activeHospital,
    ensureDefaultResult,
    speaking,
    speakText,
    stopSpeaking,
  } = useRescue();
  const [copiedBrief, setCopiedBrief] = useState(false);

  const refusalScript =
    lang === "hi"
      ? "यह सड़क हादसे का मरीज है। पीएम-राहत योजना के तहत बिना पहले पैसे लिए 24 से 48 घंटे तुरंत स्थिरीकरण इलाज अनिवार्य है, और ₹1.5 लाख तक कैशलेस कवर है। मैं राह-वीर (गुड सेमेरिटन) हूँ और मुझे क़ानूनी सुरक्षा प्राप्त है।"
      : "This is a road crash victim. Under the PM-RAHAT scheme, mandatory emergency stabilization for 24 to 48 hours must be provided without upfront deposit, with up to ₹1.5 lakh cashless care. I am a protected Good Samaritan under the Rah-Veer scheme.";

  const data = ensureDefaultResult();
  const pmRahatDoc = POLICY_DOCS[0];
  const rahVeerDoc = POLICY_DOCS[1];

  const whatsappHref = useMemo(() => {
    const gpsLink =
      coords && typeof coords.lat === "number"
        ? `https://maps.google.com/?q=${coords.lat.toFixed(5)},${coords.lng.toFixed(5)}`
        : "";
    const msg = [
      "*RAH-SAATHI — ROAD CRASH ALERT*",
      data.erBrief,
      gpsLink ? `Location pin: ${gpsLink}` : "",
      activeHospital ? `Target ER: ${activeHospital.name}` : "",
      `Receipt Ref: #${data.receiptCode ?? "PENDING"}`,
      "Rights: PM-RAHAT provides up to Rs 1,50,000 cashless care (7 days) with mandatory 24-48h stabilization without deposit. Helper protected under Rah-Veer (Good Samaritan).",
    ]
      .filter(Boolean)
      .join("\n");
    return `https://wa.me/?text=${encodeURIComponent(msg)}`;
  }, [data, coords, activeHospital]);

  const handleCopyBrief = async () => {
    try {
      await navigator.clipboard.writeText(data.erBrief);
      setCopiedBrief(true);
      setTimeout(() => setCopiedBrief(false), 1800);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  return (
    <AppShell>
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

          <h1 className="num-tab mt-3 text-[28px] font-bold leading-none tracking-[-0.03em] text-[#111110]">
            ₹1,50,000
          </h1>
          <p className="mt-1 text-[13px] font-semibold text-[#0B6B62]">
            {lang === "hi"
              ? "कैशलेस इलाज · 7 दिन · 24–48 घंटे ज़रूरी स्थिरीकरण"
              : "Cashless care · 7 days · 24–48 hr mandatory stabilization"}
          </p>

          <ul className="mt-3 space-y-1.5 border-t border-[#D8D4C8] pt-3 text-[13px] leading-snug text-[#2A2926]">
            {(lang === "hi" ? pmRahatDoc.bulletsHi : pmRahatDoc.bulletsEn).map(
              (b, i) => (
                <li key={i}>— {b}</li>
              )
            )}
          </ul>

          {/* 1-Tap Share & Print Actions */}
          <div className="no-print mt-4 grid grid-cols-2 gap-2 border-t border-[#D8D4C8] pt-3">
            <a
              href={whatsappHref}
              target="_blank"
              rel="noreferrer"
              className="tap-press flex h-11 items-center justify-center gap-1.5 bg-[#0B6B62] text-[13px] font-bold text-white"
            >
              <Share2 className="h-4 w-4" />
              {lang === "hi" ? "WhatsApp भेजें" : "Share WhatsApp"}
            </a>
            <button
              type="button"
              onClick={() => window.print()}
              className="tap-press flex h-11 items-center justify-center gap-1.5 border border-[#111110] bg-white text-[13px] font-bold text-[#111110]"
            >
              <Printer className="h-4 w-4" />
              {lang === "hi" ? "प्रिंट / PDF" : "Print pass"}
            </button>
          </div>
        </div>

        <div className="mt-4 border-y border-[#D8D4C8] py-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#111110]">
              Rah-Veer (Good Samaritan)
            </span>
            {data.receiptCode && (
              <span className="num-tab font-mono text-[11px] font-semibold text-[#4A4843]">
                #{data.receiptCode}
              </span>
            )}
          </div>
          <p className="num-tab mt-1.5 text-[20px] font-bold tracking-[-0.02em] text-[#111110]">
            {lang === "hi" ? rahVeerDoc.headlineHi : rahVeerDoc.headlineEn}
          </p>
          <ul className="mt-2.5 space-y-1.5 text-[13px] leading-snug text-[#2A2926]">
            {(lang === "hi" ? rahVeerDoc.bulletsHi : rahVeerDoc.bulletsEn).map(
              (b, i) => (
                <li key={i}>— {b}</li>
              )
            )}
          </ul>
        </div>

        <div className="mt-4 bg-[#F9EED9] p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#8A3D00]">
              {lang === "hi"
                ? "अस्पताल पैसे माँगे तो यह बोलें"
                : "If hospital demands deposit"}
            </span>
            <button
              type="button"
              onClick={() => {
                if (speaking) {
                  stopSpeaking();
                } else {
                  speakText(refusalScript, lang);
                }
              }}
              className="no-print tap-press inline-flex h-9 items-center gap-1 border border-[#8A3D00]/40 bg-white px-2.5 text-[11px] font-bold text-[#8A3D00]"
            >
              {speaking ? (
                <>
                  <VolumeX className="h-3.5 w-3.5" />
                  {lang === "hi" ? "रोकें" : "Stop"}
                </>
              ) : (
                <>
                  <Volume2 className="h-3.5 w-3.5" />
                  {lang === "hi" ? "सुनें" : "Speak"}
                </>
              )}
            </button>
          </div>
          <p className="mt-2 text-[13px] font-medium leading-relaxed text-[#5C2900]">
            “{refusalScript}”
          </p>
        </div>

        <div className="mt-4 pb-4">
          <div className="mb-1.5 flex items-center justify-between">
            <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#6A6760]">
              {lang === "hi" ? "अस्पताल प्री-अराइवल संदेश" : "ER handover brief"}
            </p>
            <button
              type="button"
              onClick={handleCopyBrief}
              className="no-print tap-press inline-flex h-9 items-center gap-1 text-[12px] font-bold text-[#111110]"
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
            {data.erBrief}
          </p>
        </div>
      </div>
    </AppShell>
  );
}
