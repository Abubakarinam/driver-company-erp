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
    <Scene phase={phaseOf(riyadhHour())} cars={CARS} mode="drive" className="scene-login min-h-dvh">
      <div className="relative z-10 mx-auto grid min-h-dvh max-w-[1500px] content-start gap-x-16 px-[clamp(16px,5vw,84px)] py-6 lg:grid-cols-[430px_1fr] lg:content-center">
        <h1 className="display max-w-[13ch] self-start text-[clamp(30px,4.4vw,66px)] text-white max-lg:mt-2 max-lg:mb-6 lg:order-2 lg:mt-1">{t.login.welcome}</h1>
        <div className="rounded-[34px] bg-surface p-9 shadow-float max-sm:p-6 lg:order-1">
          <div className="mb-7 flex items-center gap-3">
            <Mark size={46} />
            <span className="head flex-1 text-[17px] leading-tight">{t.shell.product}</span>
            <a href="/lang" className="btn btn-quiet btn-sm -me-2"><TranslateIcon size={18} weight="bold" />{t.shell.language}</a>
          </div>
          <h2 className="display mb-5 text-[32px]">{t.login.title}</h2>
          <LoginForm />
          {demo.length ? (
            <div className="mt-6 border-t border-line pt-5">
              <p className="head mb-3 text-[16px]">{t.login.tryAs}</p>
              <DemoButtons users={demo.map((u) => ({ id: u.id, name: u.name, role: t.labels.role[u.role] }))} />
              <p className="mt-3 text-[13.5px] text-ink-3">{t.login.tryNote}</p>
            </div>
          ) : <p className="mt-5 text-[13.5px] text-ink-3">{process.env.ONLINE_SAMPLE === "1" ? t.login.onlineNote : t.login.forgot}</p>}
        </div>
      </div>
    </Scene>
  );
}
