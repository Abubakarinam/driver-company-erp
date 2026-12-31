"use client";

import { useState } from "react";
import { askCashAction, giveCashAction } from "@/actions/cash";
import { dayInRiyadh } from "@/lib/dates";
import { fill, fmtPeriod, parseAmount, sar } from "@/lib/format";
import { AmountField, Choice, NoteField, SelectField, SheetForm } from "../form";
import { useI18n } from "../i18n";
import { BankIcon, MoneyIcon } from "../icons";
import { Picker } from "../picker";
import { useOptions } from "./options";

const months = (from: string) =>
  [0, 1, -1].map((k) => {
    const [y, m] = from.split("-").map(Number);
    return new Date(Date.UTC(y, m - 1 + k, 1)).toISOString().slice(0, 7);
  });

/** A manager gives money for the month. It counts once the person confirms it. */
export function GiveCashSheet({ open, onClose, toUserId }: { open: boolean; onClose: () => void; toUserId?: string }) {
  const { t, locale } = useI18n();
  const o = useOptions();
  const [text, setText] = useState("");
  const [to, setTo] = useState(toUserId ?? "");
  const [method, setMethod] = useState<"CASH" | "BANK_TRANSFER">("CASH");
  const value = parseAmount(text);
  // People who already keep petty cash come first, so the usual choice is one press away.
  const people = o ? [...o.people].sort((a, b) => Number(b.holds && b.role === "ACCOUNTANT") - Number(a.holds && a.role === "ACCOUNTANT") || Number(b.holds) - Number(a.holds)) : null;
  const person = people?.find((p) => p.id === to);
  const now = dayInRiyadh().slice(0, 7);

  return (
    <SheetForm
      open={open} onClose={onClose} title={t.cash.give} sub={t.cash.giveSub} action={giveCashAction}
      submit={value && person ? fill(t.cash.giveSubmit, { amount: sar(value, locale), name: person.name }) : t.cash.giveSubmitEmpty}
    >
      <AmountField value={text} onChange={setText} quick={[5000, 10000, 15000, 20000]} />
      <Picker
        name="toUserId" label={t.cash.giveTo} placeholder={t.common.name} value={to} onChange={setTo}
        items={people ? people.map((p) => ({ id: p.id, title: p.name, photoId: p.photoId, sub: `${t.labels.role[p.role]}${p.left ? ` · ${fill(t.cash.form.boxLeft, { amount: sar(p.left, locale) })}` : ""}`, search: `${p.name} ${t.labels.role[p.role]}` })) : null}
      />
      <SelectField label={t.cash.giveMonth} name="period" defaultValue={now} options={months(now).map((p) => ({ value: p, label: fmtPeriod(p, locale) }))} />
      <Choice
        name="method" label={t.cash.how} value={method} onChange={setMethod}
        options={[{ value: "CASH", label: t.labels.method.CASH, icon: MoneyIcon }, { value: "BANK_TRANSFER", label: t.labels.method.BANK_TRANSFER, icon: BankIcon }]}
      />
      <NoteField label={t.cash.giveNote} name="note" />
    </SheetForm>
  );
}

export function AskCashSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t, locale } = useI18n();
  const [text, setText] = useState("");
  const value = parseAmount(text);
  return (
    <SheetForm open={open} onClose={onClose} title={t.cash.ask} sub={t.cash.askSub} action={askCashAction} submit={value ? fill(t.cash.askSubmit, { amount: sar(value, locale) }) : t.cash.askSubmitEmpty}>
      <AmountField value={text} onChange={setText} quick={[1000, 2000, 3000, 5000]} />
      <NoteField label={t.cash.askNote} name="note" />
    </SheetForm>
  );
}
