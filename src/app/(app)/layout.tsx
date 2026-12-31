import { brandHex } from "@/lib/brand";
import { requireUser } from "@/lib/auth";
import { getI18n } from "@/lib/i18n";
import { loadInbox } from "@/lib/inbox";
import { Shell } from "@/components/shell/shell";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const [{ t }, inbox] = await Promise.all([getI18n(), loadInbox(user)]);
  const count = (kinds: string[]) => inbox.filter((x) => kinds.includes(x.kind)).length || undefined;
  const papers = inbox.find((x) => x.kind === "papers");
  return (
    <>
      <style>{`:root{--brand:${brandHex(user.organization.brand)}}`}</style>
      <Shell
        org={{ name: user.organization.name, logoId: user.organization.logoFileId }}
        user={{ name: user.name, role: t.labels.role[user.role], photoId: user.photoFileId }}
        rights={user.allRights}
        inbox={inbox}
        counts={{ cash: count(["confirm", "request", "rejected", "counted", "late"]), payroll: count(["payroll"]), documents: papers?.kind === "papers" ? papers.count : undefined }}
      >
        {children}
      </Shell>
    </>
  );
}
