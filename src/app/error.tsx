"use client";

import { useI18n } from "@/components/i18n";
import { ArrowClockwiseIcon } from "@/components/icons";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  const { t } = useI18n();
  return (
    <main className="grid min-h-dvh place-items-center content-center gap-5 p-6 text-center">
      <div><h1 className="display text-2xl">{t.shell.crash}</h1><p className="mt-1 max-w-[44ch] text-ink-2">{t.shell.crashText}</p></div>
      <button type="button" className="btn btn-primary" onClick={reset}><ArrowClockwiseIcon size={18} weight="bold" />{t.shell.tryAgain}</button>
    </main>
  );
}
