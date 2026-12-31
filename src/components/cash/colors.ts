export type BarKey = "drivers" | "salaries" | "office" | "cars" | "left";
export const BAR_KEYS: BarKey[] = ["drivers", "salaries", "office", "cars", "left"];
/** One colour for each use of the money, the same on every page. */
export const BAR_COLOR: Record<BarKey, string> = { drivers: "var(--c-drivers)", salaries: "var(--c-salaries)", office: "var(--c-office)", cars: "var(--c-cars)", left: "var(--c-left)" };
