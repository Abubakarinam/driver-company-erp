import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { phaseOf } from "@/lib/draw/riyadh";
import { getI18n } from "@/lib/i18n";
import { riyadhHour } from "@/lib/inbox";
import { Scene } from "@/components/scene";
import { TranslateIcon } from "@/components/icons";
import { Mark } from "@/components/mark";
import { DemoButtons, LoginForm } from "./form";

const CARS = [
  { id: "1", body: "SEDAN", color: "White" }, { id: "2", body: "HATCHBACK", color: "Red" }, { id: "3", body: "SUV", color: "Silver" },
  { id: "4", body: "VAN", color: "White" }, { id: "5", body: "PICKUP", color: "Beige" }, { id: "6", body: "SEDAN", color: "Black" }, { id: "7", body: "MOTORCYCLE", color: "Orange" },
];

export async function generateMetadata() {
  return { title: (await getI18n()).t.login.title };
}

export default async function LoginPage() {
  if (await getCurrentUser()) redirect("/");
  const { t } = await getI18n();
  const demo = process.env.DEMO_MODE === "1"
    ? await db.user.findMany({ where: { active: true }, select: { id: true, name: true, role: true, photoFileId: true }, orderBy: { createdAt: "asc" }, take: 6 })
    : [];

  return (
    <main className="grid min-h-dvh bg-surface lg:grid-cols-[440px_minmax(0,1fr)]">
      <div className="flex flex-col px-10 py-8 max-lg:order-2 max-sm:px-5 max-sm:py-6">
        <div className="flex items-center gap-2.5">
          <Mark size={28} />
          <span className="head flex-1">{t.shell.product}</span>
          <a href="/lang" className="btn btn-quiet btn-sm -me-3"><TranslateIcon />{t.shell.language}</a>
        </div>
        <div className="my-auto py-10 max-lg:my-0 max-lg:py-7">
          <h1 className="display mb-6 text-2xl">{t.login.title}</h1>
          <LoginForm />
          {demo.length ? (
            <div className="mt-8">
              <p className="mb-2 text-sm text-ink-2">{t.login.tryAs}</p>
              <DemoButtons users={demo.map((u) => ({ id: u.id, name: u.name, role: t.labels.role[u.role] }))} />
            </div>
          ) : null}
        </div>
        <p className="text-sm text-ink-3">{demo.length ? t.login.tryNote : process.env.ONLINE_SAMPLE === "1" ? t.login.onlineNote : t.login.forgot}</p>
      </div>
      <Scene phase={phaseOf(riyadhHour())} cars={CARS} mode="arrive" className="scene-login max-lg:h-[168px]" />
    </main>
  );
}
