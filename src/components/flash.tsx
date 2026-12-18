import { Notice } from "./ui";

/** Shows ?ok= and ?error= messages that server actions redirect back with. */
export function Flash({ ok, error }: { ok?: string; error?: string }) {
  if (!ok && !error) return null;
  return <div className="mb-4">{error ? <Notice tone="red">{error}</Notice> : <Notice tone="emerald">{ok}</Notice>}</div>;
}
