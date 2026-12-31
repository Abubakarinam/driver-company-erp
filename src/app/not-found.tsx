import Link from "next/link";
import { getI18n } from "@/lib/i18n";
import { Mark } from "@/components/mark";

export default async function NotFound() {
  const { t } = await getI18n();
  return (
    <main className="grid min-h-dvh place-items-center content-center gap-2 p-6 text-center">
      <Mark size={64} />
      <h1 className="display mt-5 text-[30px]">{t.shell.notFound}</h1>
      <p className="text-ink-2">{t.shell.notFoundText}</p>
      <Link href="/" className="btn btn-primary btn-lg mt-5">{t.shell.nav.home}</Link>
    </main>
  );
}
