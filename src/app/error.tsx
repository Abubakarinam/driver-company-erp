"use client";

import { useI18n } from "@/components/i18n";
import { ArrowClockwiseIcon, WarningIcon } from "@/components/icons";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  const { t } = useI18n();
  return (
    <main className="grid min-h-dvh place-items-center content-center gap-5 p-6 text-center">
      <span className="grid size-16 place-items-center rounded-3xl bg-warn-soft text-warn"><WarningIcon size={32} weight="duotone" /></span>
      <p className="head max-w-[40ch] text-[20px]">{t.errors.generic}</p>
      <button type="button" className="btn btn-primary btn-lg" onClick={reset}><ArrowClockwiseIcon size={20} weight="bold" />{t.shell.tryAgain}</button>
    </main>
  );
}
