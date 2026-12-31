import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { newMarks } from "@/lib/cars/marks";
import { db } from "@/lib/db";
import { driverNumber } from "@/lib/driver-number";
import { carBrief, carTime, conditionInclude, type ConditionView } from "@/lib/drivers/view";
import { fmtDate, fmtMoment, fmtNumber } from "@/lib/format";
import { DamageView } from "@/components/cars/board";
import { Plate } from "@/components/plate";
import { AR, Both, EN, Facts, PrintSheet, Signs } from "@/components/print/sheet";

export const metadata = { title: "Car handover" };

/** The paper that is signed: every photo place, every mark on the drawing, kilometres, fuel and what went along. */
export default async function HandoverPrint({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const a = await db.vehicleAssignment.findFirst({
    where: { id: (await params).id, vehicle: { company: { organizationId: user.organizationId } } }, include: { vehicle: { include: { company: true } }, driver: true, handovers: conditionInclude },
  });
  if (!a) notFound();
  const c = carTime(a, carBrief(a.vehicle));
  const two = (x: { label: string; labelAr: string }) => <>{x.label} <span lang="ar" dir="rtl" className="text-[#5b606b]">{x.labelAr}</span></>;
  const part = (title: (t: typeof EN) => string, h: ConditionView | null, before: ConditionView | null) => {
    if (!h) return null;
    const fresh = new Set(newMarks(before?.marks ?? h.marks, h.marks).map((m) => m.id));
    const facts: [(t: typeof EN) => string, React.ReactNode][] = [
      [(t) => t.common.date, fmtMoment(h.at, "en", true)], [(t) => t.hand.overall, <Both key="o" of={(t) => t.labels.condition[h.condition]} />], [(t) => t.cars.km, h.km ? fmtNumber(h.km) : null],
      [(t) => t.hand.fuel, h.fuel !== null ? `${h.fuel} / 8` : null], [(t) => t.hand.clean, h.clean ? <Both key="c" of={(t) => t.hand.cleans[h.clean as "CLEAN"]} /> : null], [(t) => t.hand.place, h.place],
    ];
    return (
      <section className="mt-7">
        <h2 className="mb-1 text-[17px] font-[700]"><Both of={title} /></h2>
        <Facts items={facts} />
        {h.note ? <p dir="auto" className="mt-2">{h.note}</p> : null}
        <div className="mt-4 break-inside-avoid"><DamageView body={c.car.body} color={c.car.color} marks={h.marks} before={before?.marks ?? h.marks} id={`p${h.id}`} /></div>
        {h.marks.length ? (
          <ol className="mt-2 grid grid-cols-2 gap-x-8">
            {h.marks.map((m, i) => <li key={m.id} className={`border-b border-[#d9dbdf] py-1 ${fresh.has(m.id) ? "font-[680]" : ""}`}><span className="num me-2 font-[700]">{i + 1}</span><Both of={(t) => `${t.hand.zones[m.zone]}: ${t.hand.kinds[m.kind]}, ${t.hand.sizes[m.size]}${fresh.has(m.id) ? ` (${t.hand.newTag})` : ""}`} />{m.note ? <span dir="auto"> {m.note}</span> : null}</li>)}
          </ol>
        ) : <p className="mt-2"><Both of={(t) => t.hand.boardNone} /></p>}
        {h.parts.length ? <ul className="mt-3 grid grid-cols-3 gap-x-8">{h.parts.map((p) => <li key={p.key} className="flex justify-between gap-2 border-b border-[#d9dbdf] py-1"><span>{two(p)}</span><Both of={(t) => t.hand.partStates[p.state]} className={p.state === "GOOD" ? "" : "font-[700]"} /></li>)}</ul> : null}
        {h.items.length ? (
          <ul className="mt-3 grid grid-cols-3 gap-x-8 gap-y-1 break-inside-avoid">
            {h.items.map((x) => <li key={x.key} className="flex items-center gap-2"><span aria-hidden className="grid size-[15px] shrink-0 place-items-center rounded-[3px] border-[1.5px] border-[#14161b] text-[11px] leading-none font-[800]">{x.ok ? "✓" : ""}</span><span className={x.ok ? "" : "text-[#7a7f89]"}>{two(x)}</span></li>)}
          </ul>
        ) : null}
        {h.shots.length ? (
          <div className="mt-4 grid grid-cols-4 gap-2.5">
            {h.shots.map((s, i) => {
              const mark = s.slot?.startsWith("mark:") ? h.marks.findIndex((m) => m.id === s.slot!.slice(5)) + 1 : 0;
              return (
                <figure key={`${s.id}${i}`} className="break-inside-avoid">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`/files/${s.id}?w=480`} alt="" className="aspect-[4/3] w-full rounded-md object-cover" />
                  <figcaption className="mt-0.5 text-[11px] leading-tight">{mark ? <><Both of={(t) => t.hand.markPhoto} /> {mark}</> : s.label ? two({ label: s.label, labelAr: s.labelAr ?? "" }) : null}</figcaption>
                </figure>
              );
            })}
          </div>
        ) : null}
        {h.signs.driver || h.signs.staff ? (
          <div className="mt-6 grid break-inside-avoid grid-cols-2 gap-12">
            {([[h.signs.driver, a.driver.fullNameEn, (t: typeof EN) => t.hand.signDriver], [h.signs.staff, h.by, (t: typeof EN) => t.print.givenBy]] as const).map(([id, name, of], i) => (
              // eslint-disable-next-line @next/next/no-img-element
              <div key={i}>{id ? <img src={`/files/${id}`} alt="" className="h-16 object-contain object-left" /> : <div className="h-16" />}<div className="border-t border-[#14161b] pt-1 leading-snug"><Both of={of} className="text-[12.5px]" /><p className="font-[620]">{name}</p></div></div>
            ))}
          </div>
        ) : null}
      </section>
    );
  };
  const signed = c.returned ? c.returned.signs.driver : c.given?.signs.driver;
  return (
    <PrintSheet user={user} company={a.vehicle.company} title={(t) => t.print.carHandover} sub={<Plate plate={c.car.plate} registrationType={a.vehicle.registrationType} width={150} />}>
      <Facts items={[
        [(t) => t.docs.kinds.drivers, `${a.driver.fullNameEn}${a.driver.fullNameAr ? ` · ${a.driver.fullNameAr}` : ""}`], [(t) => t.drivers.fields.number, driverNumber(a.driver.number)], [(t) => t.docs.kinds.cars, c.car.title], [(t) => t.drivers.fields.iqamaNumber, a.driver.iqamaNumber],
        [(t) => t.print.from, fmtDate(c.from, "en")], [(t) => t.print.to, c.to ? fmtDate(c.to, "en") : null], [(t) => t.hand.returnBy, c.returnBy ? fmtDate(c.returnBy, "en") : null], [(t) => t.hand.kmPerDay, c.kmPerDay ? fmtNumber(c.kmPerDay) : null],
      ]} />
      {part((t) => t.cars.whenGiven, c.given, null)}
      {part((t) => t.cars.whenReturned, c.returned, c.given)}
      <div className="mt-6 grid gap-1"><p>{EN.print.carReceipt}</p><p dir="rtl" lang="ar">{AR.print.carReceipt}</p></div>
      {signed ? null : <Signs items={[{ of: (t) => t.print.givenBy, name: c.given?.by }, { of: (t) => t.print.receivedBy, name: a.driver.fullNameEn }]} />}
    </PrintSheet>
  );
}
