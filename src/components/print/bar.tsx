"use client";

import { useI18n } from "../i18n";
import { PrinterIcon } from "../icons";

export function PrintBar() {
  const { t } = useI18n();
  return (
    <div className="no-print sticky top-0 z-10 mb-6 flex justify-center gap-3 bg-ink/90 px-4 py-3">
      <button type="button" className="btn btn-white" onClick={() => window.print()}><PrinterIcon size={19} weight="duotone" />{t.print.print}</button>
    </div>
  );
}
