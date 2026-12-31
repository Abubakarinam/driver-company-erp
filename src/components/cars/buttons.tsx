"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { useI18n } from "../i18n";
import { CameraIcon, HandArrowDownIcon, KeyIcon } from "../icons";
import { QuickButton, useQuick } from "../quick/provider";

const CheckCarSheet = dynamic(() => import("../quick/handover-sheet").then((m) => m.CheckCarSheet));
const TakeCarSheet = dynamic(() => import("../quick/handover-sheet").then((m) => m.TakeCarSheet));

/** What can be done with a car now: give it, or take it back and photograph it. */
export function CarButtons({ vehicleId, driverId, plate, driver, assignmentId, className = "" }: {
  vehicleId?: string; driverId?: string; plate?: string; driver?: string; assignmentId?: string | null; className?: string;
}) {
  const { t } = useI18n();
  const { can } = useQuick();
  const [open, setOpen] = useState<{ kind: "check" | "take"; on: boolean; n: number } | null>(null);
  if (!can("cars.edit")) return null;
  if (!assignmentId || !vehicleId) return <div className={className}><QuickButton q={{ kind: "giveCar", vehicleId, driverId }} className="btn btn-primary"><KeyIcon size={20} weight="fill" />{driverId ? t.drivers.giveCar : t.cars.give}</QuickButton></div>;
  const show = (kind: "check" | "take") => setOpen((x) => ({ kind, on: true, n: (x?.n ?? 0) + 1 }));
  const p = { open: Boolean(open?.on), onClose: () => setOpen((x) => (x ? { ...x, on: false } : x)), assignmentId, vehicleId, plate: plate ?? "" };
  return (
    <div className={`flex flex-wrap gap-2.5 ${className}`}>
      <button type="button" className="btn btn-primary" onClick={() => show("take")}><HandArrowDownIcon size={20} weight="fill" />{t.cars.take}</button>
      <button type="button" className="btn btn-plain" onClick={() => show("check")}><CameraIcon size={20} weight="duotone" />{t.cars.check}</button>
      {open ? <div key={open.n} className="contents">{open.kind === "check" ? <CheckCarSheet {...p} /> : <TakeCarSheet {...p} driver={driver ?? ""} canCharge={can("money.edit")} />}</div> : null}
    </div>
  );
}
