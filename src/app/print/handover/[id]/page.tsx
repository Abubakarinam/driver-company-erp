import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { carBrief, carTime, conditionInclude, type ConditionView } from "@/lib/drivers/view";
import { fmtDate, fmtMoment, fmtNumber } from "@/lib/format";
import { AR, Both, EN, Facts, PrintSheet, Signs } from "@/components/print/sheet";
import { Plate } from "@/components/plate";

export const metadata = { title: "Car handover" };

export default async function HandoverPrint({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const a = await db.vehicleAssignment.findFirst({
    where: { id: (await params).id, vehicle: { company: { organizationId: user.organizationId } } }, include: { vehicle: { include: { company: true } }, driver: true, handovers: conditionInclude },
  });
  if (!a) notFound();
  const c = carTime(a, carBrief(a.vehicle));
  const part = (title: (t: typeof EN) => string, h: ConditionView | null) => h ? (
    <section className="mt-6 break-inside-avoid">
      <h2 className="mb-2 border-b-2 border-[#14161b] pb-1 text-[16px] font-[680]"><Both of={title} /></h2>
      <p>{fmtMoment(h.at, "en", true)} · <Both of={(t) => t.labels.condition[h.condition]} className="font-[640]" />{h.km ? <> · {fmtNumber(h.km)} km</> : null}</p>
      {h.note ? <p dir="auto" className="mt-1">{h.note}</p> : null}
      <div className="mt-3 grid grid-cols-3 gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {h.photos.slice(0, 6).map((p) => <img key={p} src={`/files/${p}?w=480`} alt="" className="aspect-[4/3] w-full rounded-lg object-cover" />)}
      </div>
    </section>
  ) : null;
  return (
    <PrintSheet user={user} company={a.vehicle.company} title={(t) => t.print.carHandover} sub={<Plate plate={c.car.plate} registrationType={a.vehicle.registrationType} width={150} />}>
      <Facts items={[
        [(t) => t.docs.kinds.drivers, `${a.driver.fullNameEn}${a.driver.fullNameAr ? ` · ${a.driver.fullNameAr}` : ""}`], [(t) => t.drivers.fields.iqamaNumber, a.driver.iqamaNumber], [(t) => t.docs.kinds.cars, c.car.title],
        [(t) => t.print.from, fmtDate(c.from, "en")], [(t) => t.print.to, c.to ? fmtDate(c.to, "en") : null],
      ]} />
      {part((t) => t.cars.whenGiven, c.given)}
      {part((t) => t.cars.whenReturned, c.returned)}
      <div className="mt-6 grid gap-1"><p>{EN.print.carReceipt}</p><p dir="rtl" lang="ar">{AR.print.carReceipt}</p></div>
      <Signs items={[{ of: (t) => t.print.givenBy, name: c.given?.by }, { of: (t) => t.print.receivedBy, name: a.driver.fullNameEn }]} />
    </PrintSheet>
  );
}
