"use client";

import type { Dict } from "@/i18n";
import type { Options } from "@/lib/options";
import { CarPicture } from "../car-picture";
import type { PickItem } from "../picker";
import { Plate } from "../plate";
import { Money } from "../riyal";

type Driver = Options["drivers"][number];
type Car = Options["cars"][number];

export const driverItem = (d: Driver, locale: string, t: Dict, blocked?: string): PickItem => ({
  id: d.id,
  title: locale === "ar" && d.nameAr ? d.nameAr : d.name,
  sub: [d.number, d.car ?? t.drivers.noCar].join(" · "),
  photoId: d.photoId,
  search: [d.number, d.number.replace(/\D/g, ""), d.name, d.nameAr, d.iqama, d.phone, d.car, d.car?.replace(" ", ""), d.company].filter(Boolean).join(" "),
  blocked,
  end: d.net !== null && d.net < 0 ? (
    <span className="grid shrink-0 justify-items-end text-sm leading-tight text-ink-2">
      {t.drivers.owes}
      <Money value={-d.net} className="block font-medium text-bad" />
    </span>
  ) : undefined,
});

export const carItem = (c: Car, t: Dict, blocked?: string): PickItem => ({
  id: c.id,
  title: c.plate,
  sub: [c.title, c.driver?.name ?? t.labels.carStatus[c.status]].filter(Boolean).join(" · "),
  search: [c.plate, c.plate.replace(" ", ""), c.title, c.driver?.name].filter(Boolean).join(" "),
  picture: (
    <span className="relative grid h-11 w-[74px] shrink-0 place-items-center">
      <CarPicture id={`p${c.id}`} body={c.body} color={c.color} width={74} />
    </span>
  ),
  end: <Plate plate={c.plate} width={64} />,
  blocked,
});
