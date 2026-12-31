import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { readStoredFile, readThumbnail } from "@/lib/storage";

const WIDTHS = [120, 240, 480, 960, 1600];

/** Photos and documents, only for signed-in people of the same company. `?w=` gives a small copy, `?download=1` saves the file. */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return new NextResponse("Unauthorized", { status: 401 });
  const { id } = await params;
  const file = await db.fileAsset.findFirst({ where: { id, organizationId: user.organizationId } });
  if (!file) return new NextResponse("Not found", { status: 404 });

  // A file never changes after it was stored, so the browser may keep it.
  const headers: Record<string, string> = { "Cache-Control": "private, max-age=2592000, immutable", "X-Content-Type-Options": "nosniff" };
  const w = Number(req.nextUrl.searchParams.get("w"));
  if (w && file.mimeType.startsWith("image/")) {
    const small = await readThumbnail(file.storageKey, WIDTHS.find((x) => x >= w) ?? 1600);
    if (small) return new NextResponse(new Uint8Array(small.bytes), { headers: { ...headers, "Content-Type": small.mime } });
  }
  const bytes = await readStoredFile(file.storageKey).catch(() => null);
  if (!bytes) return new NextResponse("Not found", { status: 404 });
  const name = encodeURIComponent(file.originalName.split("/").pop() ?? "file");
  return new NextResponse(new Uint8Array(bytes), {
    headers: { ...headers, "Content-Type": file.mimeType, "Content-Disposition": `${req.nextUrl.searchParams.has("download") ? "attachment" : "inline"}; filename*=UTF-8''${name}` },
  });
}
