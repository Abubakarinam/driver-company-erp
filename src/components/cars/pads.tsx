"use client";

import { useEffect, useRef, useState } from "react";
import { fill } from "@/lib/format";
import { useI18n } from "../i18n";
import { EraserIcon, GasPumpIcon } from "../icons";
import { setFiles } from "../photos";

/** The fuel gauge of a car. The needle follows the slider. */
export function FuelGauge({ value, onChange, still }: { value: number | null; onChange?: (v: number) => void; still?: boolean }) {
  const { t } = useI18n();
  const w = t.hand;
  const at = (v: number, r: number) => { const a = Math.PI * (1 - v / 8); return [80 + r * Math.cos(a), 78 - r * Math.sin(a)] as const; };
  const v = value ?? 4;
  const [nx, ny] = at(v, 47);
  return (
    <div className="grid justify-items-center">
      <svg viewBox="0 0 160 92" className={still ? "w-[128px]" : "w-[190px]"} role="img" aria-label={value === null ? w.fuel : fill(w.fuelOf, { n: value })}>
        <path d="M14 78 A66 66 0 0 1 146 78" fill="none" stroke="var(--line-strong)" strokeWidth="9" strokeLinecap="round" />
        <path d="M14 78 A66 66 0 0 1 24.6 42.2" fill="none" stroke="var(--bad-mark)" strokeWidth="9" strokeLinecap="round" />
        {Array.from({ length: 9 }, (_, i) => { const [a, b] = at(i, 56); const [c, d] = at(i, i % 4 ? 51 : 46); return <path key={i} d={`M${a} ${b} L${c} ${d}`} stroke="var(--ink-2)" strokeWidth={i % 4 ? 1.6 : 2.6} strokeLinecap="round" />; })}
        <text x="22" y="91" fontSize="11" fontWeight="700" fill="var(--bad)">E</text><text x="131" y="91" fontSize="11" fontWeight="700" fill="var(--ink-2)">F</text>
        {value === null ? null : <path d={`M80 78 L${nx} ${ny}`} stroke="var(--ink)" strokeWidth="4" strokeLinecap="round" />}
        <circle cx="80" cy="78" r="7" fill="var(--ink)" />
      </svg>
      {onChange ? (
        <label className="mt-1 grid w-full max-w-[230px] gap-1 text-center" dir="ltr">
          <input type="range" min={0} max={8} step={1} value={v} onChange={(e) => onChange(Number(e.target.value))} onPointerDown={() => value === null && onChange(v)} aria-label={w.fuel} className="w-full accent-[var(--brand)]" />
          <span className="flex items-center justify-center gap-1.5 text-[14px] font-[600]"><GasPumpIcon size={17} weight="duotone" />{value === null ? w.fuel : value === 0 ? w.empty : value === 8 ? w.full : fill(w.fuelOf, { n: value })}</span>
        </label>
      ) : null}
    </div>
  );
}

/** A place to sign with a finger. The drawing is saved as a small picture. */
export function SignPad({ name, label }: { name: string; label: string }) {
  const { t } = useI18n();
  const canvas = useRef<HTMLCanvasElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [signed, setSigned] = useState(false);
  const drawing = useRef(false);
  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    // The canvas gets its real size when it becomes visible, because the step may be hidden at first.
    const fit = () => { if (c.clientWidth && c.width !== c.clientWidth * 2) { c.width = c.clientWidth * 2; c.height = c.clientHeight * 2; setSigned(false); setFiles(input.current, []); } };
    const o = new ResizeObserver(fit);
    o.observe(c);
    fit();
    return () => o.disconnect();
  }, []);
  const point = (e: React.PointerEvent) => { const r = canvas.current!.getBoundingClientRect(); return [(e.clientX - r.left) * 2, (e.clientY - r.top) * 2] as const; };
  const save = () => {
    if (!drawing.current) return;
    drawing.current = false;
    canvas.current?.toBlob((b) => { if (b) setFiles(input.current, [new File([b], `${name}.png`, { type: "image/png" })]); }, "image/png");
  };
  return (
    <div className="field">
      <span className="flex items-center justify-between">{label}{signed ? <button type="button" className="link inline-flex items-center gap-1 text-[13.5px]" onClick={() => { const c = canvas.current!; c.getContext("2d")!.clearRect(0, 0, c.width, c.height); setSigned(false); setFiles(input.current, []); }}><EraserIcon size={15} />{t.hand.signClear}</button> : null}</span>
      <div className="relative h-[136px] overflow-hidden rounded-[18px] bg-white shadow-[inset_0_0_0_1px_var(--line-strong)]">
        {signed ? null : <span className="pointer-events-none absolute inset-0 grid place-items-center text-[14px] text-[#6b717c]">{t.hand.signHint}</span>}
        <span aria-hidden className="pointer-events-none absolute inset-x-6 bottom-8 border-b border-[#c9ccd3]" />
        <canvas
          ref={canvas} aria-label={label} className="absolute inset-0 size-full touch-none"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            const g = canvas.current!.getContext("2d")!;
            g.lineWidth = 5; g.lineCap = "round"; g.lineJoin = "round"; g.strokeStyle = "#1a2a8f";
            g.beginPath(); g.moveTo(...point(e));
            drawing.current = true;
            setSigned(true);
          }}
          onPointerMove={(e) => { if (!drawing.current) return; const g = canvas.current!.getContext("2d")!; g.lineTo(...point(e)); g.stroke(); }}
          onPointerUp={save} onPointerCancel={save}
        />
      </div>
      <input ref={input} type="file" name={name} hidden tabIndex={-1} />
    </div>
  );
}
