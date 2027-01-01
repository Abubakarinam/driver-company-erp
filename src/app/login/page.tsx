import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { getI18n } from "@/lib/i18n";
import { TranslateIcon } from "@/components/icons";
import { Mark } from "@/components/mark";
import { DemoButtons, LoginForm } from "./form";
/** Riyadh at night. From Unsplash (photo 1663900108404-a05e8bf82cda), free to use under the Unsplash licence. */
import riyadh from "./riyadh.webp";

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
    <main className="relative grid min-h-dvh bg-surface lg:grid-cols-[minmax(440px,0.72fr)_minmax(0,1fr)] max-lg:content-start">
      <div className="flex flex-col px-10 py-8 max-lg:order-2 max-sm:px-5 max-sm:py-6">
        <div className="flex items-center gap-2.5">
          <Mark size={28} />
          <span className="head flex-1">{t.shell.product}</span>
          <a href="/lang" className="btn btn-quiet btn-sm -me-3"><TranslateIcon />{t.shell.language}</a>
        </div>
        <div className="my-auto w-full max-w-[360px] self-center py-10 max-lg:my-0 max-lg:max-w-none max-lg:py-7">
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
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={riyadh.src} alt="" width={riyadh.width} height={riyadh.height} className="size-full bg-[#1b2230] object-cover max-lg:h-40 lg:absolute lg:inset-0 lg:col-start-2 lg:h-full" />
    </main>
  );
}
