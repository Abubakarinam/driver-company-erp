import { initials } from "@/lib/format";

const TINTS = [
  "light-dark(#dfe5ff, #28336b)", "light-dark(#ffe2d2, #5a2f18)", "light-dark(#d3f2e6, #17493a)", "light-dark(#ffecc4, #553f10)",
  "light-dark(#f7dbe6, #562438)", "light-dark(#dcecf5, #1f4252)",
];

/** A photo, or the first letters of the name on a colour that always stays the same for that person. */
export function Avatar({ name, photoId, size = 40, square = false, className = "" }: { name: string; photoId?: string | null; size?: number; square?: boolean; className?: string }) {
  const shape = { width: size, height: size, borderRadius: square ? size * 0.28 : size };
  if (photoId) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={`/files/${photoId}?w=${size > 120 ? 480 : size > 56 ? 240 : 120}`} alt="" loading="lazy" style={shape} className={`shrink-0 bg-sunken object-cover object-top ${className}`} />;
  }
  const n = [...name].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
  return (
    <span aria-hidden style={{ ...shape, background: TINTS[n % TINTS.length], fontSize: size * 0.36 }} className={`inline-grid shrink-0 place-items-center font-[650] ${className}`}>
      {initials(name)}
    </span>
  );
}
