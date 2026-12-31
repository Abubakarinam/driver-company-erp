/**
 * The company's own lists. Every list starts with useful entries; a company can switch one off,
 * make it a must, or add its own. Safe in the browser.
 */
export interface Entry { key: string; en: string; ar: string; on: boolean; must: boolean; own: boolean }
type BuiltIn = [key: string, en: string, ar: string, state?: "off" | "must"];

export const LISTS = ["PHOTO", "ITEM", "PART", "PLACE", "GEAR", "COST", "JOIN", "LEAVE", "OFFICE", "DRIVER_FIELD", "CAR_FIELD"] as const;
export type ListName = (typeof LISTS)[number];

export const BUILT_IN: Record<ListName, BuiltIn[]> = {
  /** Where a photo of a car is taken from. The first eight have a drawing that shows what to photograph. */
  PHOTO: [
    ["FRONT", "Front", "الأمام"], ["BACK", "Back", "الخلف"], ["LEFT", "Left side", "الجانب الأيسر"], ["RIGHT", "Right side", "الجانب الأيمن"],
    ["DASH", "Kilometres and fuel", "العداد والوقود"], ["SEATS", "Front seats", "المقاعد الأمامية"], ["REAR_SEATS", "Back seats", "المقاعد الخلفية"], ["BOOT", "Boot and spare tyre", "الصندوق والإطار الاحتياطي"],
    ["TYRES", "Tyres", "الإطارات"], ["ENGINE", "Engine", "المحرك"], ["ROOF", "Roof", "السقف"], ["GLASS", "Windscreen", "الزجاج الأمامي"], ["PAPERS", "Registration and insurance", "الاستمارة والتأمين"], ["DRIVER", "Driver with the car", "السائق مع السيارة"],
  ],
  /** What goes along with a car. */
  ITEM: [
    ["KEY", "Main key", "المفتاح الأساسي"], ["KEY2", "Spare key", "المفتاح الاحتياطي"], ["REG", "Registration card", "الاستمارة"], ["INS", "Insurance paper", "وثيقة التأمين"], ["SPARE", "Spare tyre", "الإطار الاحتياطي"],
    ["JACK", "Jack and tools", "الرافعة والعدة"], ["TRIANGLE", "Warning triangle", "مثلث التحذير"], ["EXT", "Fire extinguisher", "طفاية الحريق"], ["AID", "First aid box", "حقيبة الإسعاف"], ["MATS", "Floor mats", "الدواسات"],
    ["FUELCARD", "Fuel card", "بطاقة الوقود"], ["TRACKER", "Tracker working", "جهاز التتبع يعمل"], ["BOX", "Delivery box", "صندوق التوصيل"], ["HOLDER", "Phone holder", "حامل الجوال"], ["CHARGER", "Phone charger", "شاحن الجوال"],
  ],
  /** Parts looked at one by one. */
  PART: [
    ["TYRES", "Tyres", "الإطارات"], ["BRAKES", "Brakes", "الفرامل"], ["LIGHTS", "Lights and signals", "الأنوار والإشارات"], ["AC", "Air conditioning", "المكيف"], ["ENGINE", "Engine and oil", "المحرك والزيت"],
    ["GLASS", "Windows and mirrors", "الزجاج والمرايا"], ["SEATS", "Seats and belts", "المقاعد والأحزمة"], ["BATTERY", "Battery", "البطارية"], ["WIPERS", "Wipers", "المساحات"], ["SCREEN", "Radio and screen", "الشاشة والراديو", "off"],
  ],
  PLACE: [["OFFICE", "Office", "المكتب"], ["PARKING", "Company parking", "موقف الشركة"], ["WORKSHOP", "Workshop", "الورشة"], ["HOME", "Driver's home", "سكن السائق"]],
  /** What the company gives to a driver to work with. */
  GEAR: [
    ["UNIFORM", "Uniform", "الزي"], ["BAG", "Delivery bag", "حقيبة التوصيل"], ["HELMET", "Helmet", "الخوذة"], ["PHONE", "Phone", "الجوال"], ["SIM", "SIM card", "شريحة الاتصال"], ["FUELCARD", "Fuel card", "بطاقة الوقود"],
    ["ID", "Company card", "بطاقة الشركة"], ["POS", "Card payment device", "جهاز الدفع"], ["POWERBANK", "Power bank", "شاحن متنقل"], ["ROOMKEY", "Room key", "مفتاح السكن"], ["OTHER", "Other", "أخرى"],
  ],
  COST: [], // the built-in kinds are in costs/kinds.ts, because they carry prices
  JOIN: [
    ["IQAMA", "Iqama seen and photographed", "تم الاطلاع على الإقامة وتصويرها"], ["PASSPORT", "Passport photographed", "تم تصوير الجواز"], ["LICENSE", "Driving licence checked", "تم فحص رخصة القيادة"], ["TRANSFER", "Transfer accepted in Qiwa", "تمت الموافقة على النقل في قوى"],
    ["CONTRACT", "Contract signed", "تم توقيع العقد"], ["INSURANCE", "Health insurance", "التأمين الصحي"], ["TGA", "Driver card (TGA)", "بطاقة السائق (هيئة النقل)"], ["BANK", "Bank account", "الحساب البنكي"], ["APP", "Courier ID ready", "رقم المندوب جاهز"], ["GEAR", "Uniform and bag given", "تم تسليم الزي والحقيبة"], ["CAR", "Car given", "تم تسليم السيارة"],
  ],
  LEAVE: [
    ["NOTICE", "Notice in writing", "إشعار مكتوب"], ["CAR", "Car taken back", "تم استلام السيارة"], ["GEAR", "Uniform, bag and phone returned", "إعادة الزي والحقيبة والجوال"], ["CASH", "Delivery cash handed in", "تسليم نقد الطلبات"], ["FINES", "Traffic fines checked in Absher", "مراجعة المخالفات في أبشر"],
    ["APP", "Courier ID taken back", "استرجاع رقم المندوب"], ["TRANSFER", "Transfer or final exit done", "إتمام النقل أو الخروج النهائي"], ["ACCOUNT", "Final account signed", "توقيع المخالصة النهائية"],
  ],
  OFFICE: [["SUPPLIES", "Supplies", "مستلزمات"], ["FOOD", "Food and water", "طعام وماء"], ["BILLS", "Bills", "فواتير"], ["GOVERNMENT", "Government fees", "رسوم حكومية"], ["TRANSPORT", "Transport", "مواصلات"], ["REPAIRS", "Repairs", "إصلاحات"], ["OTHER", "Other", "أخرى"]],
  DRIVER_FIELD: [],
  CAR_FIELD: [],
};

export interface StoredEntry { list: string; key: string; label: string | null; labelAr: string | null; active: boolean; must: boolean; position: number }

export function mergeList(list: ListName, stored: StoredEntry[]): Entry[] {
  const mine = stored.filter((x) => x.list === list);
  const built = BUILT_IN[list].map(([key, en, ar, state]) => {
    const s = mine.find((x) => x.key === key);
    return { key, en, ar, on: s ? s.active : state !== "off", must: s ? s.must : state === "must", own: false };
  });
  const own = mine.filter((x) => x.label && !BUILT_IN[list].some(([k]) => k === x.key)).sort((a, b) => a.position - b.position)
    .map((x) => ({ key: x.key, en: x.label!, ar: x.labelAr || x.label!, on: x.active, must: x.must, own: true }));
  // "Other" stays at the end, also when the company adds its own entries.
  const last = built.filter((x) => x.key === "OTHER");
  return [...built.filter((x) => x.key !== "OTHER"), ...own, ...last];
}

export type Lists = Record<ListName, Entry[]>;
export const mergeAll = (stored: StoredEntry[]) => Object.fromEntries(LISTS.map((l) => [l, mergeList(l, stored)])) as Lists;
export const wordOf = (e: Pick<Entry, "en" | "ar">, locale: string) => (locale === "ar" ? e.ar : e.en);
/** The name of an entry, also when it was switched off or removed later. */
export const nameIn = (list: Entry[], key: string, locale: string, fallback?: string | null) => { const e = list.find((x) => x.key === key); return e ? wordOf(e, locale) : (fallback ?? key); };
