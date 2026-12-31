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
  wheels: [number, number];
  body: string;
  glass: string[];
  roof: string;
  lines: string;
  handles: [number, number][];
  head: string;
  tail: string;
  mirror: string;
  crease: string;
}

const SHAPES: Record<Exclude<BodyType, "MOTORCYCLE">, Shape> = {
  SEDAN: {
    w: 240, h: 88, axle: 67, wheels: [50, 189],
    body: "M29 70 L14 70 C9 70 6.5 67.5 6 62 C5.6 54 6.6 46.5 9.5 41.5 C11.5 38.4 15.5 36.8 21 36.3 L45 34 C56 27 68 17 82 13 C95 9.6 128 9.2 142 12.4 C153 15 164 24 173.5 32.6 C191 34.2 209 37 220 41.6 C229.6 45.6 234.6 52.6 235 61 C235.2 67 232.6 70 228 70 L210 70 A21 21 0 0 0 168 70 L71 70 A21 21 0 0 0 29 70Z",
    glass: ["M121.5 15.2 L138 16.4 C148 18.4 157.6 26 163.6 32.6 L121.5 32.6Z", "M116.5 15.2 L116.5 32.6 L60 32.6 C68.5 25.6 79 18 88 16.2 C96 14.8 108 14.8 116.5 15.2Z"],
    roof: "M45 34 C56 27 68 17 82 13 C95 9.6 128 9.2 142 12.4 C153 15 164 24 173.5 32.6 L166 32.8 C158 25 148.6 17 139 15 C126 12.6 96 13 86 15.6 C76 18.4 65 27 57 33Z",
    lines: "M119 33 V66 M76 33.6 C73 42 73.6 48 78 53 M168.6 33 C171 42 170 47 166.4 52",
    handles: [[82, 41], [124, 41]],
    head: "M213 45.4 C221 45.6 228.6 48.4 231.6 53.4 C225.6 54.4 216.6 52.6 211.6 49.4Z",
    tail: "M7.4 47 C9 43 12 41.4 20 41.6 C21 45 19.6 48.4 16 50 C12.6 50.8 9 50.4 6.7 49.6Z",
    mirror: "M157 33.4 C156.4 29.6 159 28 163 28.4 C165.6 28.8 166 32 164.6 33.8Z",
    crease: "M20 46.5 C70 42.5 160 42.5 210 47.5",
  },
  HATCHBACK: {
    w: 212, h: 88, axle: 67, wheels: [42, 164],
    body: "M21 70 L12 70 C8 70 6.2 67.5 6 62 C5.4 52 6.4 43 10 36 C14 28 21 18.6 30 14 C42 9.4 98 8.8 112 12 C124 15 137 24.6 146.5 33 C164 34.6 181 37 191.6 41.8 C201 45.8 206.4 53 206.6 61 C206.8 67 204.6 70 200 70 L185 70 A21 21 0 0 0 143 70 L63 70 A21 21 0 0 0 21 70Z",
    glass: ["M92.5 14.8 L108 16 C118 18 129 26 136 33 L92.5 33Z", "M87.5 14.8 L87.5 33 L46 33 C48 24 51 18 55 15.6 C64 14.6 78 14.6 87.5 14.8Z", "M49.6 15.8 C45.4 19.6 42.8 26 41 33 L24.6 33 C28 25.6 32.6 19.6 37 17.2 C41 16.2 45 15.9 49.6 15.8Z"],
    roof: "M10 36 C14 28 21 18.6 30 14 C42 9.4 98 8.8 112 12 C124 15 137 24.6 146.5 33 L139 33.2 C131 26 121 17 110 15 C98 12.6 46 12.8 34 16.8 C26 21 20 30 17 36Z",
    lines: "M90 33 V66 M44.5 34 C41 42 44 49 50 54 M142 33.4 C145 42 144 47 140 52",
    handles: [[52, 41], [95, 41]],
    head: "M184.6 45.4 C192 45.6 200 48.6 203 53.6 C197 54.6 188 52.8 183 49.6Z",
    tail: "M8.6 40 C11 37.8 15 37.4 18.4 38 C18.6 44 17 49.4 13.4 51 C10 51.6 7.8 51 6.3 50Z",
    mirror: "M129.6 33.8 C129 30 131.6 28.4 135.6 28.8 C138.2 29.2 138.6 32.4 137.2 34.2Z",
    crease: "M18 47 C60 43 130 43 182 47.6",
  },
  SUV: {
    w: 232, h: 98, axle: 76, wheels: [46, 181],
    body: "M23.5 80 L13 80 C8.6 80 6.4 77 6 71 C5.4 58 6 46 9 37 C12 27 18 16 26 11.4 C38 6.6 114 6.2 130 9.6 C142 12.4 153 23 162 33 C182 34.6 200 37 211.6 42 C221 46.2 226 54 226.4 65 C226.8 75 224.6 80 219.6 80 L203.5 80 A23 23 0 0 0 158.5 80 L68.5 80 A23 23 0 0 0 23.5 80Z",
    glass: ["M106 12.6 L125 13.6 C135 15.6 145 25 151.6 33 L106 33Z", "M101 12.6 L101 33 L58 33 L60 13.4 C74 12.4 88 12.4 101 12.6Z", "M54 13.8 L52 33 L23 33 C26 25 30 18.6 35 15.6 C41 14.4 47 14 54 13.8Z"],
    roof: "M9 37 C12 27 18 16 26 11.4 C38 6.6 114 6.2 130 9.6 C142 12.4 153 23 162 33 L155 33.4 C147 25 138 15 128 12.6 C114 9.8 40 10 30 14 C22 18.6 17.6 28 15.6 37Z",
    lines: "M103.6 33 V76 M56 34 C53 44 55 54 62 61 M157 33.6 C160 44 159 52 154 59",
    handles: [[64, 42], [109, 42]],
    head: "M204 47 C212 47.4 220 50.4 223 56.4 C217 57.6 207 55.6 202 52Z",
    tail: "M8.2 41 C11 39 15 38.6 18.4 39.2 L17.4 53 C14 54.4 10 54.4 6.6 53.4Z",
    mirror: "M144.6 34 C144 29.4 147 27.6 151.6 28 C154.4 28.6 155 32.4 153.4 34.6Z",
    crease: "M18 50 C60 46 150 46 202 51",
  },
  VAN: {
    w: 238, h: 94, axle: 73, wheels: [47, 191],
    body: "M26 76 L13 76 C8.6 76 6 74 6 69 L6 16 C6 9 9 5.4 16 5 L142 5 C156 5 166 9.6 174 19 L190 38 C206 40.6 219 44 225.6 49 C231 53 233 59 233 67 C233 73 231 76 226 76 L212 76 A21 21 0 0 0 170 76 L68 76 A21 21 0 0 0 26 76Z",
    glass: ["M131 14 L146 14 C154 14.4 160.6 18 166 25 L176 38 L131 38Z"],
    roof: "M6 16 C6 9 9 5.4 16 5 L142 5 C156 5 166 9.6 174 19 L171 21.6 C164 13 155 9.4 142 9.4 L18 9.4 C13 9.6 10.4 12 10.2 17Z",
    lines: "M126 14 V72 M182 40 V58 M68 13 V54 M68 13 H122",
    handles: [[131, 46], [111, 46]],
    head: "M212 49.6 C219 50.4 226 53.4 229.6 58.6 C223.6 59.8 215 57.8 210.4 54Z",
    tail: "M6 38 H12.6 V56 H6Z",
    mirror: "M168.6 39 C168 33 171 31 176 31.6 C179 32 179.6 37 178 40Z",
    crease: "M12 59 H206",
  },
  PICKUP: {
    w: 248, h: 94, axle: 73, wheels: [48, 197],
    body: "M25.5 76 L13 76 C8.6 76 6.4 74 6 69 L6 40 C6 37 8 36 11 36 L88 36 C90 27 93 17 98 12.6 C106 9.6 138 9.6 148 12 C157 15 167 25 174 34.6 C195 36 215 39 226 44 C236 48.4 241 55 241.6 65 C242 73 240 76 235 76 L219.5 76 A22.6 22.6 0 0 0 174.5 76 L70.5 76 A22.6 22.6 0 0 0 25.5 76Z",
    glass: ["M126 15.4 L143 16.2 C151 18.4 159 26 164.6 34 L126 34Z", "M121 15.4 L121 34 L95 34 C96.6 26 99 19.4 102 16.6 C108 15.4 115 15.2 121 15.4Z"],
    roof: "M88 36 C90 27 93 17 98 12.6 C106 9.6 138 9.6 148 12 C157 15 167 25 174 34.6 L167.6 34.8 C160 26 152.6 17.6 146 15 C134 12.6 108 12.8 101.6 15.4 C97 20 94.6 28 93.4 36Z",
    lines: "M123.6 34 V71 M90 37 V71 M170 34.6 C173 45 172 51 167 57",
    handles: [[98, 43], [128, 43]],
    head: "M218 48.6 C226 49 234.6 52 238 57.6 C231 58.8 221 56.8 216 53.4Z",
    tail: "M6 42 H13 V56 H6Z",
    mirror: "M158 35 C157.4 30.6 160.4 29 164.6 29.4 C167.4 29.8 168 33.6 166.4 35.6Z",
    crease: "M10 47 C70 46 160 46 216 52",
  },
};

function wheel(cx: number, cy: number, r: number, spin: boolean): string {
  const spokes = [0, 72, 144, 216, 288]
    .map((a) => `<path transform="rotate(${a} ${cx} ${cy})" d="M${cx - 3.1} ${cy - 2.2}L${cx - 2.1} ${cy - r * 0.64}H${cx + 2.1}L${cx + 3.1} ${cy - 2.2}Z" fill="#E9ECF0"/>`)
    .join("");
  return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="#17191D"/><circle cx="${cx}" cy="${cy}" r="${r - 1.7}" fill="none" stroke="#30343B"/>` +
    `<circle cx="${cx}" cy="${cy}" r="${r * 0.69}" fill="#575E69" stroke="#DDE1E6" stroke-width="1.5"/>` +
    `<g${spin ? ` class="spin" style="transform-origin:${cx}px ${cy}px"` : ""}>${spokes}</g>` +
    `<circle cx="${cx}" cy="${cy}" r="3.4" fill="#D3D8DF"/><circle cx="${cx}" cy="${cy}" r="1.5" fill="#7C848F"/>`;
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
  const r = body === "SUV" || body === "PICKUP" ? 18.6 : 17;
  const light = shade(hex, 0.55);
  const dark = shade(hex, -0.32);
  const y = s.axle;
  const svg =
    `<defs><clipPath id="${id}c"><path d="${s.body}"/></clipPath>` +
    `<linearGradient id="${id}g" x1="0" y1="0" x2="0" y2="1"><stop stop-color="${shade(hex, 0.2)}"/><stop offset=".5" stop-color="${hex}"/><stop offset="1" stop-color="${shade(hex, -0.22)}"/></linearGradient>` +
    `<linearGradient id="${id}w" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#61788D"/><stop offset=".5" stop-color="#26323E"/><stop offset="1" stop-color="#1A222B"/></linearGradient></defs>` +
    (shadow ? `<ellipse cx="${s.w / 2}" cy="${y + r}" rx="${s.w * 0.47}" ry="3.6" opacity=".2"/>` : "") +
    s.wheels.map((x) => `<path d="M${x - r - 5} ${y + 3}A${r + 5} ${r + 5} 0 0 1 ${x + r + 5} ${y + 3}Z" fill="#0c0d0f"/>`).join("") +
    `<path d="M24 ${y}H${s.w - 24}V${y + 4}H24Z" fill="#111316"/><path d="${s.body}" fill="url(#${id}g)"/>` +
    `<g clip-path="url(#${id}c)"><path d="M0 ${y - 7}C60 ${y - 11} 170 ${y - 11} ${s.w} ${y - 6}V110H0Z" fill="${dark}" opacity=".5"/><path d="M0 ${y + 0.6}H${s.w}V110H0Z" fill="#17191D" opacity=".85"/><path d="${s.crease}" fill="none" stroke="${light}" stroke-width="1.6" opacity=".75"/></g>` +
    `<path d="${s.roof}" fill="${light}" opacity=".5"/>` +
    s.glass.map((g) => `<path d="${g}" fill="url(#${id}w)"/>`).join("") +
    `<path d="${s.lines}" fill="none" stroke="${shade(hex, -0.45)}" stroke-width=".9" stroke-linecap="round" opacity=".85"/>` +
    s.handles.map(([x, hy]) => `<rect x="${x}" y="${hy}" width="10" height="2.4" rx="1.2" fill="${dark}"/><rect x="${x}" y="${hy}" width="10" height="1" rx=".5" fill="${light}"/>`).join("") +
    `<path d="${s.mirror}" fill="${shade(hex, -0.12)}"/><path d="${s.head}" fill="#F4F8FF" stroke="#8D97A3" stroke-width=".7"/><path d="${s.tail}" fill="#D8242F"/>` +
    s.wheels.map((x) => wheel(x, y, r, spin)).join("");
  return { width: s.w, height: s.h, svg };
}
