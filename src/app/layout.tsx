import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { cookies } from "next/headers";
import "./globals.css";
import { I18nProvider } from "@/components/i18n";
import { ToastProvider } from "@/components/toast";
import { getI18n } from "@/lib/i18n";

const archivo = localFont({
  src: "../fonts/archivo.woff2",
  weight: "100 900",
  variable: "--font-archivo",
  display: "swap",
  declarations: [{ prop: "font-stretch", value: "62% 125%" }],
});
const alexandria = localFont({ src: "../fonts/alexandria-arabic.woff2", weight: "100 900", variable: "--font-alexandria", display: "swap" });

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: { default: t.shell.product, template: `%s · ${t.shell.product}` }, robots: { index: false, follow: false } };
}

export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover" };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const { locale, dir } = await getI18n();
  const theme = (await cookies()).get("theme")?.value;
  return (
    <html lang={locale} dir={dir} data-theme={theme === "light" || theme === "dark" ? theme : undefined} className={`${archivo.variable} ${alexandria.variable}`}>
      <body className="min-h-dvh antialiased">
        <I18nProvider locale={locale}>
          <ToastProvider>{children}</ToastProvider>
        </I18nProvider>
      </body>
    </html>
  );
}
