import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Providers } from "@/components/providers";
import "./globals.css";

const site = process.env.APP_URL ?? (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000");
const description = "Saring CV dan jalankan wawancara teknis tertulis dengan bantuan AI. Keputusan akhir tetap di tangan HR.";

export const metadata: Metadata = {
  metadataBase: new URL(site),
  title: { default: "HirePulse AI: penyaringan kandidat teknis", template: "%s | HirePulse AI" },
  description,
  openGraph: { type: "website", locale: "id_ID", siteName: "HirePulse AI", description },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="id"><body><Providers>{children}</Providers></body></html>;
}
