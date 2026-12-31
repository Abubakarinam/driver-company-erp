"use client";

import { CheckCircleIcon } from "@phosphor-icons/react/dist/ssr/CheckCircle";
import { WarningCircleIcon } from "@phosphor-icons/react/dist/ssr/WarningCircle";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";

interface Toast {
  id: number;
  text: string;
  bad?: boolean;
}

const Ctx = createContext<(text: string, bad?: boolean) => void>(() => {});
export const useToast = () => useContext(Ctx);

/** Short messages after something was saved. Shown in the top layer, so they stay visible over sheets. */
export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [list, setList] = useState<Toast[]>([]);
  const next = useRef(1);
  const box = useRef<HTMLDivElement>(null);

  const show = useCallback((text: string, bad = false) => {
    const id = next.current++;
    setList((l) => [...l.slice(-2), { id, text, bad }]);
    setTimeout(() => setList((l) => l.filter((x) => x.id !== id)), bad ? 7000 : 4500);
  }, []);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    if (list.length) {
      if (el.matches(":popover-open")) el.hidePopover();
      el.showPopover();
    } else if (el.matches(":popover-open")) el.hidePopover();
  }, [list]);

  return (
    <Ctx.Provider value={show}>
      {children}
      <div
        ref={box}
        popover="manual"
        role="status"
        aria-live="polite"
        className="fixed inset-x-0 top-auto bottom-6 m-0 mx-auto w-fit max-w-[92vw] flex-col items-center gap-2 bg-transparent p-0 open:flex max-md:bottom-24"
      >
        {list.map((x) => (
          <div key={x.id} className="rise flex items-center gap-3 rounded-2xl bg-ink px-5 py-3.5 font-medium text-surface shadow-float">
            {x.bad ? <WarningCircleIcon size={22} weight="fill" className="shrink-0 text-[#ff8d88]" /> : <CheckCircleIcon size={22} weight="fill" className="shrink-0 text-[#46c98a]" />}
            <span>{x.text}</span>
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}
