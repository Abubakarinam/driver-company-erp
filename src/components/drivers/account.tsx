"use client";

import Link from "next/link";
import { useState } from "react";
import { chargeAction } from "@/actions/cash";
import { undoTransactionAction } from "@/actions/money";
import { dayInRiyadh } from "@/lib/dates";
import type { StatementRow } from "@/lib/drivers/view";
import { fill, fmtDate, fmtPeriod, sar } from "@/lib/format";
import { AmountField, Choice, NoteField, SelectField, SheetForm, TextField } from "../form";
import { useI18n } from "../i18n";
import {
  ArrowUUpLeftIcon, BankIcon, CarProfileIcon, DotsThreeIcon, DownloadSimpleIcon, HandArrowDownIcon, HandCoinsIcon, MoneyWavyIcon, NotebookIcon, PrinterIcon, ProhibitIcon, ReceiptIcon, ScalesIcon,
  SealCheckIcon, VaultIcon, WarningIcon, type Icon,
} from "../icons";
import { Menu, MenuItem } from "../menu";
import { Money } from "../riyal";
import { Chip, Empty } from "../ui";

const ICON: Partial<Record<StatementRow["type"], Icon>> = {
  EARNING: MoneyWavyIcon, SALARY_PAYMENT: BankIcon, ADVANCE: HandCoinsIcon, LOAN_DISBURSEMENT: HandCoinsIcon, LOAN_REPAYMENT: HandArrowDownIcon, CASH_HANDED_IN: HandArrowDownIcon, CAR_RENT: CarProfileIcon,
  PLATFORM_PENALTY: ProhibitIcon, COMPANY_FINE: ProhibitIcon, TRAFFIC_FINE: ProhibitIcon, VEHICLE_DAMAGE: WarningIcon, CASH_COLLECTED: ReceiptIcon, LICENSE_FEE: NotebookIcon, BONUS: SealCheckIcon,
  ADJUSTMENT: ScalesIcon, OPENING_BALANCE: ScalesIcon,
};

/** Every riyal between the driver and the company, newest first, with the balance after each entry. */
export function Statement({ rows, driverId, canEdit }: { rows: StatementRow[]; driverId: string; canEdit: boolean }) {
  const { t, locale } = useI18n();
  const [undo, setUndo] = useState<{ row: StatementRow; on: boolean } | null>(null);
  const [all, setAll] = useState(false);
  const m = t.money;
  if (!rows.length) return <Empty icon={ReceiptIcon} title={m.statementEmpty} text={m.statementEmptyText} />;
  const shown = all ? rows : rows.slice(0, 40);
  const months = [...new Set(shown.map((r) => r.date.slice(0, 7)))];
  const name = (r: StatementRow) => (r.type === "LOAN_DISBURSEMENT" && r.loan && r.loan !== "LOAN" ? t.labels.loan[r.loan] : t.labels.tx[r.type]);
  const sub = (r: StatementRow) => [
    r.text, r.cashBox ? m.fromCash : r.payroll ? fill("{a} {b}", { a: m.fromPayroll, b: fmtPeriod(r.payroll.period, locale) }) : r.method ? t.labels.method[r.method] : null,
  ].filter(Boolean).join(" · ");

  return (
    <>
      {months.map((p) => {
        const list = shown.filter((r) => r.date.startsWith(p));
        return (
          <section key={p} aria-label={fmtPeriod(p, locale)} className="mt-5 first:mt-0">
            <h3 className="mb-1 flex items-baseline justify-between gap-4 border-b-2 border-ink pb-2 font-[640]">
              {fmtPeriod(p, locale)}
              <span className="text-[13px] font-normal text-ink-3 max-sm:hidden">{m.columns.balance}</span>
            </h3>
            <ul>
              {list.map((r) => {
                const I = ICON[r.type] ?? ReceiptIcon;
                return (
                  <li key={r.id} className={`grid grid-cols-[46px_40px_minmax(0,1fr)_auto_116px_36px] items-center gap-x-3 border-b border-line py-2.5 last:border-b-0 max-md:grid-cols-[34px_minmax(0,1fr)_auto_32px] max-md:gap-x-2.5 ${r.undone !== null ? "opacity-55" : ""}`}>
                    <span className="text-center leading-none"><span className="num tnum block text-[18px] font-[660]">{Number(r.date.slice(8))}</span></span>
                    <span className="grid size-10 place-items-center rounded-2xl bg-raised text-ink-2 max-md:hidden"><I size={22} weight="duotone" /></span>
                    <span className="min-w-0">
                      <span className={`block truncate font-[600] ${r.undone !== null ? "line-through" : ""}`}>{name(r)}</span>
                      <span className="block truncate text-[14px] text-ink-2" dir="auto">{r.undone !== null ? `${t.common.undone}: ${r.undone}` : sub(r)}</span>
                    </span>
                    {r.change ? <Money value={r.change} plus className={`text-[16px] font-[650] ${r.undone !== null ? "line-through" : r.change > 0 ? "text-good" : ""}`} />
                      : <span className="text-[15px] text-ink-3" title={t.labels.method.DEDUCTION}><Money value={r.size} /></span>}
                    <span className="text-end text-[15px] text-ink-2 max-md:hidden">{r.undone === null ? <Money value={r.balance} /> : null}</span>
                    <Menu label={t.common.more} className="btn btn-quiet btn-icon btn-sm" button={<DotsThreeIcon size={22} weight="bold" />}>
                      <div className="px-3 pt-1 pb-2 text-[13px] text-ink-3 md:hidden">{m.columns.balance}: <Money value={r.balance} /></div>
                      {r.cashBox ? <MenuItem icon={VaultIcon} href={`/cash?box=${r.cashBox.id}`}>{m.fromCash}</MenuItem> : null}
                      {r.payroll ? <MenuItem icon={MoneyWavyIcon} href={`/payroll/${r.payroll.id}`}>{m.fromPayroll}</MenuItem> : null}
                      <MenuItem icon={PrinterIcon} href={`/print/account/${driverId}`} newTab>{m.printStatement}</MenuItem>
                      {canEdit && r.undone === null && !r.cashBox && !r.payroll ? <MenuItem icon={ArrowUUpLeftIcon} tone="bad" onClick={() => setUndo({ row: r, on: true })}>{t.common.undo}</MenuItem> : null}
                    </Menu>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
      {rows.length > shown.length ? <button type="button" className="btn btn-plain mt-4 w-full" onClick={() => setAll(true)}>{t.common.seeAll} ({rows.length})</button> : null}
      {undo ? (
        <SheetForm key={undo.row.id} box open={undo.on} onClose={() => setUndo((x) => (x ? { ...x, on: false } : x))} title={m.undoTitle} sub={<><b className="text-ink">{name(undo.row)}, {sar(undo.row.size, locale)}, {fmtDate(undo.row.date, locale)}</b><br />{m.undoText}</>} action={undoTransactionAction} submit={t.cash.undoSubmit} submitClass="btn-bad btn-lg">
          <input type="hidden" name="id" value={undo.row.id} />
          <NoteField label={t.common.reason} optional={false} autoFocus name="reason" placeholder={t.cash.undoPlaceholder} />
        </SheetForm>
      ) : null}
    </>
  );
}

const TYPES = ["CAR_RENT", "COMPANY_FINE", "TRAFFIC_FINE", "VEHICLE_DAMAGE", "LICENSE_FEE", "CASH_COLLECTED", "BONUS", "ADJUSTMENT"] as const;

/** Rent, a fine, damage, a bonus or a correction: money that changes the account without any cash moving. */
export function ChargeButton({ driverId, className = "btn btn-plain" }: { driverId: string; className?: string }) {
  const { t, locale } = useI18n();
  const [open, setOpen] = useState<{ on: boolean; n: number }>({ on: false, n: 0 });
  const [type, setType] = useState<(typeof TYPES)[number]>("CAR_RENT");
  const [way, setWay] = useState<"debit" | "credit">("debit");
  const [text, setText] = useState("");
  const m = t.money;
  const adds = type === "BONUS" || (type === "ADJUSTMENT" && way === "credit");
  return (
    <>
      <button type="button" className={className} onClick={() => { setText(""); setOpen((x) => ({ on: true, n: x.n + 1 })); }}><ScalesIcon size={20} weight="duotone" />{m.charge}</button>
      {open.n ? (
        <SheetForm key={open.n} open={open.on} onClose={() => setOpen((x) => ({ ...x, on: false }))} title={m.chargeTitle} sub={m.chargeSub} action={chargeAction} submit={m.chargeSubmit}>
          <input type="hidden" name="driverId" value={driverId} />
          <AmountField name="amount" value={text} onChange={setText} />
          <SelectField label={m.chargeType} name="type" value={type} onChange={(e) => setType(e.target.value as typeof type)} options={TYPES.map((k) => ({ value: k, label: t.labels.tx[k] }))} />
          {type === "ADJUSTMENT" ? <Choice name="direction" label={m.directionAsk} value={way} onChange={setWay} options={[{ value: "credit", label: m.directionDriver }, { value: "debit", label: m.directionCompany }]} /> : null}
          <div><Chip tone={adds ? "good" : "bad"}>{adds ? m.getsMore : m.owesMore}</Chip></div>
          <div className="grid grid-cols-2 gap-3">
            <TextField label={t.common.date} name="date" type="date" defaultValue={dayInRiyadh()} />
            <TextField label={m.forMonth} name="period" type="month" defaultValue={dayInRiyadh().slice(0, 7)} hint={undefined} lang={locale} />
          </div>
          <NoteField label={t.common.note} name="description" />
        </SheetForm>
      ) : null}
    </>
  );
}

export const StatementLinks = ({ driverId }: { driverId: string }) => {
  const { t } = useI18n();
  return (
    <div className="flex gap-2">
      <a className="btn btn-plain btn-sm" href={`/print/account/${driverId}`} target="_blank"><PrinterIcon size={18} weight="duotone" />{t.common.print}</a>
      <a className="btn btn-plain btn-sm" href={`/drivers/${driverId}/account.csv`} download title={t.money.download}><DownloadSimpleIcon size={18} weight="duotone" />Excel</a>
    </div>
  );
};

export const PayrollLink = ({ id, children }: { id: string; children: React.ReactNode }) => <Link className="link" href={`/payroll/${id}`}>{children}</Link>;
