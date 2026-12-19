"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowLeft, ChevronDown, MessageSquare, Phone } from "lucide-react";
import { useRescue } from "./RescueContext";
import { UI_COPY, UI_LANG_FULL, UI_LANG_ORDER, type UiLang } from "@/lib/i18n";

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const {
    lang,
    uiLang,
    setUiLang,
    isOffline,
    setDemoOffline,
    result,
    smsHref,
    stopSpeaking,
    goldenSecondsLeft,
  } = useRescue();
  const copy = UI_COPY[uiLang];

  const isHome = pathname === "/";

  const formattedGolden =
    goldenSecondsLeft !== null
      ? `${String(Math.floor(goldenSecondsLeft / 60)).padStart(2, "0")}:${String(
          goldenSecondsLeft % 60
        ).padStart(2, "0")}`
      : null;
  const goldenUrgency =
    goldenSecondsLeft !== null && goldenSecondsLeft <= 600
      ? "critical"
      : goldenSecondsLeft !== null && goldenSecondsLeft <= 1200
        ? "warn"
        : "normal";

  const navItems = [
    { href: "/aid", labelHi: "उपचार", labelEn: "First Aid" },
    { href: "/hospitals", labelHi: "अस्पताल", labelEn: "Hospitals" },
    { href: "/rights", labelHi: "₹1.5L कार्ड", labelEn: "Desk Card" },
  ];

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[440px] flex-col bg-[#F6F5F0] text-[#111110] sm:border-x sm:border-[#D8D4C8]">
      {/* Architectural Top Bar */}
      <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-[#111110] bg-[#F6F5F0] px-4">
        <div className="flex items-center gap-3">
          {!isHome ? (
            <Link
              href="/"
              onClick={stopSpeaking}
              className="tap-press -ml-1.5 flex h-11 w-11 items-center justify-center text-[#111110]"
              aria-label="Back to home"
            >
              <ArrowLeft className="h-5 w-5" strokeWidth={2.2} />
            </Link>
          ) : (
            <img
              src="/icon.svg"
              alt="Rah-Saathi logo"
              width={26}
              height={26}
              className="h-[26px] w-[26px] shrink-0"
            />
          )}
          <Link
            href="/"
            onClick={stopSpeaking}
            className="text-[15px] font-bold tracking-[-0.02em] text-[#111110]"
          >
            Rah-Saathi
          </Link>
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
              {isOffline ? copy.offline : copy.online}
            </span>
          </button>

          <div className="relative flex h-11 items-center border-l border-[#D8D4C8] pl-3">
            <select
              value={uiLang}
              onChange={(e) => setUiLang(e.target.value as UiLang)}
              aria-label="Select language"
              className="tap-press h-9 cursor-pointer appearance-none bg-transparent pr-5 text-[12px] font-bold text-[#111110] outline-none"
            >
              {UI_LANG_ORDER.map((code) => (
                <option key={code} value={code} className="bg-white text-[#111110]">
                  {UI_LANG_FULL[code]}
                </option>
              ))}
            </select>
            <ChevronDown
              className="pointer-events-none absolute right-0 h-3.5 w-3.5 text-[#4A4843]"
              strokeWidth={2.4}
            />
          </div>
        </div>
      </header>

      {/* Secondary Route Navigation (shown on /aid, /hospitals, /rights) */}
      {!isHome && (
        <>
          {formattedGolden && (
            <div
              className={`flex items-center justify-between border-b border-[#D8D4C8] px-4 py-1.5 text-[11px] font-semibold ${
                goldenUrgency === "critical"
                  ? "bg-[#C8281E] text-white"
                  : goldenUrgency === "warn"
                    ? "bg-[#F9EED9] text-[#8A3D00]"
                    : "bg-[#111110] text-white"
              }`}
              role="timer"
              aria-live="off"
            >
              <span className="uppercase tracking-[0.08em]">
                {lang === "hi"
                  ? "गोल्डन आवर (60 मिनट)"
                  : "Golden Hour window"}
              </span>
              <span className="num-tab font-mono text-[13px] font-bold tracking-wider">
                {formattedGolden}
              </span>
            </div>
          )}

          <nav
            className="grid grid-cols-3 border-b border-[#D8D4C8] bg-[#F6F5F0]"
            aria-label="Rescue sections"
          >
            {navItems.map((item) => {
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={stopSpeaking}
                  className={`tap-press -mb-px flex h-12 items-center justify-center border-b-2 text-[13px] font-bold ${
                    active
                      ? "border-[#111110] text-[#111110]"
                      : "border-transparent text-[#6A6760] hover:text-[#111110]"
                  }`}
                >
                  {lang === "hi" ? item.labelHi : item.labelEn}
                </Link>
              );
            })}
          </nav>
        </>
      )}

      {/* Main Content */}
      <main className="flex-1 overflow-y-auto px-4 pb-28">{children}</main>

      {/* Fixed Emergency Bar */}
      <footer className="fixed bottom-0 left-1/2 z-30 w-full max-w-[440px] -translate-x-1/2 border-t border-[#111110] bg-[#F6F5F0] sm:border-x sm:border-[#D8D4C8]">
        <div className="grid grid-cols-4 divide-x divide-[#D8D4C8]">
          {(
            [
              {
                num: "1033",
                label: copy.nhLabel,
                highlight: result?.recommendedCall === "1033",
              },
              {
                num: "108",
                label: copy.ambLabel,
                highlight: !result || result.recommendedCall === "108",
              },
              {
                num: "112",
                label: copy.erssLabel,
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
              {copy.smsLabel}
            </span>
          </a>
        </div>
      </footer>
    </div>
  );
}
