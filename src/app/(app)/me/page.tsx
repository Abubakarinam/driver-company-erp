import type { Metadata } from "next";
import { shownEmail } from "@/lib/ago";
import { requireUser } from "@/lib/auth";
import { fmtPhone } from "@/lib/format";
import { getI18n } from "@/lib/i18n";
import { CheckIcon } from "@/components/icons";
import { MeForms } from "@/components/team/me";
import { Chip, PageHead, Section } from "@/components/ui";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getI18n()).t.me.title };
}

export default async function MePage() {
  const user = await requireUser();
  const { t } = await getI18n();
  return (
    <>
      <PageHead title={t.me.title} sub={<Chip tone="brand">{t.labels.role[user.role]}</Chip>} />
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-2">
        <MeForms name={user.name} email={shownEmail(user.email)} phone={user.phone ? fmtPhone(user.phone) : null} photoId={user.photoFileId} />
        <Section title={t.me.myRights}>
          {user.role === "OWNER" ? <p>{t.team.everything}</p> : user.allRights.length ? <ul className="grid gap-2">{user.allRights.map((r) => <li key={r} className="flex items-start gap-2.5"><CheckIcon size={17} weight="bold" className="mt-1 shrink-0 text-good-mark" />{t.team.rights[r]}</li>)}</ul> : <p className="text-ink-2">{t.team.onlyLook}</p>}
        </Section>
      </div>
    </>
  );
}
