import { plateParts } from "@/lib/plate";

/** A Saudi number plate: Arabic above, Latin below. The colour of the strip shows how the car is registered. */
const STRIP: Record<string, string> = { PRIVATE: "#ffffff", TRANSPORT: "#f7c21c", COMMERCIAL: "#4f8fd9", DIPLOMATIC: "#3f9a5c" };

export function plateStrip(registrationType: string | null | undefined): string {
  const r = (registrationType ?? "").toLowerCase();
  if (/public|taxi|عام|أجرة/.test(r)) return STRIP.TRANSPORT;
  if (/transport|commerc|نقل|تجاري/.test(r)) return STRIP.COMMERCIAL;
  if (/diplom|دبلوم/.test(r)) return STRIP.DIPLOMATIC;
  return STRIP.PRIVATE;
}

export function Plate({ plate, registrationType, width = 118, className = "" }: { plate: string; registrationType?: string | null; width?: number; className?: string }) {
  const p = plateParts(plate);
  const h = width * 0.5;
  return (
    <svg viewBox="0 0 200 100" width={width} height={h} role="img" aria-label={plate} className={`shrink-0 ${className}`} style={{ direction: "ltr" }}>
      <rect x="1.5" y="1.5" width="197" height="97" rx="11" fill="#fdfdfb" stroke="#1b1d21" strokeWidth="3" />
      {p ? (
        <g fill="#15171b" fontFamily="var(--font-sans)">
          <path d="M3 50H168M88 3V97M168 3V97" stroke="#1b1d21" strokeWidth="2.6" />
          <g textAnchor="middle" fontWeight="650">
            <text x="45.5" y="38" fontSize="33">{p.arabicDigits}</text>
            <text x="128" y="37" fontSize="29" direction="rtl">{p.arabicLetters}</text>
            <text x="45.5" y="86" fontSize="36" style={{ fontStretch: "84%" }}>{p.digits}</text>
            <text x="128" y="86" fontSize="35" style={{ fontStretch: "84%" }}>{p.letters}</text>
          </g>
          <path d="M169.4 3H188a9 9 0 0 1 9 9v76a9 9 0 0 1-9 9h-18.6z" fill={plateStrip(registrationType)} />
          <g fill="#15171b" fontWeight="700" textAnchor="middle" fontSize="14">
            <text x="183" y="24">K</text>
            <text x="183" y="42">S</text>
            <text x="183" y="60">A</text>
          </g>
          <circle cx="183" cy="80" r="5.4" fill="#15171b" />
        </g>
      ) : (
        <text x="100" y="62" textAnchor="middle" fontSize={plate.length > 10 ? 26 : 34} fontWeight="680" fill="#15171b" fontFamily="var(--font-sans)" style={{ fontStretch: "88%" }}>{plate}</text>
      )}
    </svg>
  );
}

/** The same plate for lists, small enough for a line of text. */
export function PlateTag({ plate, className = "" }: { plate: string; className?: string }) {
  const p = plateParts(plate);
  return <span className={`plate ${className}`} aria-label={plate} role="img">{p ? <><span aria-hidden>{p.digits}</span><span aria-hidden>{p.letters}</span></> : <span aria-hidden>{plate}</span>}</span>;
}

/** A Driver Number is written like a plate: the number, and its check digit apart. */
export function NumberTag({ number, className = "" }: { number: string; className?: string }) {
  const [main, check] = number.split("-");
  return <span className={`plate ${className}`} aria-label={number} role="img"><span aria-hidden>{main}</span>{check ? <span aria-hidden>{check}</span> : null}</span>;
}
