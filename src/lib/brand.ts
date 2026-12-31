/** Colour themes a company can choose in Settings. White text on every one of them passes 4.5:1. */
export const BRANDS = {
  cobalt: "#2440F0",
  petrol: "#0B5D75",
  forest: "#0B6B45",
  ruby: "#B0123B",
  clay: "#B8420B",
  graphite: "#23272F",
} as const;

export type Brand = keyof typeof BRANDS;
export const brandHex = (b: string | null | undefined): string => BRANDS[(b ?? "") as Brand] ?? BRANDS.cobalt;
