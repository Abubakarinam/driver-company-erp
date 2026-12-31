import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";

/** Switches between English and Arabic, and remembers the choice on the account. */
export async function GET(req: NextRequest) {
  const jar = await cookies();
  const next = jar.get("lang")?.value === "ar" ? "en" : "ar";
  jar.set("lang", next, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
  const user = await getCurrentUser();
  if (user) await db.user.update({ where: { id: user.id }, data: { locale: next } });
  // Only back to a page of this system, whatever address the request names.
  const from = req.headers.get("referer");
  const path = from && new URL(from).host === req.headers.get("host") ? new URL(from).pathname + new URL(from).search : "/";
  return new NextResponse(null, { status: 303, headers: { Location: path } });
}
