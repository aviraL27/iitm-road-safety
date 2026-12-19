import type { Metadata, Viewport } from "next";
import { Inter, Noto_Sans_Devanagari } from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const devanagari = Noto_Sans_Devanagari({
  subsets: ["devanagari"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-devanagari",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Rah-Saathi — Road Crash Rescue & PM-RAHAT Helper",
  description:
    "Voice-first emergency road crash assistant for Indian roads. Instant first aid, trauma-capable hospital routing, PM-RAHAT cashless care (₹1.5L) & Rah-Veer helper shield (₹25k).",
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
  themeColor: "#FAF9F6",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`${inter.variable} ${devanagari.variable}`}>
      <body className="min-h-dvh bg-[#F3F1EC] text-[#141413] antialiased selection:bg-[#DC2626] selection:text-white">
        {children}
      </body>
    </html>
  );
}
