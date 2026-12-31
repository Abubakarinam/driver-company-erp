"use client";

import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { Right } from "@/lib/rights";
import type { DocKey } from "./doc-sheets";
import type { MoneyKind } from "./money-sheet";

const MoneySheet = dynamic(() => import("./money-sheet").then((m) => m.MoneySheet));
const GiveCashSheet = dynamic(() => import("./cash-sheets").then((m) => m.GiveCashSheet));
const AskCashSheet = dynamic(() => import("./cash-sheets").then((m) => m.AskCashSheet));
const GiveCarSheet = dynamic(() => import("./handover-sheet").then((m) => m.GiveCarSheet));
const CarSheet = dynamic(() => import("./car-sheets").then((m) => m.CarSheet));
const DriverSheet = dynamic(() => import("./driver-sheet").then((m) => m.DriverSheet));
const CostSheet = dynamic(() => import("./cost-sheet").then((m) => m.CostSheet));
const DocumentSheet = dynamic(() => import("./doc-sheets").then((m) => m.DocumentSheet));

/** Something to do, with what is already known about it. */
export type Quick =
  | { kind: MoneyKind; driverId?: string; vehicleId?: string; amount?: string }
  | { kind: "giveCash"; toUserId?: string }
  | { kind: "askCash" }
  | { kind: "giveCar"; vehicleId?: string; driverId?: string }
  | { kind: "cost"; driverId?: string; type?: string; moveId?: string; transferNo?: number }
  | { kind: "newDriver" }
  | { kind: "newCar" }
  | { kind: "addDocument"; driverId?: string; type?: DocKey };

const Ctx = createContext<{ open: (q: Quick) => void; can: (r: Right) => boolean }>({ open: () => {}, can: () => false });
export const useQuick = () => useContext(Ctx);

/** Who may do what from the quick buttons. The server checks the same rights again. */
export const allowed = (kind: Quick["kind"], can: (r: Right) => boolean): boolean => {
  switch (kind) {
    case "borrow": case "salary": case "repaid": return can("cash.hold") || can("money.edit");
    case "office": case "carCost": case "askCash": return can("cash.hold");
    case "cost": return can("money.edit");
    case "giveCash": return can("cash.give");
    case "giveCar": case "newCar": return can("cars.edit");
    case "newDriver": return can("drivers.edit");
    case "addDocument": return can("documents.edit");
  }
};

/** Holds the forms, so every page, the menu and the search can open the same ones. */
export function QuickProvider({ rights, children }: { rights: Right[]; children: React.ReactNode }) {
  const router = useRouter();
  const [now, setNow] = useState<{ q: Quick; open: boolean; n: number } | null>(null);
  const can = useCallback((r: Right) => rights.includes(r), [rights]);
  const open = useCallback((q: Quick) => setNow((x) => ({ q, open: true, n: (x?.n ?? 0) + 1 })), []);
  const close = useCallback(() => setNow((x) => (x ? { ...x, open: false } : x)), []);
  const value = useMemo(() => ({ open, can }), [open, can]);

  // The forms are fetched in the background after the page has settled, so the first press opens at once.
  useEffect(() => {
    const id = setTimeout(() => void Promise.all([import("./money-sheet"), import("./cash-sheets"), import("./car-sheets"), import("./handover-sheet"), import("./cost-sheet"), import("./doc-sheets")]), 1500);
    return () => clearTimeout(id);
  }, []);

  const q = now?.q;
  const p = { open: Boolean(now?.open), onClose: close };
  return (
    <Ctx.Provider value={value}>
      {children}
      {q ? (
        <div key={now.n} className="contents">
          {q.kind === "giveCash" ? <GiveCashSheet {...p} toUserId={q.toUserId} />
          : q.kind === "askCash" ? <AskCashSheet {...p} />
          : q.kind === "giveCar" ? <GiveCarSheet {...p} vehicleId={q.vehicleId} driverId={q.driverId} />
          : q.kind === "cost" ? <CostSheet {...p} driverId={q.driverId} type={q.type} moveId={q.moveId} transferNo={q.transferNo} canHold={can("cash.hold")} />
          : q.kind === "newDriver" ? <DriverSheet {...p} onDone={(id) => router.push(`/drivers/${id}`)} />
          : q.kind === "newCar" ? <CarSheet {...p} onDone={(id) => router.push(`/cars?car=${id}`)} />
          : q.kind === "addDocument" ? <DocumentSheet {...p} driverId={q.driverId} type={q.type} />
          : <MoneySheet {...p} kind={q.kind} driverId={q.driverId} vehicleId={q.vehicleId} amount={q.amount} canBank={can("money.edit")} canHold={can("cash.hold")} />}
        </div>
      ) : null}
    </Ctx.Provider>
  );
}

/** A button on any page that opens one of the forms. Shows nothing when the account may not use it. */
export function QuickButton({ q, className = "btn btn-primary", children, label }: { q: Quick; className?: string; children: React.ReactNode; label?: string }) {
  const { open, can } = useQuick();
  if (!allowed(q.kind, can)) return null;
  return <button type="button" className={className} aria-label={label} onClick={() => open(q)}>{children}</button>;
}
