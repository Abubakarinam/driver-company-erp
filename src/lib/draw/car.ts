/**
 * Side view of a car, drawn in its own paint colour. Plain SVG text, so the same drawing works
 * on a page, in a printed sheet and in the sample data script.
 */
export type BodyType = "SEDAN" | "HATCHBACK" | "SUV" | "VAN" | "PICKUP" | "MOTORCYCLE";
export const BODY_TYPES: BodyType[] = ["SEDAN", "HATCHBACK", "SUV", "VAN", "PICKUP", "MOTORCYCLE"];

/** Paint names offered in the form, with the colour used in drawings. */
export const PAINTS: { name: string; hex: string }[] = [
  { name: "White", hex: "#F3F4F6" },
  { name: "Silver", hex: "#C2C7CE" },
  { name: "Grey", hex: "#7B818A" },
  { name: "Black", hex: "#24272C" },
  { name: "Red", hex: "#B7212C" },
  { name: "Blue", hex: "#1F4FA0" },
  { name: "Beige", hex: "#D8C8A6" },
  { name: "Brown", hex: "#6A4A35" },
  { name: "Green", hex: "#2F6B4F" },
  { name: "Yellow", hex: "#F2B91D" },
  { name: "Orange", hex: "#DD6B20" },
];

/** Finds the paint for a colour typed by hand ("dark grey", "أبيض"). Unknown colours are drawn silver. */
export function paintHex(color: string | null | undefined): string {
  const c = (color ?? "").trim().toLowerCase();
  if (!c) return "#C2C7CE";
  const arabic: [RegExp, string][] = [
    [/أبيض|ابيض/, "White"], [/فضي/, "Silver"], [/رمادي|رصاصي/, "Grey"], [/أسود|اسود/, "Black"], [/أحمر|احمر/, "Red"],
    [/أزرق|ازرق/, "Blue"], [/بيج/, "Beige"], [/بني/, "Brown"], [/أخضر|اخضر/, "Green"], [/أصفر|اصفر/, "Yellow"], [/برتقالي/, "Orange"],
  ];
  const name = arabic.find(([re]) => re.test(c))?.[1].toLowerCase() ?? c.replace("gray", "grey");
  return PAINTS.find((p) => name.includes(p.name.toLowerCase()))?.hex ?? "#C2C7CE";
}

/** Lighter (0..1) or darker (0..-1) version of a colour. */
export function shade(hex: string, by: number): string {
  const n = Number.parseInt(hex.slice(1), 16);
  const target = by < 0 ? 0 : 255;
  const p = Math.abs(by);
  const f = (c: number) => Math.round(c + (target - c) * p);
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

interface Shape {
  w: number;
  h: number;
  axle: number;
  /** Radius of the tyre. */
  r: number;
  wheels: [number, number];
  /** Where the dark sill begins. */
  sill: number;
  body: string;
  glass: string[];
  pillars: string;
  lines: string;
  handles: [number, number][];
  head: string;
  tail: string;
  mirror: string;
  /** The shoulder line, from the tail light to the head light. */
  crease: string;
  /** Dark plastic around the wheels, as on off-road cars. */
  rough?: boolean;
  rail?: string;
}

const SHAPES: Record<Exclude<BodyType, "MOTORCYCLE">, Shape> = {
  SEDAN: {
    w: 241, h: 89, axle: 67.5, r: 18.4, wheels: [50, 189], sill: 72,
    body: "M30.2 76 L14 76 C9.4 76 7.4 74 7.2 70 L6.6 58 C6.4 53.6 7.2 50 8.8 46 L11.6 39.4 C12.6 37 14.2 36 17 35.6 L40 33.2 C54 25.2 70 17.4 86 14.6 C101 12.2 120 12 133 14.2 C148 17 163 27.4 176 37 C194 39.2 212 42.8 223 47.4 C230 50.6 233.8 55 234.6 60.6 L235.2 68.6 C235.4 73.2 233.6 76 229 76 L208.8 76 A21.5 21.5 0 0 0 169.2 76 L69.8 76 A21.5 21.5 0 0 0 30.2 76Z",
    glass: ["M55 33.4 C66 26 78 20.4 90 18.4 C104 16.4 120 16.4 131 18.2 C143 20.4 155 28.4 165 36.8 L120 35.8 L60 34.9 C55.4 34.8 53.6 34.4 55 33.4Z"],
    pillars: "M116.6 16V37 M76.5 34.8L82 18",
    lines: "M117.4 36V73 M73 35.4C70.6 43 73 50 70.4 57 M163.4 37.4C165.4 48 163.6 61 160 72.6",
    handles: [[79, 42.6], [121.6, 43.2]],
    head: "M233.2 56 C227 51.6 217 49 206 48 C211 52 222 55.4 234 58.4Z",
    tail: "M8.6 46.8 C14 44.6 22 43.4 31 43.2 L28.6 46.8 C20 47.2 13 48.6 7.2 51Z",
    mirror: "M155 37.8 C154 33.8 157 31.8 162 32.4 L165.4 35.8 C164.4 38.4 159 39.2 155 37.8Z",
    crease: "M10 44.6 C60 40.4 150 41.6 229 53.4",
  },
  HATCHBACK: {
    w: 208, h: 89, axle: 67.5, r: 18, wheels: [40, 162], sill: 72,
    body: "M20.4 76 L12 76 C8.6 76 7 74 6.8 70 L6.4 56 C6.4 50 7.4 45 10 39 C14 30 20 21 28 16.6 C33 14 44 12.6 60 12.2 C80 11.8 96 12.4 106 14.4 C120 17.4 134 27.6 145 37.4 C162 39.6 180 43.4 190.6 48.4 C197 51.6 200.4 56 201 62 L201.4 69 C201.6 73.6 200 76 196 76 L181.6 76 A21.3 21.3 0 0 0 142.4 76 L59.6 76 A21.3 21.3 0 0 0 20.4 76Z",
    glass: ["M25.4 34.8 C28.4 27.4 32.4 21.4 37.4 18.8 C46 16.4 80 15.8 102 18 C114 20.2 126 28.8 135 37.2 L92 36.4 L30 36 C26 36 24.6 36 25.4 34.8Z"],
    pillars: "M88.6 15.4V37 M44 36.4L49.4 16",
    lines: "M89.4 36.6V73 M42 36.6C39 45 44 52 52 57.6 M133.6 37.6C136 48 135 60 131.6 72.6",
    handles: [[53, 43.4], [94, 43.8]],
    head: "M199.8 57.4 C194 53 185 50.4 175 49.4 C180 53.4 189 56.8 200.8 59.8Z",
    tail: "M9.2 41.4 C12 39.6 17 39 22 39.2 C22.6 41.4 21.6 43.2 19 43.8 C14 44.6 12.6 47.4 12.2 52.6 L6.6 52.8 C6.8 48.4 7.6 44.8 9.2 41.4Z",
    mirror: "M126 38 C125 34 128 32 133 32.6 L136.4 36 C135.4 38.6 130 39.4 126 38Z",
    crease: "M12 46.4 C60 42 130 43 197 54.6",
  },
  SUV: {
    w: 236, h: 99, axle: 74.5, r: 20.4, wheels: [46, 184], sill: 76, rough: true, rail: "M44 9.3H112",
    body: "M23.7 82 L13 82 C9 82 7.2 80 7 76 L6.4 58 C6.2 50 7.4 43 9.6 37 C13 27 19 17.6 27 13.6 C34 11 50 10 74 9.8 C100 9.6 120 10 130 12 C143 15 156 26.6 167 37.4 C184 39.4 204 43.4 216 48.6 C224 52.4 228.6 57.4 229.4 64 L230 74 C230.2 79.6 228.4 82 224 82 L206.3 82 A23.5 23.5 0 0 0 161.7 82 L68.3 82 A23.5 23.5 0 0 0 23.7 82Z",
    glass: ["M24 35 C27 27 31 20 36.6 17 C50 14.2 100 13.8 126 16 C137 18.4 148 28 156.6 37.2 L104 36.6 L30 36.4 C25 36.4 23.4 36.4 24 35Z"],
    pillars: "M101.6 13V38 M55 37L59.6 13.6",
    lines: "M102.4 37V78 M53.4 37C50.6 46 56 54 64 60 M155 37.6C157.6 50 156.4 64 153 78",
    handles: [[64, 44.4], [107, 44.8]],
    head: "M227.6 58 C221 53.4 211 50.6 200 49.6 C205 54 216 57.8 229 61Z",
    tail: "M8.6 41 C12 39 17 38.6 22 38.8 C22.8 41.2 21.6 43 19 43.6 C14.4 44.6 13 48 12.6 55 L6.4 55.2 C6.4 50 7 45 8.6 41Z",
    mirror: "M147.4 38.4 C146.4 34 149.6 31.8 154.8 32.4 L158.4 36 C157.4 39 151.6 39.8 147.4 38.4Z",
    crease: "M12 47.4 C60 43.4 150 43.8 224 55",
  },
  VAN: {
    w: 249, h: 97, axle: 75, r: 18.6, wheels: [48, 200], sill: 77,
    body: "M27.9 81 L12 81 C8 81 6.4 79 6.4 75 L6 24 C6 13 10 7.6 20 6.8 C60 5.4 120 5.2 146 6.6 C160 7.6 172 15 183 27 L197 42.4 C212 44.8 226 48.4 233 52.6 C239 56.4 241.6 61.6 242 68 L242.4 75 C242.4 79.4 240.6 81 237 81 L220.1 81 A21.4 21.4 0 0 0 179.9 81 L68.1 81 A21.4 21.4 0 0 0 27.9 81Z",
    glass: ["M134 12.8 L150 13.4 C160 14.6 169 21 177 30 L186.6 41.2 L134 40.4Z", "M23 13.6 L128 12.6 V40 L21 39.4 C17.6 39.4 16.4 37.6 16.4 34.6 L17 20 C17.2 15.6 19 13.8 23 13.6Z"],
    pillars: "M75 12V41",
    lines: "M131 11V77 M73.6 41V60 M184 42C187 52 185 64 180 72 M22 49.6H128",
    handles: [[135.6, 47.4], [118, 53.6]],
    head: "M239.8 62 C233 56.8 223 53.4 211 52 C217 57 227 61.6 241 65.2Z",
    tail: "M6.2 42 H11.6 C12.6 42 13 42.6 13 43.6 V58.6 C13 59.6 12.6 60 11.6 60 H6.3Z",
    mirror: "M176 43 C175 37 178 34.6 183.6 35.2 L187.4 39.6 C186.4 43.4 180.4 44.6 176 43Z",
    crease: "M13 55 C80 53 170 53.4 234 60.4",
  },
  PICKUP: {
    w: 261, h: 97, axle: 73.6, r: 20.4, wheels: [52, 212], sill: 75, rough: true,
    body: "M28.4 79 L12 79 C8.4 79 6.8 77 6.6 73 L6 45 C6 41.6 7.4 40 11 40 L92 39.4 C95 30 99 19.6 106 15.2 C116 12.6 142 12.2 154 14.2 C166 17 178 28 187 38.8 C206 40.8 228 44.6 241 50 C249 53.6 253.4 59 254 66 L254.6 72 C254.6 77 253 79 249 79 L235.6 79 A24.1 24.1 0 0 0 188.4 79 L75.6 79 A24.1 24.1 0 0 0 28.4 79Z",
    glass: ["M102.8 37.4 C104.4 29.4 107.6 21.8 111.6 18.8 C122 17 140 17 150 18.6 C159 21 168 29.4 175.6 38.2 L104 38 C102.6 38 102.4 38.2 102.8 37.4Z"],
    pillars: "M137.6 15.6V39",
    lines: "M95 40V76 M138.4 38.4V75 M176.6 39.2C179 51 177 63 173 74",
    handles: [[101, 46], [143, 46]],
    head: "M252.4 60 C245 55 235 52 223 51 C229 56 240 60 253.8 63.4Z",
    tail: "M6.1 46 H12.4 C13.4 46 13.8 46.6 13.8 47.6 V60.6 C13.8 61.6 13.4 62 12.4 62 H6.4Z",
    mirror: "M166 39.6 C165 35 168.4 32.8 173.8 33.4 L177.4 37.2 C176.4 40.4 170.4 41.2 166 39.6Z",
    crease: "M12 51 C80 48.4 170 48.4 247 57.4",
  },
};

/** A tyre, a dark rim with the brake behind it, and five double spokes. */
function wheel(cx: number, cy: number, r: number, spin: boolean): string {
  const f = (n: number) => +n.toFixed(2);
  const R = r * 0.73;
  const spokes = [0, 72, 144, 216, 288]
    .map((a) => `<path transform="rotate(${a} ${cx} ${cy})" d="${[-1, 1].map((k) => `M${f(cx + k * 0.7)} ${f(cy - 2)}L${f(cx + k * r * 0.13)} ${f(cy - R + 0.3)}L${f(cx + k * r * 0.27)} ${f(cy - R * 0.955)}L${f(cx + k * 2.5)} ${f(cy - 1.2)}Z`).join("")}" fill="#DDE1E7"/>`)
    .join("");
  return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="#141518"/><circle cx="${cx}" cy="${cy}" r="${f(r * 0.87)}" fill="none" stroke="#2A2D33" stroke-width=".7"/>` +
    `<circle cx="${cx}" cy="${cy}" r="${f(R)}" fill="#25282E"/><circle cx="${cx}" cy="${cy}" r="${f(r * 0.46)}" fill="#70777F"/><circle cx="${cx}" cy="${cy}" r="${f(r * 0.4)}" fill="#5A6068"/>` +
    `<g${spin ? ` class="spin" style="transform-origin:${cx}px ${cy}px"` : ""}>${spokes}</g>` +
    `<circle cx="${cx}" cy="${cy}" r="${f(R)}" fill="none" stroke="#C4C9D1" stroke-width="1.1"/><circle cx="${cx}" cy="${cy}" r="2.9" fill="#C4C9D1"/><circle cx="${cx}" cy="${cy}" r="1.3" fill="#4A4F57"/>`;
}

function motorcycle(hex: string, id: string, spin: boolean): string {
  const d = shade(hex, -0.3);
  const l = shade(hex, 0.45);
  const thin = (cx: number, cy: number) =>
    `<circle cx="${cx}" cy="${cy}" r="19" fill="none" stroke="#17191D" stroke-width="5"/><circle cx="${cx}" cy="${cy}" r="15.6" fill="none" stroke="#C9CED6" stroke-width="1.6"/>` +
    `<g${spin ? ` class="spin" style="transform-origin:${cx}px ${cy}px"` : ""}>${[0, 60, 120].map((a) => `<path transform="rotate(${a} ${cx} ${cy})" d="M${cx} ${cy - 15}V${cy + 15}" stroke="#AEB5BF" stroke-width="1.6"/>`).join("")}</g>` +
    `<circle cx="${cx}" cy="${cy}" r="5" fill="#5B626D" stroke="#DDE1E6"/>`;
  return `<defs><linearGradient id="${id}g" x1="0" y1="0" x2="0" y2="1"><stop stop-color="${l}"/><stop offset=".45" stop-color="${hex}"/><stop offset="1" stop-color="${d}"/></linearGradient></defs>` +
    `<ellipse cx="84" cy="98" rx="70" ry="3.4" opacity=".2"/>${thin(30, 78)}${thin(138, 78)}` +
    `<path d="M30 78L62 66L70 46M138 78L118 34" stroke="#3A3F48" stroke-width="5" stroke-linecap="round" fill="none"/>` +
    `<path d="M58 62H96L104 74C100 84 70 86 62 80Z" fill="#3A3F48"/><circle cx="78" cy="73" r="9" fill="#6B727D"/><circle cx="78" cy="73" r="5" fill="#A8AFB9"/>` +
    `<path d="M36 82H72" stroke="#A8AFB9" stroke-width="4" stroke-linecap="round"/>` +
    `<path d="M76 46C82 36 100 33 112 38C116 42 114 52 106 58C96 62 82 60 74 56Z" fill="url(#${id}g)"/>` +
    `<path d="M40 48C48 42 66 43 78 47L74 56C62 57 48 56 38 54Z" fill="#1E2126"/>` +
    `<path d="M108 58C116 56 126 60 130 66C126 62 116 62 110 66Z" fill="${hex}"/><path d="M120 62C128 54 146 54 154 64C146 60 130 60 124 68Z" fill="url(#${id}g)"/>` +
    `<path d="M110 24C114 22 118 26 120 34" stroke="#17191D" stroke-width="3.4" stroke-linecap="round" fill="none"/><path d="M116 34C124 32 128 36 128 42C124 46 118 46 114 42Z" fill="#F4F8FF" stroke="#8D97A3" stroke-width=".8"/>` +
    `<path d="M4 22H40C43 22 45 24 45 27V46C45 49 43 51 40 51H8C5 51 3 49 3 46V24Z" fill="${shade(hex, -0.12)}"/><path d="M4 22H40C43 22 45 24 45 27V29H3V24Z" fill="${l}" opacity=".6"/><path d="M12 36H34" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".85"/>`;
}

export interface CarDrawing {
  width: number;
  height: number;
  svg: string;
}

/** `id` must be unique on the page; it names the gradients. The car faces right. */
export function drawCar(body: string, hex: string, id: string, { spin = false, shadow = true } = {}): CarDrawing {
  if (body === "MOTORCYCLE") return { width: 168, height: 104, svg: motorcycle(hex, id, spin) };
  const s = SHAPES[(body in SHAPES ? body : "SEDAN") as keyof typeof SHAPES];
  const { axle: y, r } = s;
  const arch = r + 3.2;
  const [dark, deep] = [shade(hex, -0.34), shade(hex, -0.55)];
  const svg =
    `<defs><clipPath id="${id}c"><path d="${s.body}"/></clipPath><clipPath id="${id}v">${s.glass.map((g) => `<path d="${g}"/>`).join("")}</clipPath>` +
    `<linearGradient id="${id}g" x1="0" y1="0" x2="0" y2="1"><stop stop-color="${shade(hex, 0.34)}"/><stop offset=".3" stop-color="${shade(hex, 0.14)}"/><stop offset=".5" stop-color="${hex}"/><stop offset=".78" stop-color="${shade(hex, -0.14)}"/><stop offset="1" stop-color="${dark}"/></linearGradient>` +
    `<linearGradient id="${id}w" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#3C4A57"/><stop offset=".55" stop-color="#1D242C"/><stop offset="1" stop-color="#14191F"/></linearGradient>` +
    `<linearGradient id="${id}h" x1="0" y1="0" x2="1" y2="0"><stop stop-color="#C9D8EA"/><stop offset="1" stop-color="#FFFFFF"/></linearGradient></defs>` +
    (shadow ? `<ellipse cx="${s.w / 2}" cy="${y + r - 0.4}" rx="${s.w * 0.46}" ry="2.8" opacity=".22"/>` : "") +
    s.wheels.map((x) => `<path d="M${x - arch} ${y + 6}V${y}A${arch} ${arch} 0 0 1 ${x + arch} ${y}V${y + 6}Z" fill="#0b0c0e"/>`).join("") +
    `<path d="M26 ${y}H${s.w - 26}V${s.sill + 5.6}H26Z" fill="#0e0f11"/><path d="${s.body}" fill="url(#${id}g)"/>` +
    `<g clip-path="url(#${id}c)">` +
    // Light on the shoulder, shade under it, and the dark sill.
    `<path d="${s.crease}V${y + 30}H0Z" fill="${deep}" opacity=".13"/><path d="${s.crease}" fill="none" stroke="#fff" stroke-width="1.1" opacity=".42" transform="translate(0 -.7)"/><path d="${s.crease}" fill="none" stroke="${deep}" stroke-width=".8" opacity=".38" transform="translate(0 .4)"/>` +
    `<path d="M0 ${s.sill}H${s.w}V110H0Z" fill="#16181B" opacity=".9"/>` +
    (s.rough ? s.wheels.map((x) => `<circle cx="${x}" cy="${y}" r="${arch + 1.6}" fill="none" stroke="#1C1E22" stroke-width="4"/>`).join("") : "") +
    `<path d="${s.body}" fill="none" stroke="#fff" stroke-width="1.5" opacity=".3"/></g>` +
    s.glass.map((g) => `<path d="${g}" fill="url(#${id}w)"/>`).join("") +
    `<g clip-path="url(#${id}v)"><path d="M${s.w * 0.56} 0h${s.w * 0.07}l-${s.w * 0.13} 50h-${s.w * 0.07}Z" fill="#fff" opacity=".07"/><path d="${s.pillars}" fill="none" stroke="#090B0D" stroke-width="2.2"/></g>` +
    (s.rail ? `<path d="${s.rail}" stroke="#2A2D32" stroke-width="1.4" stroke-linecap="round"/>` : "") +
    `<path d="${s.lines}" fill="none" stroke="${deep}" stroke-width=".7" stroke-linecap="round" opacity=".75"/>` +
    s.handles.map(([x, hy]) => `<rect x="${x}" y="${hy}" width="9.6" height="1.7" rx=".85" fill="${deep}" opacity=".65"/><rect x="${x}" y="${hy - 0.3}" width="9.6" height="1" rx=".5" fill="${shade(hex, 0.3)}"/>`).join("") +
    `<path d="${s.mirror}" fill="${shade(hex, -0.2)}"/><path d="${s.head}" fill="url(#${id}h)" stroke="#22262B" stroke-width=".6"/><path d="${s.tail}" fill="#C6202B"/>` +
    s.wheels.map((x) => wheel(x, y, r, spin)).join("");
  return { width: s.w, height: s.h, svg };
}
