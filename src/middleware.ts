import { NextResponse, type NextRequest } from "next/server";

/** Everything needs a signed-in account, except the sign-in page, its drawings and the language switch. */
const OPEN = /^\/(login|lang|scene\/)/;

export function middleware(req: NextRequest) {
  if (OPEN.test(req.nextUrl.pathname) || req.cookies.get("erp_session")?.value) return NextResponse.next();
  return NextResponse.redirect(new URL("/login", req.url));
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg).*)"],
};
