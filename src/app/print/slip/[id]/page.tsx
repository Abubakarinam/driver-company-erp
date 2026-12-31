import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { loadSlip } from "@/lib/salary/view";
import { Slip } from "@/components/salary/slip";

export const metadata = { title: "Salary slip" };

export default async function SlipPrint({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser("money.view");
  const l = await loadSlip(user, (await params).id);
  if (!l) notFound();
  return <Slip l={l} user={user} />;
}
