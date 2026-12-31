/**
 * What a company pays so that a driver can work. Safe in the browser.
 *
 * `price` is the usual official or market price in riyals, checked on 31 December 2026; a company sets its own in Settings.
 * `law` marks fees that Article 40 of the Saudi Labour Law puts on the employer. The system then starts with
 * "the company pays all" and says so when somebody puts a part on the driver. It never decides for them.
 */
export type CostGroup = "transfer" | "iqama" | "licence" | "health" | "travel" | "living" | "other";
export interface CostKind { key: string; group: CostGroup; en: string; ar: string; price: number | null; per?: "year" | "month"; law?: boolean; covers?: boolean }

export const COST_KINDS: CostKind[] = [
  { key: "TRANSFER_IN", group: "transfer", en: "Transfer to our company", ar: "نقل الكفالة إلى شركتنا", price: 2000, law: true },
  { key: "TRANSFER_OUT", group: "transfer", en: "Transfer to another company", ar: "نقل الكفالة إلى شركة أخرى", price: 4000, law: true },
  { key: "IQAMA", group: "iqama", en: "Iqama renewal", ar: "تجديد الإقامة", price: 650, per: "year", law: true, covers: true },
  { key: "WORK_PERMIT", group: "iqama", en: "Work permit", ar: "رخصة العمل", price: 100, per: "year", law: true, covers: true },
  { key: "LEVY", group: "iqama", en: "Work permit levy", ar: "المقابل المالي", price: 800, per: "month", law: true, covers: true },
  { key: "IQAMA_FINE", group: "iqama", en: "Fine for a late iqama", ar: "غرامة تأخير الإقامة", price: null, law: true },
  { key: "PROFESSION", group: "iqama", en: "Change of profession", ar: "تغيير المهنة", price: null, law: true },
  { key: "VISA", group: "iqama", en: "Work visa", ar: "تأشيرة العمل", price: null, law: true },
  { key: "LICENSE", group: "licence", en: "Driving licence fee", ar: "رسوم رخصة القيادة", price: 40, per: "year", covers: true },
  { key: "DRIVING_SCHOOL", group: "licence", en: "Driving school", ar: "مدرسة القيادة", price: 2500 },
  { key: "LICENSE_TRANSLATE", group: "licence", en: "Licence translation", ar: "ترجمة الرخصة", price: null },
  { key: "TGA_CARD", group: "licence", en: "Driver card (TGA)", ar: "بطاقة السائق (هيئة النقل)", price: null, covers: true },
  { key: "MEDICAL", group: "health", en: "Medical check", ar: "الفحص الطبي", price: 150 },
  { key: "INSURANCE", group: "health", en: "Health insurance", ar: "التأمين الصحي", price: null, law: true, covers: true },
  { key: "EXIT_REENTRY", group: "travel", en: "Exit and return visa", ar: "تأشيرة خروج وعودة", price: null, law: true },
  { key: "FINAL_EXIT", group: "travel", en: "Final exit", ar: "الخروج النهائي", price: null, law: true },
  { key: "TICKET", group: "travel", en: "Flight ticket", ar: "تذكرة سفر", price: null },
  { key: "PASSPORT", group: "travel", en: "Passport renewal", ar: "تجديد الجواز", price: null },
  { key: "UNIFORM", group: "living", en: "Uniform and bag", ar: "الزي والحقيبة", price: null },
  { key: "PHONE", group: "living", en: "Phone or SIM card", ar: "جوال أو شريحة", price: null },
  { key: "HOUSING", group: "living", en: "Housing", ar: "السكن", price: null, per: "month", covers: true },
  { key: "TRAINING", group: "living", en: "Training", ar: "التدريب", price: null },
  { key: "OTHER", group: "other", en: "Other cost", ar: "تكلفة أخرى", price: null },
];
export const COST_GROUPS: CostGroup[] = ["transfer", "iqama", "licence", "health", "travel", "living", "other"];

/** The transfer fee grows with every change of company: first, second, third and later. */
export const TRANSFER_PRICES = [2000, 4000, 6000] as const;
export const transferPrice = (no: number) => TRANSFER_PRICES[Math.min(Math.max(1, Math.trunc(no) || 1), 3) - 1];

export const costKind = (key: string) => COST_KINDS.find((k) => k.key === key) ?? null;

export type Plan = "ONCE" | "MONTHS" | "LATER" | "PAID";
export const PLANS: Plan[] = ["ONCE", "MONTHS", "LATER", "PAID"];

/** The parts of a plan in halalas: equal months, and the last one takes what is left over. Adds up exactly. */
export function schedule(cents: number, plan: Plan, months: number): number[] {
  if (cents <= 0 || plan === "LATER" || plan === "PAID") return [];
  const n = plan === "ONCE" ? 1 : Math.min(60, Math.max(1, Math.trunc(months) || 1));
  const each = Math.ceil(cents / n);
  const out: number[] = [];
  for (let left = cents; left > 0; left -= each) out.push(Math.min(each, left));
  return out;
}

/** How much iqama is left on a day, in days. */
export const iqamaEnough = (daysLeft: number, months: number) => daysLeft >= months * 30;
