import { Providers } from "@/components/providers";
import { Toaster } from "@/components/ui/toaster";
import type { Metadata, Viewport } from "next";
import { Inter, Space_Grotesk } from "next/font/google";
import "./globals.css";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

const inter = Inter({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-body",
  fallback: ["system-ui", "-apple-system", "BlinkMacSystemFont", "Segoe UI", "sans-serif"],
});

const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-heading",
});

const siteUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "Interview Copilot - AI & Human Interview Platform",
    template: "%s | Interview Copilot",
  },
  description:
    "Interview Copilot is the unified interview platform with two modes: fully automated AI interviews and human-led interviews with a live AI copilot. Structured, evidence-based, and scalable.",
  keywords: [
    "interview copilot",
    "AI interview platform",
    "human interview AI copilot",
    "AI interviews",
    "interview platform",
    "structured interviews",
    "voice interviews",
    "video interviews",
    "automated interviews",
    "candidate assessment",
    "interview analytics",
    "hiring platform",
  ],
  alternates: {
    canonical: siteUrl,
  },
  openGraph: {
    type: "website",
    locale: "en_US",
    siteName: "Interview Copilot",
    title: "Interview Copilot - AI & Human Interview Platform",
    description:
      "Interview Copilot is the unified interview platform with two modes: fully automated AI interviews and human-led interviews with a live AI copilot. Structured, evidence-based, and scalable.",
    url: siteUrl,
    images: [
      {
        url: `${siteUrl}/images/marketing/hero-screenshots.webp`,
        width: 1920,
        height: 960,
        alt: "Interview Copilot Platform",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Interview Copilot - AI & Human Interview Platform",
    description:
      "Interview Copilot is the unified interview platform with two modes: fully automated AI interviews and human-led interviews with a live AI copilot. Structured, evidence-based, and scalable.",
    images: [`${siteUrl}/images/marketing/hero-screenshots.webp`],
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning className={`${inter.variable} ${spaceGrotesk.variable}`}>
      <body className={inter.className}>
        <Providers>
          {children}
          <Toaster />
        </Providers>
      </body>
    </html>
  );
}
