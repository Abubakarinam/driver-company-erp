import type { Plural } from "@/lib/format";

/** The same shape with any text in it, so the Arabic side must hold exactly the same keys as the English side. */
export type Widen<T> = T extends string ? string : T extends Plural ? Plural : { [K in keyof T]: Widen<T[K]> };

/** English and Arabic side by side. A missing or misspelt Arabic key does not compile. */
export function section<const T>(en: T, ar: Widen<T>): { en: Widen<T>; ar: Widen<T> } {
  return { en: en as Widen<T>, ar };
}
