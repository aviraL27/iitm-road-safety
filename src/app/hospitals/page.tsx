"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { ArrowUpRight, Phone } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useRescue } from "@/components/RescueContext";
import { buildGoogleMapsDirUrl, formatEta } from "@/lib/geo";

const HospitalMap = dynamic(() => import("@/components/HospitalMap"), {
  ssr: false,
  loading: () => (
    <div className="flex h-[220px] w-full items-center justify-center border border-[#D8D4C8] bg-[#ECEAE2] text-xs font-medium text-[#4A4843]">
      Loading map…
    </div>
  ),
});

export default function HospitalsPage() {
  const {
    lang,
    isOffline,
    coords,
    ensureDefaultResult,
    selectedHospitalId,
    setSelectedHospitalId,
  } = useRescue();

  const data = ensureDefaultResult();
  const [slaStartedAt, setSlaStartedAt] = useState<number | null>(null);
  const [slaLeft, setSlaLeft] = useState<number | null>(null);

  useEffect(() => {
    if (!slaStartedAt) {
      setSlaLeft(null);
      return;
    }
    const tick = () => {
      const elapsed = Math.floor((Date.now() - slaStartedAt) / 1000);
      setSlaLeft(Math.max(0, 600 - elapsed));
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [slaStartedAt]);

  const formatSla = (secs: number) =>
    `${String(Math.floor(secs / 60)).padStart(2, "0")}:${String(
      secs % 60
    ).padStart(2, "0")}`;

  const activeHospital =
    data.hospitals.find((h) => h.id === selectedHospitalId) ??
    data.hospitals[0] ??
    null;

  const mapLat = coords?.lat ?? activeHospital?.lat ?? 20.2321;
  const mapLng = coords?.lng ?? activeHospital?.lng ?? 85.7745;

  return (
    <AppShell>
      <div className="pt-4">
        <div className="mb-3 flex items-baseline justify-between">
          <h1 className="text-[22px] font-bold tracking-[-0.025em] text-[#111110]">
            {lang === "hi" ? "नज़दीकी ट्रॉमा अस्पताल" : "Nearby trauma care"}
          </h1>
          <span className="font-mono text-[11px] font-medium text-[#6A6760]">
            {data.hospitals.length} listed
          </span>
        </div>

        {/* NHAI 10-Min / 10-Km Ambulance SLA Tracker */}
        <div className="mb-3 border border-[#D8D4C8] bg-white px-3.5 py-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.08em] text-[#6A6760]">
                NHAI 1033 Mandate
              </p>
              <p className="mt-0.5 text-[12px] font-semibold text-[#111110]">
                {slaLeft === null
                  ? lang === "hi"
                    ? "10 मिनट / 10 किमी एम्बुलेंस नियम (₹10,000 जुर्माना)"
                    : "10-min / 10-km ambulance SLA (₹10k delay penalty)"
                  : slaLeft === 0
                    ? lang === "hi"
                      ? "10 मिनट पार — अब 112 या दोबारा 1033 पर कॉल करें"
                      : "SLA breached — escalate to 112 / re-dial 1033"
                    : lang === "hi"
                      ? "एम्बुलेंस समय-सीमा जारी है"
                      : "Tracking 1033 arrival window"}
              </p>
            </div>
            {slaLeft === null ? (
              <button
                type="button"
                onClick={() => setSlaStartedAt(Date.now())}
                className="tap-press shrink-0 border border-[#111110] bg-[#111110] px-3 py-2 text-[11px] font-bold text-white"
              >
                {lang === "hi" ? "1033 कॉल किया" : "Called 1033"}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setSlaStartedAt(null)}
                className={`num-tab shrink-0 px-2.5 py-1.5 font-mono text-[14px] font-bold ${
                  slaLeft === 0
                    ? "bg-[#C8281E] text-white"
                    : "bg-[#F9EED9] text-[#8A3D00]"
                }`}
                title="Tap to reset timer"
              >
                {formatSla(slaLeft)}
              </button>
            )}
          </div>
        </div>

        {!isOffline ? (
          <div className="mb-3">
            <HospitalMap
              userLat={mapLat}
              userLng={mapLng}
              hospitals={data.hospitals}
              selectedId={activeHospital?.id ?? null}
              onSelect={(h) => setSelectedHospitalId(h.id)}
            />
          </div>
        ) : (
          <p className="mb-3 bg-[#F9EED9] px-3 py-2.5 text-[12px] font-semibold text-[#8A3D00]">
            {lang === "hi"
              ? "ऑफ़लाइन: लाइव मैप बंद है। सैटेलाइट GPS से सीधी दूरी दिखाई जा रही है।"
              : "Offline: live map paused. Showing straight-line distance from GPS."}
          </p>
        )}

        <div className="divide-y divide-[#D8D4C8] border-y border-[#D8D4C8]">
          {data.hospitals.map((h) => {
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
                    <h2 className="mt-0.5 text-[15px] font-bold leading-snug text-[#111110]">
                      {h.name}
                    </h2>
                    <p className="mt-0.5 text-[12px] text-[#4A4843]">
                      {h.confidenceNote}
                    </p>
                  </div>
                  <div className="num-tab shrink-0 text-right">
                    <p className="text-[18px] font-bold leading-none text-[#111110]">
                      {h.etaMinutes
                        ? formatEta(h.etaMinutes)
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
    </AppShell>
  );
}
