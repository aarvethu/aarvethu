import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { Bricolage_Grotesque, Instrument_Sans, JetBrains_Mono } from "next/font/google";
import { ContentAuditOverlay } from "@/components/dev/content-audit-overlay";
import "@/styles.css";

const display = Bricolage_Grotesque({ subsets: ["latin"], variable: "--font-display" });
const sans = Instrument_Sans({ subsets: ["latin"], variable: "--font-sans" });
const mono = JetBrains_Mono({ subsets: ["latin"], variable: "--font-mono" });

export const metadata: Metadata = {
  title: "Aarvethu — find, compare and apply to colleges in Tamil Nadu",
  description:
    "Aarvethu helps students compare colleges, get free guidance from verified student guides and apply to partner colleges.",
  authors: [{ name: "Aarvethu" }],
  openGraph: {
    title: "Aarvethu",
    description: "Compare colleges, get free guidance and apply to partner colleges in Tamil Nadu.",
    type: "website",
  },
  twitter: { card: "summary_large_image" },
  icons: { icon: { url: "/favicon.svg", type: "image/svg+xml" } },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${sans.variable} ${mono.variable}`}>
      <body suppressHydrationWarning>
        {children}
        <ContentAuditOverlay />
      </body>
    </html>
  );
}
