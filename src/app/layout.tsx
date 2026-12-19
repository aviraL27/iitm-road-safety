import type { Metadata, Viewport } from "next";
import {
  Instrument_Sans,
  IBM_Plex_Mono,
  Noto_Sans_Devanagari,
} from "next/font/google";
import { RescueProvider } from "@/components/RescueContext";
import "./globals.css";

const instrumentSans = Instrument_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-display",
  display: "swap",
});

const ibmPlexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["500", "600"],
  variable: "--font-mono-tech",
  display: "swap",
});

const devanagari = Noto_Sans_Devanagari({
  subsets: ["devanagari"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-devanagari",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Rah-Saathi — Road Crash Rescue",
  description:
    "Voice-first road crash rescue assistant for India. Step-by-step first aid, trauma hospital routing, PM-RAHAT cashless care (₹1.5L) & Rah-Veer legal shield (₹25k).",
  manifest: "/manifest.json",
  icons: {
    icon: "/icon.svg",
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Rah-Saathi",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  themeColor: "#F6F5F0",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`${instrumentSans.variable} ${ibmPlexMono.variable} ${devanagari.variable}`}
    >
      <body className="min-h-dvh bg-[#ECEAE2] text-[#111110] antialiased selection:bg-[#C8281E] selection:text-white">
        <RescueProvider>{children}</RescueProvider>
      </body>
    </html>
  );
}
