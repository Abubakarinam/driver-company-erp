import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";

export async function GET(req: NextRequest) {
  const jar = await cookies();
  const next = jar.get("lang")?.value === "ar" ? "en" : "ar";
  jar.set("lang", next, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
  const back = req.headers.get("referer") ?? "/";
  return NextResponse.redirect(new URL(back, req.url));
}
