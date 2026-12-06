import type { Metadata, Viewport } from "next";
import { Syne, Inter, Instrument_Serif, Space_Mono } from "next/font/google";
import "./globals.css";
import { env } from "@/lib/env";
import { SiteHeader } from "@/components/brand/site-header";
import { SiteFooter } from "@/components/brand/site-footer";
import { resolveLogoSrc } from "@/lib/logo-path";

const syne = Syne({
  subsets: ["latin"],
  variable: "--font-syne",
  weight: ["600", "700", "800"],
  display: "swap",
});

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  weight: ["400", "500", "600"],
  display: "swap",
});

const instrument = Instrument_Serif({
  subsets: ["latin"],
  variable: "--font-instrument",
  weight: "400",
  style: ["normal", "italic"],
  display: "swap",
});

const spaceMono = Space_Mono({
  subsets: ["latin"],
  variable: "--font-space-mono",
  weight: ["400", "700"],
  display: "swap",
});

const siteUrl = env.siteUrl.replace(/\/$/, "");

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "FOCUSK STUDIO — Identidade visual, motion e design",
    template: "%s · FOCUSK STUDIO",
  },
  description:
    "Estúdio criativo independente. Identidade visual, embalagens, motion e social media construídos com direção autoral.",
  applicationName: env.siteName,
  authors: [{ name: "FOCUSK STUDIO" }],
  keywords: [
    "estúdio criativo",
    "identidade visual",
    "branding",
    "motion design",
    "embalagens",
    "social media",
    "FOCUSK STUDIO",
  ],
  openGraph: {
    type: "website",
    locale: "pt_BR",
    url: siteUrl,
    siteName: env.siteName,
    title: "FOCUSK STUDIO — Identidade visual, motion e design",
    description:
      "Estúdio criativo independente. Identidade visual, embalagens, motion e social media com direção autoral.",
  },
  twitter: {
    card: "summary_large_image",
    title: "FOCUSK STUDIO",
    description: "Estúdio criativo independente.",
  },
  robots: { index: true, follow: true },
  alternates: { canonical: siteUrl },
};

export const viewport: Viewport = {
  themeColor: "#F94B20",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const logoSrc = resolveLogoSrc();

  return (
    <html
      lang="pt-BR"
      className={`${syne.variable} ${inter.variable} ${instrument.variable} ${spaceMono.variable}`}
    >
      <body className="min-h-dvh antialiased">
        <a
          href="#conteudo"
          className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-[100] focus:rounded-full focus:bg-graphite focus:px-5 focus:py-3 focus:text-sm focus:text-white"
        >
          Pular para o conteúdo
        </a>
        <SiteHeader logoSrc={logoSrc} />
        <main id="conteudo" className="pt-[var(--header-h)]">
          {children}
        </main>
        <SiteFooter logoSrc={logoSrc} />
      </body>
    </html>
  );
}
