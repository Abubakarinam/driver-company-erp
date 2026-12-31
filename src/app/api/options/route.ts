import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { loadOptions } from "@/lib/options";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return new NextResponse(null, { status: 401 });
  return NextResponse.json(await loadOptions(user), { headers: { "Cache-Control": "private, no-store" } });
}
