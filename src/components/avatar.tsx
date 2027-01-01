import { initials } from "@/lib/format";

/** A photo, or the first letters of the name in grey. */
export function Avatar({ name, photoId, size = 40, square = false, className = "" }: { name: string; photoId?: string | null; size?: number; square?: boolean; className?: string }) {
  const shape = { width: size, height: size, borderRadius: square ? 8 : size };
  if (photoId) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={`/files/${photoId}?w=${size > 120 ? 480 : size > 56 ? 240 : 120}`} alt="" loading="lazy" style={shape} className={`shrink-0 bg-sunken object-cover object-top ${className}`} />;
  }
  return (
    <span aria-hidden style={{ ...shape, fontSize: Math.min(size * 0.34, 24) }} className={`inline-grid shrink-0 place-items-center bg-raised font-medium text-ink-2 shadow-[inset_0_0_0_1px_var(--line)] ${className}`}>
      {initials(name)}
    </span>
  );
}
