import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { loadComing, loadCosts } from "@/lib/costs/view";
import { dayInRiyadh } from "@/lib/dates";
import { getI18n } from "@/lib/i18n";
import { ComingUp, Costs } from "@/components/costs/list";
import { PlusIcon } from "@/components/icons";
import { QuickButton } from "@/components/quick/provider";
import { Money } from "@/components/riyal";
import { PageHead } from "@/components/ui";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getI18n()).t.costs.title };
}

export default async function CostsPage() {
  const user = await requireUser("money.view");
  const [{ t }, list, coming] = await Promise.all([getI18n(), loadCosts(user), loadComing(user)]);
  const w = t.costs;
  const live = list.filter((c) => c.undone === null);
  const year = live.filter((c) => c.date.startsWith(dayInRiyadh().slice(0, 4)));
  const sum = (v: number[]) => v.reduce((a, x) => a + Math.round(x * 100), 0) / 100;
  const facts: [string, number, string][] = [[w.sumCompany, sum(year.map((c) => c.company)), w.thisYear], [w.sumDriver, sum(year.map((c) => c.driverPart)), w.thisYear], [w.sumLeft, sum(live.map((c) => c.left)), ""]];
  return (
    <>
      <PageHead title={w.title} sub={w.sub}><QuickButton q={{ kind: "cost" }} className="btn btn-primary"><PlusIcon size={18} weight="bold" />{w.add}</QuickButton></PageHead>
      {live.length ? (
        <dl className="card mb-8 grid sm:grid-cols-3 max-sm:divide-y max-sm:divide-line sm:[&>*+*]:border-s sm:[&>*+*]:border-line">
          {facts.map(([l, v, s]) => <div key={l} className="px-5 py-4"><dt className="text-sm text-ink-2">{l}{s ? <span className="text-ink-3"> {s}</span> : null}</dt><dd className="mt-1.5"><Money value={v} whole={Number.isInteger(v)} className="display text-2xl" /></dd></div>)}
        </dl>
      ) : null}
      <ComingUp list={coming} />
      <Costs list={list} canEdit={user.can("money.edit")} />
    </>
  );
}
