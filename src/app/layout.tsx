import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { cookies } from "next/headers";
import "./globals.css";
import { I18nProvider } from "@/components/i18n";
import { ToastProvider } from "@/components/toast";
import { getI18n } from "@/lib/i18n";

/** No automatic Arial stand-in: it also holds Arabic letters and would be used before Plex.
 *  Inter for everything that is read, IBM Plex Sans Arabic beside it, and Archivo only for the letters on number plates. */
const inter = localFont({ src: "../fonts/inter.woff2", weight: "100 900", variable: "--font-inter", display: "swap", adjustFontFallback: false });
const plex = localFont({
  src: [
    { path: "../fonts/plex-arabic-400.woff2", weight: "400" },
    { path: "../fonts/plex-arabic-500.woff2", weight: "500" },
    { path: "../fonts/plex-arabic-600.woff2", weight: "600" },
  ],
  variable: "--font-plex", display: "swap", preload: false, adjustFontFallback: false,
});
const archivo = localFont({ src: "../fonts/archivo.woff2", weight: "100 900", variable: "--font-archivo", display: "swap", preload: false, adjustFontFallback: false, declarations: [{ prop: "font-stretch", value: "62% 125%" }] });

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: { default: t.shell.product, template: `%s · ${t.shell.product}` }, robots: { index: false, follow: false } };
}

export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover" };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const { locale, dir } = await getI18n();
  const theme = (await cookies()).get("theme")?.value;
  return (
    <html lang={locale} dir={dir} data-theme={theme === "light" || theme === "dark" ? theme : undefined} className={`${inter.variable} ${plex.variable} ${archivo.variable}`}>
      <body className="min-h-dvh antialiased">
        <I18nProvider locale={locale}>
          <ToastProvider>{children}</ToastProvider>
        </I18nProvider>
      </body>
    </html>
  );
}
