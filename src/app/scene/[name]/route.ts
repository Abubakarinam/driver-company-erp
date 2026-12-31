import { drawStrip, LAYERS, PHASES, type Layer, type Phase } from "@/lib/draw/riyadh";

export const dynamic = "force-static";
export const dynamicParams = false;

export const generateStaticParams = () => PHASES.flatMap((p) => LAYERS.map((l) => ({ name: `${p}-${l}.svg` })));

/** The drawings behind the greeting. Made once when the system is built. */
export async function GET(_req: Request, { params }: { params: Promise<{ name: string }> }) {
  const [phase, layer] = (await params).name.replace(".svg", "").split("-");
  return new Response(drawStrip(phase as Phase, layer as Layer), {
    headers: { "Content-Type": "image/svg+xml", "Cache-Control": "public, max-age=604800" },
  });
}
