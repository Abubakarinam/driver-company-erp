const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
/** "November 2026 salary.xlsx" → "2026-11". Only a suggestion; the person sees it and can change it. */
export function monthIn(name: string): string | null {
  const y = name.match(/20\d\d/)?.[0];
  const word = name.toLowerCase().match(/(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*/)?.[1];
  if (y && word) return `${y}-${String(MONTHS.indexOf(word) + 1).padStart(2, "0")}`;
  const n = name.match(/(20\d\d)[-_. ](0?[1-9]|1[0-2])(?!\d)/);
  return n ? `${n[1]}-${n[2].padStart(2, "0")}` : null;
}
