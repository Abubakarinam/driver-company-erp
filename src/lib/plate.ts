/** Saudi number plates: the Arabic half can be worked out from the Latin letters and digits. */
const LETTERS: Record<string, string> = {
  A: "ا", B: "ب", J: "ح", D: "د", R: "ر", S: "س", X: "ص", T: "ط", E: "ع", G: "ق", K: "ك", L: "ل", Z: "م", N: "ن", H: "هـ", U: "و", V: "ى",
};

const LATIN: Record<string, string> = { ...Object.fromEntries(Object.entries(LETTERS).map(([k, v]) => [v[0], k])), أ: "A", إ: "A", آ: "A", ي: "V", ئ: "V" };

/**
 * One form for every way a plate is typed: "2612bta", "BTA 2612" and "ا ط ب ٢٦١٢" all stand for one car.
 * On the plate each Arabic letter stands right above its Latin letter, so read from the right the order is the other way round.
 */
export const normalisePlate = (p: string) => latinPlate(p).toUpperCase().replace(/[^A-Z0-9]+/g, " ").replace(/(\d)([A-Z])/g, "$1 $2").replace(/([A-Z])(\d)/g, "$1 $2").replace(/\s+/g, " ").trim()
  .replace(/\b([A-Z]) (?=[A-Z]\b)/g, "$1");

function latinPlate(p: string): string {
  const text = p.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/هـ/g, "ه");
  const arabic = [...text].filter((c) => LATIN[c]);
  if (!arabic.length) return text;
  return `${text.replace(/\D/g, "")} ${arabic.reverse().map((c) => LATIN[c]).join("")}`;
}

export interface PlateParts {
  digits: string;
  letters: string;
  arabicDigits: string;
  /** In reading order, from the right. */
  arabicLetters: string;
}

/** "2612 BTA" → digits and letters in both scripts. Returns null for plates of another form. */
export function plateParts(plate: string): PlateParts | null {
  const m = normalisePlate(plate).match(/^(\d{1,4}) ([A-Z]{1,4})$|^([A-Z]{1,4}) (\d{1,4})$/);
  if (!m) return null;
  const digits = m[1] ?? m[4];
  const letters = m[2] ?? m[3];
  return {
    digits,
    letters: [...letters].join(" "),
    arabicDigits: digits.replace(/\d/g, (d) => "٠١٢٣٤٥٦٧٨٩"[Number(d)]),
    arabicLetters: [...letters].reverse().map((l) => LETTERS[l] ?? l).join(" "),
  };
}
