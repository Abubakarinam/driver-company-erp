"use client";

import { useEffect, useState } from "react";
import { useI18n } from "../i18n";
import { DesktopIcon, MoonIcon, SunIcon } from "../icons";

type Theme = "light" | "dark" | "auto";

/** Light, dark, or the same as the device. Kept in a cookie so the first paint is already right. */
export function useTheme(): [Theme, (t: Theme) => void] {
  const [theme, setTheme] = useState<Theme>("auto");
  useEffect(() => setTheme((document.documentElement.dataset.theme as Theme | undefined) ?? "auto"), []);
  return [theme, (next) => {
    document.cookie = `theme=${next}; path=/; max-age=31536000; samesite=lax`;
    if (next === "auto") delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = next;
    setTheme(next);
  }];
}

export function ThemeChoice({ className = "" }: { className?: string }) {
  const { t } = useI18n();
  const [theme, set] = useTheme();
  const items = [["light", SunIcon], ["dark", MoonIcon], ["auto", DesktopIcon]] as const;
  return (
    <div role="group" aria-label={t.shell.theme} className={`grid grid-cols-3 gap-1 rounded-[14px] bg-raised p-1 ${className}`}>
      {items.map(([k, I]) => (
        <button key={k} type="button" title={t.shell.themes[k]} aria-label={t.shell.themes[k]} aria-pressed={theme === k} onClick={() => set(k)} className="grid min-h-9 place-items-center rounded-[10px] text-ink-2 aria-pressed:bg-surface aria-pressed:text-ink aria-pressed:shadow-card">
          <I size={19} weight={theme === k ? "fill" : "regular"} />
        </button>
      ))}
    </div>
  );
}
