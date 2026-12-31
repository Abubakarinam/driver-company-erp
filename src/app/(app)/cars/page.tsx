import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { loadCar, loadCars } from "@/lib/cars/view";
import { plural } from "@/lib/format";
import { getI18n } from "@/lib/i18n";
import { loadLists } from "@/lib/lists-db";
import { CarDetail } from "@/components/cars/detail";
import { CarList } from "@/components/cars/list";
import { CarProfileIcon, KeyIcon, PlusIcon } from "@/components/icons";
import { QuickButton } from "@/components/quick/provider";
import { Empty, PageHead } from "@/components/ui";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getI18n()).t.cars.title };
}

/** One page for all cars: the list on one side, the chosen car on the other. */
export default async function CarsPage({ searchParams }: { searchParams: Promise<{ car?: string }> }) {
  const user = await requireUser();
  const [{ t, locale }, { car: asked }, cars] = await Promise.all([getI18n(), searchParams, loadCars(user)]);
  const id = cars.find((c) => c.id === asked)?.id ?? cars.find((c) => c.driver)?.id ?? cars[0]?.id ?? null;
  const car = id ? await loadCar(user, id) : null;
  const chosen = Boolean(asked && car?.id === asked);
  const mine = cars.filter((c) => c.status !== "SOLD").length;
  const add = <QuickButton q={{ kind: "newCar" }} className="btn btn-plain"><PlusIcon size={18} weight="bold" />{t.cars.new}</QuickButton>;
  return (
    <>
      <div className={chosen ? "max-lg:hidden" : ""}>
        <PageHead title={t.cars.title} sub={cars.length ? plural(t.cars.count, mine, locale) : undefined}>
          {add}
          <QuickButton q={{ kind: "giveCar" }} className="btn btn-primary"><KeyIcon size={20} weight="fill" />{t.shell.actions.giveCar}</QuickButton>
        </PageHead>
      </div>
      {car ? (
        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[352px_minmax(0,1fr)]">
          <div className={`lg:sticky lg:top-[92px] ${chosen ? "max-lg:hidden" : ""}`}><CarList cars={cars} now={car.id} /></div>
          <div className={chosen ? "" : "max-lg:hidden"}><CarDetail key={car.id} car={car} own={(await loadLists(user.organizationId)).CAR_FIELD.filter((x) => x.on)} /></div>
        </div>
      ) : <div className="card"><Empty icon={CarProfileIcon} title={t.cars.empty} text={t.cars.emptyText}>{add}</Empty></div>}
    </>
  );
}
