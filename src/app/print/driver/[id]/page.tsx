import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { loadDriver } from "@/lib/drivers/view";
import { fmtDate, fmtPhone, ltr } from "@/lib/format";
import { groupIban } from "@/lib/iban";
import { Both, EN, Facts, PrintSheet, Table } from "@/components/print/sheet";

export const metadata = { title: "Driver file" };

export default async function DriverPrint({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const d = await loadDriver(user, (await params).id);
  if (!d) notFound();
  const v = d.values;
  const papers = [...d.slots.map((s) => s.paper).filter((p) => p !== null), ...d.otherPapers];
  const day = (x: string | null) => (x ? fmtDate(x, "en") : null);
  return (
    <PrintSheet user={user} company={{ nameEn: d.company.name, nameAr: d.company.nameAr, crNumber: d.company.cr }} title={(t) => t.print.driverFile}>
      <div className="mb-6 flex gap-7">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {d.photoId ? <img src={`/files/${d.photoId}?w=480`} alt="" className="h-[46mm] w-[37mm] shrink-0 rounded-xl object-cover object-top" /> : null}
        <div className="flex-1"><p className="text-[23px] leading-tight font-[700]">{d.name}</p><p dir="rtl" lang="ar" className="mt-1 mb-4 text-start text-[18px] font-[600]">{d.nameAr}</p><p className="num text-[19px] font-[640]">{d.iqamaShown}</p><p className="mt-2">{EN.labels.status[d.status]}{v.employeeCode ? <> · <span className="num">{v.employeeCode}</span></> : null}</p></div>
      </div>
      <Facts items={[
        [(t) => t.drivers.fields.nationality, v.nationality], [(t) => t.drivers.fields.dateOfBirth, day(v.dateOfBirth)], [(t) => t.drivers.fields.passportNumber, v.passportNumber], [(t) => t.drivers.fields.occupationOnIqama, v.occupationOnIqama],
        [(t) => t.drivers.fields.phone, v.phone ? ltr(fmtPhone(v.phone)) : null], [(t) => t.drivers.fields.city, v.city], [(t) => t.drivers.fields.joinDate, day(v.joinDate)], [(t) => t.docs.kinds.cars, d.carNow ? ltr(d.carNow.car.plate) : null],
        [(t) => t.drivers.fields.bankName, v.bankName], [(t) => t.drivers.fields.iban, v.iban ? <span className="num text-[12px]">{groupIban(v.iban)}</span> : null],
      ]} />
      <h2 className="mt-7 mb-3 text-[16px] font-[680]"><Both of={(t) => t.print.papers} /></h2>
      <Table head={[{ of: (t) => t.docs.columns.paper }, { of: (t) => t.docs.number }, { of: (t) => t.docs.issued }, { of: (t) => t.docs.expires, end: true }]} rows={papers.map((p) => [<Both key="n" of={(t) => t.labels.doc[p.type]} />, <span key="x" className="num">{p.number}</span>, day(p.issued), day(p.expires)])} />
      <div className="mt-6 grid grid-cols-2 gap-4">
        {papers.flatMap((p) => [p.front, p.back].filter((f) => f && !f.pdf).map((f) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={f!.id} src={`/files/${f!.id}?w=960`} alt={EN.labels.doc[p.type]} className="aspect-[1.586] w-full break-inside-avoid rounded-xl object-contain outline outline-[#d9dbdf]" />
        )))}
      </div>
    </PrintSheet>
  );
}
