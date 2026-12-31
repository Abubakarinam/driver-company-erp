import type { Dict } from "@/i18n";
import { plural, type Locale } from "./format";
import type { PaperRow } from "./papers";

export const paperName = (paper: PaperRow["paper"], t: Dict): string =>
  paper === "registration" ? t.docs.registration : paper === "insurance" ? t.docs.insurance : paper === "inspection" ? t.carMore.inspection : paper === "permit" ? t.carMore.permit : paper === "tga" ? t.docs.tga : t.labels.doc[paper];

export const timeLeft = (days: number, t: Dict, locale: Locale): string =>
  days < 0 ? plural(t.docs.expiredSince, -days, locale) : days === 0 ? t.docs.expiresToday : plural(t.common.daysLeft, days, locale);
