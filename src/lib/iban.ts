/** Checks a Saudi IBAN with its check digits. Returns it without spaces, or null when it is wrong. */
export function cleanIban(text: string): string | null {
  const iban = text.replace(/\s+/g, "").toUpperCase();
  if (!/^SA\d{2}[0-9A-Z]{20}$/.test(iban)) return null;
  const digits = (iban.slice(4) + iban.slice(0, 4)).replace(/[A-Z]/g, (c) => String(c.charCodeAt(0) - 55));
  let rest = 0;
  for (const d of digits) rest = (rest * 10 + Number(d)) % 97;
  return rest === 1 ? iban : null;
}

/** "SA0380000000608010167519" → "SA03 8000 0000 6080 1016 7519" */
export const groupIban = (iban: string) => iban.replace(/(.{4})(?=.)/g, "$1 ");
