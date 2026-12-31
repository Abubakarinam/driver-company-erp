import "server-only";
import { cookies } from "next/headers";
import { cache } from "react";
import { DICTS } from "@/i18n";
import type { Locale } from "./format";

export const getLocale = cache(async (): Promise<Locale> => ((await cookies()).get("lang")?.value === "ar" ? "ar" : "en"));

export async function getI18n() {
  const locale = await getLocale();
  return { locale, t: DICTS[locale], dir: locale === "ar" ? "rtl" : "ltr" } as const;
}
