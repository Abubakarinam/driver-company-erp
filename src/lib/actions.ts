import "server-only";
import { redirect } from "next/navigation";
import type { UserRole } from "@prisma/client";
import { requireUser } from "./auth";

export async function actorFor(roles?: UserRole[]) {
  const user = await requireUser(roles);
  return { user, actor: { organizationId: user.organizationId, userId: user.id } };
}

export const str = (fd: FormData, k: string) => {
  const v = fd.get(k);
  return typeof v === "string" ? v.trim() : "";
};
export const opt = (fd: FormData, k: string) => str(fd, k) || null;
export const optDate = (fd: FormData, k: string) => {
  const v = str(fd, k);
  return v ? new Date(`${v}T00:00:00.000Z`) : null;
};

/** Runs an action and turns errors into a message on the page instead of a crash. */
export async function attempt(back: string, fn: () => Promise<unknown>, ok?: string): Promise<never> {
  let target = back;
  try {
    await fn();
    if (ok) target = `${back}${back.includes("?") ? "&" : "?"}ok=${encodeURIComponent(ok)}`;
  } catch (e) {
    if (e && typeof e === "object" && "digest" in e && String((e as { digest: string }).digest).startsWith("NEXT_REDIRECT")) throw e;
    const msg = e instanceof Error ? e.message : "Something went wrong";
    target = `${back}${back.includes("?") ? "&" : "?"}error=${encodeURIComponent(msg)}`;
  }
  redirect(target);
}
