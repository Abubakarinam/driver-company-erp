import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { notFound } from "next/navigation";
import { MONEY_ROLES, OPS_ROLES, requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { getI18n } from "@/lib/i18n";
import { CHARGE_TYPES, getBalances, loanOutstanding } from "@/lib/ledger";
import { D, formatSAR } from "@/lib/money";
import { formatDate, todayUTC } from "@/lib/dates";
import { EXPIRING_TYPES, expiryBadge, expiryState } from "@/lib/documents";
import { Badge, Button, Card, Field, LinkButton, Select, Stat, Table, statusTone } from "@/components/ui";
import { Flash } from "@/components/flash";
import { DriverFormFields } from "../driver-form";
import {
  addDocument, assignVehicleAction, cashRepaymentAction, chargeAction, endAssignmentAction, giveLoanAction,
  linkPlatformAccount, recordPaymentAction, reverseAction, updateDocument, updateDriver,
} from "../actions";

const TABS = ["overview", "documents", "apps", "vehicle", "money", "payroll", "history"] as const;
type Tab = (typeof TABS)[number];
const DOC_TYPES = ["IQAMA", "PASSPORT", "PRIVATE_LICENSE", "LIGHT_TRANSPORT_LICENSE", "LICENSE_UNCLASSIFIED", "TGA_DRIVER_CARD", "MEDICAL", "INSURANCE", "WORK_CONTRACT", "PHOTO", "OTHER"];
const METHODS = ["BANK_TRANSFER", "CASH", "WPS", "STAFF_PAID"];
const iso = (d?: Date | null) => (d ? d.toISOString().slice(0, 10) : "");

const driverInclude = {
  company: true,
  documents: { include: { file: { select: { id: true, originalName: true, mimeType: true } } }, orderBy: [{ type: "asc" as const }, { expiryDate: "desc" as const }] },
  platformAccounts: { include: { platform: true } },
  vehicleAssignments: { include: { vehicle: true }, orderBy: { startDate: "desc" as const } },
  loans: { orderBy: { issueDate: "desc" as const } },
  statusHistory: { orderBy: { changedAt: "desc" as const } },
} satisfies Prisma.DriverInclude;
type DriverFull = Prisma.DriverGetPayload<{ include: typeof driverInclude }>;


export default async function DriverPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requireUser();
  const { t, label, locale } = await getI18n();
  const { id } = await params;
  const sp = await searchParams;
  const tab: Tab = TABS.includes(sp.tab as Tab) ? (sp.tab as Tab) : "overview";
  const canMoney = MONEY_ROLES.includes(user.role);
  const canOps = OPS_ROLES.includes(user.role);

  const driver = await db.driver.findFirst({
    where: { id, company: { organizationId: user.organizationId } },
    include: driverInclude,
  });
  if (!driver) notFound();

  const balances = await getBalances(driver.id);
  const today = todayUTC();
  const currentAssignment = driver.vehicleAssignments.find((a) => !a.endDate);
  const photo = driver.photoFileId;
  const docAlerts = driver.documents
    .map((d) => ({ d, s: expiryState(d.type, d.expiryDate, today) }))
    .filter((x) => x.s === "expired" || x.s === "soon");
  const missingTypes = (["IQAMA", "TGA_DRIVER_CARD"] as const).filter((ty) => !driver.documents.some((d) => d.type === ty));
  const tabHref = (k: Tab) => `/drivers/${driver.id}?tab=${k}`;
  const tabLabel: Record<Tab, string> = { overview: t.overview, documents: t.documents, apps: t.apps, vehicle: t.vehicle, money: t.money, payroll: t.payroll, history: t.history };

  return (
    <div className="space-y-6">
      <Flash ok={sp.ok} error={sp.error} />

      <div className="flex flex-wrap items-start gap-5">
        <div className="h-24 w-24 overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
          {photo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={`/files/${photo}`} alt="" className="h-full w-full object-cover" />
          ) : (
            <div className="flex h-full items-center justify-center text-2xl font-semibold text-slate-400">{driver.fullNameEn.slice(0, 1)}</div>
          )}
        </div>
        <div className="flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold text-slate-900">{driver.fullNameEn}</h1>
            <Badge className={statusTone[driver.status]}>{label(driver.status)}</Badge>
            {driver.needsReview && <Badge className="bg-amber-100 text-amber-800">{t.needsReview}</Badge>}
          </div>
          {driver.fullNameAr && <div className="text-slate-600" dir="rtl">{driver.fullNameAr}</div>}
          <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-600">
            <span>{driver.company.code}</span>
            <span className="num">{t.iqama}: {driver.iqamaNumber ?? (driver.iqamaLast4 ? `••••••${driver.iqamaLast4}` : "—")}</span>
            {driver.phone && <span className="num">{driver.phone}</span>}
            {driver.platformAccounts.map((a) => <span key={a.id}>{a.platform.name}: <span className="num">{a.externalId}</span></span>)}
            {currentAssignment && <span>{t.vehicle}: <span className="num">{currentAssignment.vehicle.plateNumber}</span></span>}
          </div>
        </div>
        <LinkButton href="/drivers">{t.back}</LinkButton>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label={`${t.payBalance} (${balances.current.gte(0) ? t.companyOwesDriver : t.driverOwesCompany})`} value={formatSAR(balances.current, locale)} tone={balances.current.lt(0) ? "red" : "emerald"} href={tabHref("money")} />
        <Stat label={t.loansOutstanding} value={formatSAR(balances.loan.neg(), locale)} tone={balances.loan.lt(0) ? "amber" : "slate"} href={tabHref("money")} />
        <Stat label={t.netPosition} value={formatSAR(balances.net, locale)} tone={balances.net.lt(0) ? "red" : "emerald"} href={tabHref("money")} />
      </div>

      <nav className="flex flex-wrap gap-1 border-b border-slate-200">
        {TABS.map((k) => (
          <Link key={k} href={tabHref(k)} className={`-mb-px border-b-2 px-4 py-2 text-sm font-medium ${tab === k ? "border-teal-700 text-teal-800" : "border-transparent text-slate-600 hover:text-slate-900"}`}>
            {tabLabel[k]}
          </Link>
        ))}
      </nav>

      {tab === "overview" && (
        <div className="space-y-6">
          {(driver.needsReview || docAlerts.length > 0 || missingTypes.length > 0) && (
            <Card title={t.attention}>
              <ul className="space-y-1 text-sm">
                {driver.reviewReason?.split("; ").map((r) => <li key={r} className="text-amber-800">• {r}</li>)}
                {docAlerts.map(({ d, s }) => (
                  <li key={d.id} className={s === "expired" ? "text-red-700" : "text-amber-800"}>• {label(d.type)}: {s === "expired" ? t.expired : t.expiringSoon} ({formatDate(d.expiryDate)})</li>
                ))}
                {missingTypes.map((ty) => <li key={ty} className="text-slate-700">• {label(ty)}: {t.none}</li>)}
              </ul>
            </Card>
          )}
          <form action={updateDriver}>
            <input type="hidden" name="id" value={driver.id} />
            <Card title={t.overview} actions={canOps ? <Button>{t.save}</Button> : undefined}>
              <DriverFormFields driver={driver} />
            </Card>
          </form>
        </div>
      )}

      {tab === "documents" && (
        <div className="space-y-6">
          <Card title={t.documents}>
            <Table head={[t.documentType, t.number, t.issueDate, t.expiryDate, t.status, t.file, ""]} empty={t.none}>
              {driver.documents.map((d) => {
                const s = expiryState(d.type, d.expiryDate, today);
                const stateText = { expired: t.expired, soon: t.expiringSoon, valid: t.valid, missing: t.missingExpiry, not_applicable: "" }[s];
                return (
                  <tr key={d.id} className="align-top">
                    <td className="px-3 py-2 font-medium">{label(d.type)} {d.verified && <span title={t.verified} className="text-emerald-700">✓</span>}</td>
                    <td className="px-3 py-2 num">{d.number ?? "—"}</td>
                    <td className="px-3 py-2 num">{formatDate(d.issueDate)}</td>
                    <td className="px-3 py-2 num">{formatDate(d.expiryDate)}</td>
                    <td className="px-3 py-2">{stateText && <Badge className={expiryBadge[s]}>{stateText}</Badge>}</td>
                    <td className="px-3 py-2">
                      {d.file ? (
                        <a href={`/files/${d.file.id}`} target="_blank" className="text-teal-700 underline">
                          {d.file.mimeType.startsWith("image/") ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={`/files/${d.file.id}`} alt="" className="h-12 w-16 rounded border object-cover" />
                          ) : t.openFile}
                        </a>
                      ) : "—"}
                      {d.notes && <div className="mt-1 max-w-56 text-xs text-slate-500">{d.notes}</div>}
                    </td>
                    <td className="px-3 py-2">
                      {canOps && (
                        <details>
                          <summary className="cursor-pointer text-sm text-teal-700">{t.edit}</summary>
                          <form action={updateDocument} className="mt-2 grid w-72 gap-2">
                            <input type="hidden" name="id" value={d.id} />
                            <input type="hidden" name="back" value={`/drivers/${driver.id}?tab=documents`} />
                            <Select label={t.documentType} name="type" defaultValue={d.type} options={DOC_TYPES.map((v) => ({ value: v, label: label(v) }))} />
                            <Field label={t.number} name="number" defaultValue={d.number} />
                            <Field label={t.issueDate} name="issueDate" type="date" defaultValue={iso(d.issueDate)} />
                            <Field label={t.expiryDate} name="expiryDate" type="date" defaultValue={iso(d.expiryDate)} />
                            <Field label={t.notes} name="notes" defaultValue={d.notes} />
                            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="verified" defaultChecked={d.verified} /> {t.verified}</label>
                            <Button>{t.save}</Button>
                          </form>
                        </details>
                      )}
                    </td>
                  </tr>
                );
              })}
            </Table>
          </Card>
          {canOps && (
            <form action={addDocument}>
              <input type="hidden" name="driverId" value={driver.id} />
              <Card title={`${t.add}: ${t.documentType}`} actions={<Button>{t.save}</Button>}>
                <div className="grid gap-4 md:grid-cols-3">
                  <Select label={t.documentType} name="type" required options={DOC_TYPES.map((v) => ({ value: v, label: label(v) }))} />
                  <Field label={t.number} name="number" />
                  <label className="block">
                    <span className="mb-1 block text-xs font-medium text-slate-600">{t.uploadFile}</span>
                    <input type="file" name="file" accept="image/*,.pdf,.jfif" className="block w-full text-sm" />
                  </label>
                  <Field label={t.issueDate} name="issueDate" type="date" />
                  <Field label={t.expiryDate} name="expiryDate" type="date" hint={EXPIRING_TYPES.length ? "Needed for iqama, licence, driver card, medical, insurance, contract" : undefined} />
                  <Field label={t.notes} name="notes" />
                  <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="verified" /> {t.verified}</label>
                </div>
              </Card>
            </form>
          )}
        </div>
      )}

      {tab === "apps" && <AppsTab driverId={driver.id} accounts={driver.platformAccounts} canOps={canOps} organizationId={user.organizationId} />}

      {tab === "vehicle" && (
        <VehicleTab driver={{ id: driver.id, companyId: driver.companyId }} assignments={driver.vehicleAssignments} canOps={canOps} organizationId={user.organizationId} />
      )}

      {tab === "money" && <MoneyTab driverId={driver.id} loans={driver.loans} canMoney={canMoney} />}

      {tab === "payroll" && <PayrollTab driverId={driver.id} />}

      {tab === "history" && <HistoryTab driverId={driver.id} organizationId={user.organizationId} statusHistory={driver.statusHistory} />}
    </div>
  );
}

// ---- tabs ------------------------------------------------------------------

async function AppsTab({ driverId, accounts, canOps, organizationId }: { driverId: string; accounts: DriverFull["platformAccounts"]; canOps: boolean; organizationId: string }) {
  const { t, label, locale } = await getI18n();
  const today = todayUTC();
  const platforms = await db.platform.findMany({ where: { organizationId }, orderBy: { name: "asc" } });
  return (
    <div className="space-y-6">
      <Card title={t.apps}>
        <Table head={[t.platform, t.externalId, t.city, t.status, t.joinDate]} empty={t.none}>
          {accounts.map((a) => (
            <tr key={a.id}>
              <td className="px-3 py-2 font-medium">{a.platform.name}</td>
              <td className="px-3 py-2 num">{a.externalId}</td>
              <td className="px-3 py-2">{a.city ?? "—"}</td>
              <td className="px-3 py-2"><Badge className={statusTone[a.status] ?? ""}>{label(a.status)}</Badge></td>
              <td className="px-3 py-2 num">{formatDate(a.startDate)}</td>
            </tr>
          ))}
        </Table>
        <p className="mt-3 text-xs text-slate-500">One app account belongs to one verified driver. The system does not record anyone else working on this account.</p>
      </Card>
      {canOps && (
        <form action={linkPlatformAccount}>
          <input type="hidden" name="driverId" value={driverId} />
          <Card title={`${t.add}: ${t.apps}`} actions={<Button>{t.save}</Button>}>
            <div className="grid gap-4 md:grid-cols-4">
              <Select label={t.platform} name="platformId" required options={platforms.map((p) => ({ value: p.id, label: p.name }))} />
              <Field label={t.externalId} name="externalId" required />
              <Field label={t.city} name="city" />
              <Field label={t.joinDate} name="startDate" type="date" />
            </div>
          </Card>
        </form>
      )}
    </div>
  );
}

async function VehicleTab({ driver: dr, assignments, canOps, organizationId }: { driver: { id: string; companyId: string }; assignments: DriverFull["vehicleAssignments"]; canOps: boolean; organizationId: string }) {
  const { t, label, locale } = await getI18n();
  const today = todayUTC();
  const free = await db.vehicle.findMany({ where: { company: { organizationId }, status: "AVAILABLE" }, orderBy: { plateNumber: "asc" } });
  const expenses = await db.vehicleExpense.findMany({ where: { driverId: dr.id }, include: { vehicle: { select: { plateNumber: true } } }, orderBy: { date: "desc" } });
  const open = assignments.find((a) => !a.endDate);
  return (
    <div className="space-y-6">
      <Card title={t.vehicle}>
        <Table head={[t.plate, t.makeModel, t.joinDate, t.exitDate, t.dailyRent, ""]} empty={t.none}>
          {assignments.map((a) => (
            <tr key={a.id}>
              <td className="px-3 py-2"><Link href={`/vehicles/${a.vehicleId}`} className="num font-medium text-teal-800 hover:underline">{a.vehicle.plateNumber}</Link></td>
              <td className="px-3 py-2">{[a.vehicle.make, a.vehicle.model, a.vehicle.year].filter(Boolean).join(" ")}</td>
              <td className="px-3 py-2 num">{formatDate(a.startDate)}</td>
              <td className="px-3 py-2 num">{a.endDate ? formatDate(a.endDate) : <Badge className="bg-emerald-100 text-emerald-800">{label("ASSIGNED")}</Badge>}</td>
              <td className="px-3 py-2 num">{a.dailyRent ? formatSAR(a.dailyRent, locale) : "—"}</td>
              <td className="px-3 py-2">
                {!a.endDate && canOps && (
                  <form action={endAssignmentAction} className="flex items-end gap-2">
                    <input type="hidden" name="assignmentId" value={a.id} />
                    <input type="hidden" name="back" value={`/drivers/${dr.id}?tab=vehicle`} />
                    <input type="date" name="endDate" required defaultValue={iso(today)} className="rounded border border-slate-300 px-2 py-1 text-sm" />
                    <Button variant="secondary">{t.endAssignment}</Button>
                  </form>
                )}
              </td>
            </tr>
          ))}
        </Table>
      </Card>
      {canOps && !open && (
        <form action={assignVehicleAction}>
          <input type="hidden" name="driverId" value={dr.id} />
          <Card title={t.assignVehicle} actions={<Button>{t.save}</Button>}>
            {free.length === 0 ? (
              <p className="text-sm text-slate-500">No available vehicles. Add one under {t.vehicles}.</p>
            ) : (
              <div className="grid gap-4 md:grid-cols-3">
                <Select label={t.plate} name="vehicleId" required options={free.map((v) => ({ value: v.id, label: `${v.plateNumber} ${v.make ?? ""} ${v.model ?? ""}` }))} />
                <Field label={t.joinDate} name="startDate" type="date" required defaultValue={iso(today)} />
                <Field label={t.dailyRent} name="dailyRent" type="number" step="0.01" hint="Leave empty to use the vehicle's rent" />
              </div>
            )}
          </Card>
        </form>
      )}
      <Card title={t.expenses}>
        <Table head={[t.date, t.plate, t.category, t.description, t.amount, t.chargeToDriver]} empty={t.none}>
          {expenses.map((e) => (
            <tr key={e.id}>
              <td className="px-3 py-2 num">{formatDate(e.date)}</td>
              <td className="px-3 py-2 num">{e.vehicle.plateNumber}</td>
              <td className="px-3 py-2">{label(e.category)}</td>
              <td className="px-3 py-2">{e.description ?? "—"}</td>
              <td className="px-3 py-2 num">{formatSAR(D(e.amount).plus(e.vatAmount), locale)}</td>
              <td className="px-3 py-2 num">{D(e.chargeToDriver).gt(0) ? formatSAR(e.chargeToDriver, locale) : "—"}</td>
            </tr>
          ))}
        </Table>
      </Card>
    </div>
  );
}

async function MoneyTab({ driverId, loans, canMoney }: { driverId: string; loans: DriverFull["loans"]; canMoney: boolean }) {
  const { t, label, locale } = await getI18n();
  const today = todayUTC();
  const txs = await db.driverTransaction.findMany({
    where: { driverId },
    orderBy: [{ date: "asc" }, { createdAt: "asc" }],
    include: { reversedBy: { select: { id: true } } },
  });
  let runCurrent = D(0);
  let runLoan = D(0);
  const rows = txs.map((x) => {
    if (x.account === "CURRENT") runCurrent = runCurrent.plus(x.amount);
    else runLoan = runLoan.plus(x.amount);
    return { x, current: runCurrent, loan: runLoan };
  });
  rows.reverse();
  const loanRows = await Promise.all(loans.map(async (l) => ({ l, outstanding: await loanOutstanding(l.id) })));
  const activeLoans = loanRows.filter((r) => r.l.status === "ACTIVE" && r.outstanding.gt(0));
  const todayIso = iso(today);
  const period = todayIso.slice(0, 7);

  return (
    <div className="space-y-6">
      {canMoney && (
        <div className="grid gap-4 lg:grid-cols-3">
          <form action={recordPaymentAction}>
            <input type="hidden" name="driverId" value={driverId} />
            <Card title={t.recordPayment} actions={<Button>{t.save}</Button>}>
              <div className="grid gap-3">
                <Field label={t.amount} name="amount" type="number" step="0.01" required />
                <Field label={t.date} name="date" type="date" required defaultValue={todayIso} />
                <Select label={t.method} name="method" options={METHODS.map((m) => ({ value: m, label: label(m) }))} />
                <Field label={t.period} name="period" type="month" defaultValue={period} />
                <Field label="Reference" name="reference" placeholder="Bank ref / receipt no." />
              </div>
            </Card>
          </form>
          <form action={giveLoanAction}>
            <input type="hidden" name="driverId" value={driverId} />
            <Card title={t.giveLoan} actions={<Button>{t.save}</Button>}>
              <div className="grid gap-3">
                <Select label={t.type} name="type" options={["ADVANCE", "LOAN", "LICENSE_FEE", "VISA_FEE", "OTHER"].map((m) => ({ value: m, label: label(m) }))} />
                <Field label={t.principal} name="amount" type="number" step="0.01" required />
                <Field label={t.date} name="date" type="date" required defaultValue={todayIso} />
                <Field label={t.monthlyInstalment} name="monthlyInstalment" type="number" step="0.01" hint="Deducted automatically from each payroll" />
                <Field label={t.firstDeduction} name="firstDeductionPeriod" type="month" />
                <Select label={t.method} name="method" options={METHODS.map((m) => ({ value: m, label: label(m) }))} />
                <Field label={t.paidByStaff} name="paidByStaff" />
                <Field label={t.reason} name="reason" />
              </div>
            </Card>
          </form>
          <form action={chargeAction}>
            <input type="hidden" name="driverId" value={driverId} />
            <Card title={t.addCharge} actions={<Button>{t.save}</Button>}>
              <div className="grid gap-3">
                <Select label={t.type} name="type" options={CHARGE_TYPES.map((m) => ({ value: m, label: label(m) }))} />
                <Field label={t.amount} name="amount" type="number" step="0.01" required />
                <Select label="Direction (only for adjustment or opening balance)" name="direction" options={[{ value: "", label: "—" }, { value: "credit", label: t.companyOwesDriver }, { value: "debit", label: t.driverOwesCompany }]} />
                <Field label={t.date} name="date" type="date" required defaultValue={todayIso} />
                <Field label={t.period} name="period" type="month" defaultValue={period} />
                <Field label={t.description} name="description" />
                <Select label={`${t.method} (cash handed in)`} name="method" options={[{ value: "", label: "—" }, ...METHODS.map((m) => ({ value: m, label: label(m) }))]} />
              </div>
            </Card>
          </form>
        </div>
      )}

      <Card title={`${t.loansOutstanding}`}>
        <Table head={[t.type, t.date, t.principal, t.monthlyInstalment, t.outstanding, t.status, t.reason, ""]} empty={t.none}>
          {loanRows.map(({ l, outstanding }) => (
            <tr key={l.id}>
              <td className="px-3 py-2 font-medium">{label(l.type)}</td>
              <td className="px-3 py-2 num">{formatDate(l.issueDate)}</td>
              <td className="px-3 py-2 num">{formatSAR(l.principal, locale)}</td>
              <td className="px-3 py-2 num">{l.monthlyInstalment ? formatSAR(l.monthlyInstalment, locale) : "—"}{l.firstDeductionPeriod ? <span className="text-xs text-slate-500"> · {l.firstDeductionPeriod}</span> : null}</td>
              <td className="px-3 py-2 num font-medium">{l.type === "ADVANCE" ? "—" : formatSAR(outstanding, locale)}</td>
              <td className="px-3 py-2"><Badge>{label(l.status)}</Badge></td>
              <td className="px-3 py-2 text-xs">{l.reason ?? ""}{l.paidByStaff ? ` · ${t.paidByStaff}: ${l.paidByStaff}` : ""}</td>
              <td className="px-3 py-2">
                {canMoney && activeLoans.some((a) => a.l.id === l.id) && (
                  <details>
                    <summary className="cursor-pointer text-sm text-teal-700">Cash repayment</summary>
                    <form action={cashRepaymentAction} className="mt-2 grid w-56 gap-2">
                      <input type="hidden" name="driverId" value={driverId} />
                      <input type="hidden" name="loanId" value={l.id} />
                      <Field label={t.amount} name="amount" type="number" step="0.01" required />
                      <Field label={t.date} name="date" type="date" required defaultValue={todayIso} />
                      <Select label={t.method} name="method" options={["CASH", "BANK_TRANSFER"].map((m) => ({ value: m, label: label(m) }))} />
                      <Button>{t.save}</Button>
                    </form>
                  </details>
                )}
              </td>
            </tr>
          ))}
        </Table>
      </Card>

      <Card title={t.statement} actions={<a className="text-sm text-teal-700 underline" href={`/drivers/${driverId}/statement.csv`}>CSV</a>}>
        <Table head={[t.date, t.type, t.description, t.period, t.amount, t.payBalance, t.loansOutstanding, ""]} empty={t.none}>
          {rows.map(({ x, current, loan }) => (
            <tr key={x.id} className={x.reversedBy || x.type === "REVERSAL" ? "text-slate-400" : ""}>
              <td className="px-3 py-2 num">{formatDate(x.date)}</td>
              <td className="px-3 py-2">
                {label(x.type)}
                {x.account === "LOAN" && <span className="ms-1 text-xs text-slate-500">({label("LOAN")})</span>}
                {x.reversedBy && <Badge className="ms-1 bg-slate-100 text-slate-500">{t.reversed}</Badge>}
              </td>
              <td className="px-3 py-2 text-xs">
                {x.description ?? ""}
                {x.method ? ` · ${label(x.method)}` : ""}
                {x.paidByStaff ? ` · ${x.paidByStaff}` : ""}
                {x.reference ? ` · ${x.reference}` : ""}
              </td>
              <td className="px-3 py-2 num text-xs">{x.period ?? ""}</td>
              <td className={`px-3 py-2 num ${D(x.amount).lt(0) ? "text-red-700" : "text-emerald-700"}`}>{formatSAR(x.amount, locale)}</td>
              <td className="px-3 py-2 num">{formatSAR(current, locale)}</td>
              <td className="px-3 py-2 num">{formatSAR(loan.neg(), locale)}</td>
              <td className="px-3 py-2">
                {canMoney && !x.reversedBy && x.type !== "REVERSAL" && !x.payrollLineId && (
                  <details>
                    <summary className="cursor-pointer text-xs text-red-700">{t.reverse}</summary>
                    <form action={reverseAction} className="mt-2 grid w-56 gap-2">
                      <input type="hidden" name="driverId" value={driverId} />
                      <input type="hidden" name="transactionId" value={x.id} />
                      <Field label={t.reason} name="reason" required />
                      <Button variant="danger">{t.reverse}</Button>
                    </form>
                  </details>
                )}
              </td>
            </tr>
          ))}
        </Table>
      </Card>
    </div>
  );
}

async function PayrollTab({ driverId }: { driverId: string }) {
  const { t, label, locale } = await getI18n();
  const today = todayUTC();
  const lines = await db.payrollLine.findMany({
    where: { driverId },
    include: { run: { include: { platform: true } } },
    orderBy: { run: { period: "desc" } },
  });
  return (
    <Card title={t.payroll}>
      <Table head={[t.period, t.platform, "Orders", t.gross, t.deductions, t.net, t.status, t.warnings]} empty={t.none}>
        {lines.map((l) => {
          const m = l.metrics as Record<string, number>;
          const w = (l.warnings as string[] | null) ?? [];
          return (
            <tr key={l.id} className="align-top">
              <td className="px-3 py-2"><Link className="num text-teal-800 hover:underline" href={`/payroll/${l.runId}`}>{l.run.period}</Link></td>
              <td className="px-3 py-2">{l.run.platform.name}</td>
              <td className="px-3 py-2 num">{m.completedOrders ?? "—"}</td>
              <td className="px-3 py-2 num">{formatSAR(l.grossEarnings, locale)}</td>
              <td className="px-3 py-2 num">{formatSAR(l.totalDeductions, locale)}</td>
              <td className={`px-3 py-2 num font-medium ${D(l.net).lt(0) ? "text-red-700" : ""}`}>{formatSAR(l.net, locale)}</td>
              <td className="px-3 py-2"><Badge className={statusTone[l.run.status]}>{label(l.run.status)}</Badge></td>
              <td className="px-3 py-2 text-xs text-amber-800">{w.join("; ")}</td>
            </tr>
          );
        })}
      </Table>
    </Card>
  );
}

async function HistoryTab({ driverId, organizationId, statusHistory }: { driverId: string; organizationId: string; statusHistory: DriverFull["statusHistory"] }) {
  const { t, label, locale } = await getI18n();
  const today = todayUTC();
  const logs = await db.auditLog.findMany({
    where: { organizationId, entityId: driverId },
    include: { user: { select: { name: true } } },
    orderBy: { createdAt: "desc" },
    take: 200,
  });
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card title={t.status}>
        <Table head={[t.date, t.status, t.notes]} empty={t.none}>
          {statusHistory.map((s) => (
            <tr key={s.id}>
              <td className="px-3 py-2 num">{formatDate(s.changedAt)}</td>
              <td className="px-3 py-2">{label(s.fromStatus)} → {label(s.toStatus)}</td>
              <td className="px-3 py-2">{s.note ?? ""}</td>
            </tr>
          ))}
        </Table>
      </Card>
      <Card title={t.history}>
        <Table head={[t.date, "User", "Action"]} empty={t.none}>
          {logs.map((l) => (
            <tr key={l.id}>
              <td className="px-3 py-2 num text-xs">{l.createdAt.toISOString().slice(0, 16).replace("T", " ")}</td>
              <td className="px-3 py-2">{l.user?.name ?? "System"}</td>
              <td className="px-3 py-2 text-xs">{l.action} {l.entity}</td>
            </tr>
          ))}
        </Table>
      </Card>
    </div>
  );
}
