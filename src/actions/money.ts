"use server";

import { opt, run, str, type Result } from "@/lib/actions";
import { db } from "@/lib/db";
import { UserError } from "@/lib/errors";
import { reverseTransaction } from "@/lib/ledger";

/** Undoes one entry on a driver's account. Cash from the box is undone in the box, so both sides stay equal. */
export async function undoTransactionAction(fd: FormData): Promise<Result> {
  return run("money.edit", async (c) => {
    await db.$transaction(async (tx) => {
      const linked = await tx.cashEntry.findFirst({ where: { transactionId: str(fd, "id"), organizationId: c.actor.organizationId } });
      if (linked) throw new UserError("cashEntryReverse");
      const t = await tx.driverTransaction.findFirst({ where: { id: str(fd, "id"), company: { organizationId: c.actor.organizationId } } });
      if (!t) throw new UserError("entryNotFound");
      if (t.loanId && (await tx.driverCost.count({ where: { loanId: t.loanId, voidedAt: null } })) && t.type === "LOAN_DISBURSEMENT") throw new UserError("costReverse");
      const reason = opt(fd, "reason");
      if (!reason) throw new UserError("reasonRequired");
      await reverseTransaction(tx, c.actor, t.id, reason);
      // A loan part taken from pay is written on both accounts, so both sides are undone together.
      if (t.type === "LOAN_REPAYMENT" && t.method === "DEDUCTION" && !t.payrollLineId) {
        const twin = await tx.driverTransaction.findFirst({
          where: { loanId: t.loanId, type: "LOAN_REPAYMENT", method: "DEDUCTION", account: t.account === "LOAN" ? "CURRENT" : "LOAN", date: t.date, amount: t.amount.neg(), reversedBy: null },
        });
        if (twin) await reverseTransaction(tx, c.actor, twin.id, reason);
      }
    });
    return { message: c.t.money.done.undone };
  });
}
