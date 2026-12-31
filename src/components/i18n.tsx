"use client";

import { createContext, useContext, useMemo } from "react";
import { DICTS, type Dict } from "@/i18n";
import type { Locale } from "@/lib/format";

const Ctx = createContext<{ locale: Locale; t: Dict }>({ locale: "en", t: DICTS.en });

export function I18nProvider({ locale, children }: { locale: Locale; children: React.ReactNode }) {
  const value = useMemo(() => ({ locale, t: DICTS[locale] }), [locale]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useI18n = () => useContext(Ctx);
