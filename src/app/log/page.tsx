"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { RefreshCw } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useRescue } from "@/components/RescueContext";

interface LogEntry {
  id: string;
  createdAt: string;
  mode: string;
  language: string;
  highwayRef: string | null;
  isNationalHwy: boolean;
  recommendedCall: string;
  locationLabel: string | null;
  selectedHospName: string | null;
  injuryTags: string[];
  triageSummaryEn: string | null;
  receiptCode: string | null;
}

interface LogResponse {
  source: string;
  stats: {
    total: number;
    nationalHighways: number;
    onlineAi: number;
    hospitals: number;
  };
  incidents: LogEntry[];
}

export default function IncidentLogPage() {
  const { lang } = useRescue();
  const [data, setData] = useState<LogResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/incidents", { cache: "no-store" });
      if (res.ok) {
        setData(await res.json());
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  return (
    <AppShell>
      <div className="pt-4">
        <div className="flex items-baseline justify-between border-b border-[#D8D4C8] pb-3">
          <div>
            <h1 className="text-[22px] font-bold tracking-[-0.025em] text-[#111110]">
              {lang === "hi" ? "हादसा लॉग (Neon DB)" : "Incident log"}
            </h1>
            <p className="mt-0.5 text-[12px] text-[#4A4843]">
              {lang === "hi"
                ? "रोड सेफ्टी काउंसिल / NHAI के लिए लाइव रिकॉर्ड"
                : "Live Neon Postgres ledger for authorities"}
            </p>
          </div>
          <button
            type="button"
            onClick={load}
            disabled={loading}
            className="tap-press inline-flex h-9 items-center gap-1.5 border border-[#111110] bg-white px-2.5 text-[11px] font-bold text-[#111110] disabled:opacity-50"
          >
            <RefreshCw className={`h-3 w-3 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>

        {/* Crisp Civic Metrics Grid */}
        <section className="grid grid-cols-3 divide-x divide-[#D8D4C8] border-b border-[#D8D4C8]">
          <div className="py-3 pr-2">
            <p className="text-[10px] font-bold uppercase tracking-[0.06em] text-[#6A6760]">
              Logged
            </p>
            <p className="num-tab mt-1 text-[22px] font-bold leading-none">
              {data?.stats.total ?? "—"}
            </p>
          </div>
          <div className="px-3 py-3">
            <p className="text-[10px] font-bold uppercase tracking-[0.06em] text-[#6A6760]">
              NH (1033)
            </p>
            <p className="num-tab mt-1 text-[22px] font-bold leading-none text-[#C8281E]">
              {data?.stats.nationalHighways ?? "—"}
            </p>
          </div>
          <div className="py-3 pl-3">
            <p className="text-[10px] font-bold uppercase tracking-[0.06em] text-[#6A6760]">
              Trauma Seed
            </p>
            <p className="num-tab mt-1 text-[22px] font-bold leading-none text-[#0B6B62]">
              {data?.stats.hospitals ?? "—"}
            </p>
          </div>
        </section>

        {/* Ruled Incident Rows */}
        <section className="mt-2 pb-4">
          {loading && !data ? (
            <p className="py-8 text-center text-[13px] text-[#6A6760]">
              Loading from Neon Postgres…
            </p>
          ) : !data || data.incidents.length === 0 ? (
            <div className="py-8 text-center">
              <p className="text-[14px] font-medium text-[#4A4843]">
                No incidents logged yet.
              </p>
              <Link
                href="/"
                className="mt-2 inline-block text-[13px] font-bold text-[#0B6B62] underline underline-offset-2"
              >
                Run a crash intake on /
              </Link>
            </div>
          ) : (
            <div className="divide-y divide-[#D8D4C8] border-b border-[#D8D4C8]">
              {data.incidents.map((item) => (
                <article key={item.id} className="py-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="num-tab font-mono text-[11px] font-semibold text-[#C8281E]">
                      {item.isNationalHwy
                        ? `${item.highwayRef ?? "NH"} · ${item.recommendedCall}`
                        : `CALL ${item.recommendedCall}`}
                    </span>
                    <span className="num-tab font-mono text-[11px] text-[#6A6760]">
                      {item.receiptCode ? `#${item.receiptCode}` : item.mode}
                    </span>
                  </div>
                  <p className="mt-1 text-[13px] font-semibold leading-snug text-[#111110]">
                    {item.selectedHospName ||
                      item.locationLabel ||
                      "Road crash intake"}
                  </p>
                  {item.triageSummaryEn && (
                    <p className="mt-0.5 text-[12px] leading-snug text-[#4A4843]">
                      {item.triageSummaryEn}
                    </p>
                  )}
                  <div className="mt-2 flex items-center justify-between text-[11px] text-[#6A6760]">
                    <span className="font-mono">
                      {item.injuryTags.join(" · ")}
                    </span>
                    <span className="num-tab shrink-0">
                      {new Date(item.createdAt).toLocaleTimeString("en-IN", {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </AppShell>
  );
}
