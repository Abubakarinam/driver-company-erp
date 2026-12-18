"use server";

import { redirect } from "next/navigation";
import { MONEY_ROLES } from "@/lib/auth";
import { actorFor, attempt, str } from "@/lib/actions";
import { cancelPayrollRun, importHungerStationReport, linkRiderAndRecalculate, postPayrollRun, recalculatePayrollRun } from "@/lib/payroll/service";

export async function importReportAction(fd: FormData) {
  const { actor } = await actorFor(MONEY_ROLES);
  let runId = "";
  try {
    const file = fd.get("file");
    if (!(file instanceof File) || file.size === 0) throw new Error("Choose the HungerStation Excel file");
    if (!/\.xlsx$/i.test(file.name)) throw new Error("The file must be an .xlsx Excel file");
    const run = await importHungerStationReport(actor, {
      companyId: str(fd, "companyId"),
      fileName: file.name,
      bytes: Buffer.from(await file.arrayBuffer()),
      periodOverride: str(fd, "period") || undefined,
    });
    runId = run.id;
  } catch (e) {
    redirect(`/payroll?error=${encodeURIComponent(e instanceof Error ? e.message : "Import failed")}`);
  }
  redirect(`/payroll/${runId}?ok=${encodeURIComponent("Report imported as a draft. Nothing is posted until you approve it.")}`);
}

export async function linkRiderAction(fd: FormData) {
  const { actor } = await actorFor(MONEY_ROLES);
  const runId = str(fd, "runId");
  await attempt(`/payroll/${runId}`, () => linkRiderAndRecalculate(actor, { runId, externalId: str(fd, "externalId"), driverId: str(fd, "driverId") }), "Linked and recalculated");
}

export async function recalculateAction(fd: FormData) {
  const { actor } = await actorFor(MONEY_ROLES);
  const runId = str(fd, "runId");
  await attempt(`/payroll/${runId}`, () => recalculatePayrollRun(actor, runId), "Recalculated");
}

export async function postRunAction(fd: FormData) {
  const { actor } = await actorFor(MONEY_ROLES);
  const runId = str(fd, "runId");
  await attempt(`/payroll/${runId}`, () => postPayrollRun(actor, runId), "Posted to driver balances");
}

export async function cancelRunAction(fd: FormData) {
  const { actor } = await actorFor(MONEY_ROLES);
  const runId = str(fd, "runId");
  if (str(fd, "confirm") !== "CANCEL") redirect(`/payroll/${runId}?error=${encodeURIComponent("Type CANCEL to confirm")}`);
  await attempt(`/payroll/${runId}`, () => cancelPayrollRun(actor, runId), "Run cancelled");
}
