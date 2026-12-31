import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { addMonths, currentPeriod } from "@/lib/dates";
import { getI18n } from "@/lib/i18n";
import { loadPapers } from "@/lib/papers";
import { PaperList } from "@/components/docs/list";
import { FilesIcon } from "@/components/icons";
import { QuickButton } from "@/components/quick/provider";
import { PageHead } from "@/components/ui";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getI18n()).t.docs.title };
}

const SHOWS = ["expired", "soon", "missing", "all"] as const;

export default async function DocumentsPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const user = await requireUser();
  const [{ t }, params, papers] = await Promise.all([getI18n(), searchParams, loadPapers(user)]);
  const has = (s: string) => papers.some((p) => p.state === s);
  const show = SHOWS.find((s) => s === params.show) ?? (has("expired") ? "expired" : has("soon") ? "soon" : "all");
  return (
    <>
      <PageHead title={t.docs.title} sub={t.docs.sub}>
        <QuickButton q={{ kind: "addDocument" }} className="btn btn-primary"><FilesIcon size={20} weight="fill" />{t.docs.addTitle}</QuickButton>
      </PageHead>
      <PaperList papers={papers} first={show} months={Array.from({ length: 12 }, (_, i) => addMonths(currentPeriod(), i))} />
    </>
  );
}
