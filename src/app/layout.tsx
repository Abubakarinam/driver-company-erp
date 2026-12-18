import type { Metadata } from "next";
import "./globals.css";
import { getI18n } from "@/lib/i18n";

export const metadata: Metadata = { title: "Driver Company ERP" };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const { locale, dir } = await getI18n();
  return (
    <html lang={locale} dir={dir}>
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
