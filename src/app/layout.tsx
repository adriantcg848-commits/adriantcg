import type { Metadata, Viewport } from "next";
import { BRAND_FULL_NAME } from "@/lib/brand";
import "./globals.css";

export const metadata: Metadata = {
  title: `${BRAND_FULL_NAME} — Pokémon, One Piece & Yu-Gi-Oh!`,
  description: "Sistem Inventory TCG, Cek Market Median eBay, Batch Ongkir, dan Laporan Keuangan",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id">
      <body className="antialiased bg-slate-50 text-slate-900">{children}</body>
    </html>
  );
}
