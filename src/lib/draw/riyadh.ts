/**
 * The road through Riyadh behind the sign-in page and the greeting on Home, drawn as three flat strips
 * (towers, streets, palms). Each strip repeats without a seam, so it can move at its own speed.
 */
export const PHASES = ["dawn", "day", "sunset", "night"] as const;
export type Phase = (typeof PHASES)[number];
export const LAYERS = ["far", "mid", "near"] as const;
export type Layer = (typeof LAYERS)[number];

/** Riyadh hours: the sun rises between 5:05 and 6:35 and sets between 17:05 and 18:45 through the year. */
export function phaseOf(hour: number): Phase {
  if (hour >= 5 && hour < 8) return "dawn";
  if (hour >= 8 && hour < 16) return "day";
  if (hour >= 16 && hour < 19) return "sunset";
  return "night";
}

interface Palette {
  sky: string;
  /** Darker side behind the words, so white text stays readable. */
  scrim: string;
  far: [light: string, dark: string, line: string];
  haze: string;
  mid: [light: string, dark: string, window: string];
  alt: [light: string, dark: string];
  ground: string;
  leaf: [light: string, dark: string];
  trunk: string;
  road: string;
  dash: string;
  kerb: [string, string];
  lit: boolean;
}

export const PALETTE: Record<Phase, Palette> = {
  dawn: {
    sky: "linear-gradient(#2f4fb4, #7f86cf 38%, #f0a99f 72%, #ffdcae)", scrim: "#24378f",
    far: ["#9a8fce", "#7d74b8", "#f6cdb4"], haze: "#f4b7a0", mid: ["#e2ab91", "#c08a78", "#7d5a63"], alt: ["#c99b9c", "#a77a83"],
    ground: "#a9757a", leaf: ["#4b7a66", "#34594f"], trunk: "#7a5450", road: "#3a3c50", dash: "#f7e6d8", kerb: ["#f1c65a", "#34364a"], lit: true,
  },
  day: {
    sky: "linear-gradient(#1c5bd0, #5b9df0 46%, #bfdcf6 80%, #f3e8cf)", scrim: "#1549b4",
    far: ["#8fb4e4", "#6d97d1", "#c6dcf5"], haze: "#c9dff2", mid: ["#ecd2a7", "#d0ae7e", "#7d6a55"], alt: ["#f3e6cf", "#d9c6a5"],
    ground: "#d4b78a", leaf: ["#3f8f58", "#276b45"], trunk: "#8b6742", road: "#3d424d", dash: "#f4f4ef", kerb: ["#f2c230", "#2b2f37"], lit: false,
  },
  sunset: {
    sky: "linear-gradient(#262a74, #7d4597 40%, #ea6b6c 72%, #ffc074)", scrim: "#1f2163",
    far: ["#8b559e", "#6a3f86", "#ffcf8b"], haze: "#f08a70", mid: ["#b55f74", "#8f4662", "#ffcb7d"], alt: ["#9c5072", "#773a5e"],
    ground: "#5e2f55", leaf: ["#43305c", "#2f2146"], trunk: "#35234a", road: "#2b2740", dash: "#e9cfc4", kerb: ["#d59a48", "#231f35"], lit: true,
  },
  night: {
    sky: "linear-gradient(#070a22, #121a55 52%, #2b3a92 84%, #4b57b4)", scrim: "#070a22",
    far: ["#33418c", "#252f70", "#ffdc94"], haze: "#3a489c", mid: ["#262e66", "#1b2150", "#ffd383"], alt: ["#2f3876", "#20275c"],
    ground: "#151a40", leaf: ["#1c2450", "#12183a"], trunk: "#12183a", road: "#14172a", dash: "#aab0cf", kerb: ["#8b7a3f", "#0e1122"], lit: true,
  },
};

export const STRIP = { far: { w: 1600, h: 300 }, mid: { w: 1600, h: 150 }, near: { w: 1600, h: 190 } } as const;

/** Always the same "random" numbers, so a drawing never changes between two visits. */
function dice(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    return s / 0x7fffffff;
  };
}

function far(p: Palette): string {
  const [L, D, W] = p.far;
  const H = 300;
  const win = (id: string, w: number, h: number, on: number, seed: number) => {
    const r = dice(seed);
    let s = "";
    for (let y = 0; y < 6; y++) for (let x = 0; x < 4; x++) if (r() < on) s += `<rect x="${x * w + 1}" y="${y * h + 1.4}" width="${w - 2}" height="${h - 2.8}" fill="${W}" opacity="${(0.35 + r() * 0.6).toFixed(2)}"/>`;
    return `<pattern id="${id}" width="${w * 4}" height="${h * 6}" patternUnits="userSpaceOnUse">${s}</pattern>`;
  };
  const defs = `<defs>${win("a", 5, 7, p.lit ? 0.3 : 0.5, 7)}${win("b", 7, 6, p.lit ? 0.26 : 0.42, 91)}` +
    `<linearGradient id="k" x1="0" x2="1"><stop stop-color="${L}"/><stop offset=".42" stop-color="${L}"/><stop offset="1" stop-color="${D}"/></linearGradient>` +
    `<linearGradient id="z" x1="0" y1="0" x2="0" y2="1"><stop offset=".34" stop-color="${p.haze}" stop-opacity="0"/><stop offset="1" stop-color="${p.haze}" stop-opacity=".78"/></linearGradient></defs>`;
  const at = (x: number, h: number, body: string) => `<g transform="translate(${x} ${H - h})">${body}</g>`;
  /** A plain office tower: lit side, dark side, windows, sometimes a slanted or stepped top. */
  const tower = (x: number, w: number, h: number, top: "flat" | "slant" | "step" | "round" = "flat", pat = "a") => {
    const cut = w * 0.62;
    const lid = { flat: `M0 0H${w}V${h}H0Z`, slant: `M0 ${w * 0.5}L${w} 0V${h}H0Z`, step: `M0 14H${w * 0.24}V0H${w * 0.76}V14H${w}V${h}H0Z`, round: `M0 ${w * 0.42}Q0 0 ${w / 2} 0T${w} ${w * 0.42}V${h}H0Z` }[top];
    const id = `t${x}`;
    return at(x, h, `<clipPath id="${id}"><path d="${lid}"/></clipPath><g clip-path="url(#${id})"><path d="M0 0H${w}V${h}H0Z" fill="${L}"/><path d="M${cut} 0H${w}V${h}H${cut}Z" fill="${D}"/><path d="M0 18H${w}V${h}H0Z" fill="url(#${pat})"/></g>`);
  };
  const kingdom = (x: number) => at(x, 262,
    `<path fill-rule="evenodd" d="M0 262C1 190 3 90 11 3H81C89 90 91 190 92 262ZM19.5 11C24 66 34 103 46 103S68 66 72.5 11Z" fill="url(#k)"/>` +
    `<path d="M11 3H81L81.8 11H10.2Z" fill="${L}"/><path d="M10.6 7H81.4" stroke="${W}" stroke-width="2" opacity=".85"/>` +
    `<path d="M46 108V262M34 100C33 150 32 200 32 262M58 100C59 150 60 200 60 262" stroke="${D}" stroke-width="1" opacity=".55" fill="none"/>` +
    `<path d="M4 150H88M3 176H89M2 202H90M5 124H87" stroke="${W}" stroke-width=".9" opacity=".35"/>`);
  const faisaliah = (x: number) => at(x, 236,
    `<path fill-rule="evenodd" d="M0 236C7 156 22 74 35 12L36.4 0L37.8 12C50.8 74 65.8 156 72.8 236ZM24.6 86L30.6 52H42.2L48.2 86Z" fill="url(#k)"/>` +
    `<path d="M36.4 90C44 140 52 190 56 236H72.8C65.8 156 57 110 50 88Z" fill="${D}" opacity=".5"/>` +
    `<circle cx="36.4" cy="71" r="9.4" fill="${p.lit ? "#ffcf5c" : "#e9b23a"}"/><path d="M27.4 69C32 73 41 73 45.4 69M36.4 61.8C32.6 67 32.6 75 36.4 80.2C40.2 75 40.2 67 36.4 61.8" stroke="#a87414" stroke-width=".9" fill="none" opacity=".7"/>` +
    `<path d="M14 134H58.8M10.4 160H62.4M7 186H65.8M4 212H68.8" stroke="${W}" stroke-width="1" opacity=".4"/>`);
  const crystal = (x: number, w: number, h: number) => at(x, h,
    `<path d="M${w * 0.12} ${h}L0 ${h * 0.52}L${w * 0.16} ${h * 0.14}L${w * 0.48} 0L${w * 0.9} ${h * 0.1}L${w} ${h * 0.5}L${w * 0.9} ${h}Z" fill="${L}"/>` +
    `<path d="M${w * 0.48} 0L${w * 0.9} ${h * 0.1}L${w} ${h * 0.5}L${w * 0.9} ${h}H${w * 0.56}L${w * 0.44} ${h * 0.44}Z" fill="${D}"/>` +
    `<path d="M${w * 0.16} ${h * 0.14}L${w * 0.44} ${h * 0.44}L0 ${h * 0.52}Z" fill="${W}" opacity=".4"/><path d="M${w * 0.44} ${h * 0.44}L${w} ${h * 0.5}L${w * 0.66} ${h * 0.72}Z" fill="${L}" opacity=".45"/>` +
    `<path d="M${w * 0.12} ${h}L${w * 0.44} ${h * 0.44}L${w * 0.56} ${h}" fill="${W}" opacity=".16"/>`);
  const tvTower = (x: number) => at(x, 178,
    `<path d="M13 0H15V24H13Z" fill="${D}"/><path d="M14 22L27 40L22 60H6L1 40Z" fill="${L}"/><path d="M14 22L27 40L22 60H14Z" fill="${D}"/><path d="M1 40H27" stroke="${W}" stroke-width="1.4" opacity=".7"/><path d="M9 60H19L21.6 178H6.4Z" fill="url(#k)"/>`);
  const items = [
    tower(16, 40, 92, "step", "b"), tower(64, 34, 128, "slant"), tower(106, 46, 84), crystal(166, 50, 200), tower(226, 38, 142, "round", "b"), tower(272, 34, 106, "slant"), tower(314, 52, 78, "flat", "b"),
    tvTower(392), tower(438, 44, 96, "step"), tower(490, 34, 118), tower(534, 34, 118), tower(584, 58, 70, "flat", "b"), tower(652, 38, 134, "slant"), faisaliah(706), tower(796, 42, 104, "step", "b"),
    tower(846, 54, 82), tower(912, 36, 146, "round"), kingdom(970), tower(1078, 44, 112, "slant", "b"), tower(1130, 38, 88), tower(1176, 50, 126, "step"), tower(1236, 36, 158, "slant", "b"),
    crystal(1284, 58, 178), tower(1352, 44, 100), tower(1404, 36, 136, "round", "b"), tower(1448, 56, 76), tower(1514, 34, 112, "slant"), tower(1556, 36, 86, "step", "b"),
  ];
  return `${defs}${items.join("")}<path d="M0 0H1600V300H0Z" fill="url(#z)"/><path d="M0 268H1600V300H0Z" fill="${p.haze}"/>`;
}

function mid(p: Palette): string {
  const [L, D, W] = p.mid;
  const [L2, D2] = p.alt;
  const H = 150;
  const r = dice(2030);
  const block = (x: number, w: number, h: number, alt = false) => {
    const [l, d] = alt ? [L2, D2] : [L, D];
    const y = H - h;
    const side = Math.min(16, w * 0.2);
    let s = `<path d="M${x} ${y}H${x + w}V${H}H${x}Z" fill="${l}"/><path d="M${x + w - side} ${y}H${x + w}V${H}H${x + w - side}Z" fill="${d}"/><path d="M${x - 1.5} ${y - 3}H${x + w + 1.5}V${y + 1.6}H${x - 1.5}Z" fill="${d}"/>`;
    const cols = Math.max(2, Math.floor((w - side - 10) / 17));
    const gap = (w - side) / cols;
    for (let fy = y + 11; fy < H - 26; fy += 19) {
      for (let c = 0; c < cols; c++) {
        const wx = x + gap * c + gap / 2 - 4;
        const on = p.lit && r() < 0.55;
        s += `<path d="M${wx.toFixed(1)} ${fy}h8v10h-8z" fill="${W}" opacity="${p.lit ? (on ? 0.95 : 0.16) : 0.62}"/>`;
      }
    }
    // Shop floor with an awning
    s += `<path d="M${x + 5} ${H - 19}H${x + w - side - 3}V${H}H${x + 5}Z" fill="${p.lit ? W : "#4d5560"}" opacity="${p.lit ? 0.8 : 0.55}"/>`;
    const aw = ["#c0392b", "#1f6f54", "#2d5fa8"][Math.floor(r() * 3)];
    s += `<path d="M${x + 3} ${H - 23}H${x + w - side - 1}L${x + w - side + 2} ${H - 16}H${x}Z" fill="${aw}" opacity="${p.lit ? 0.6 : 0.85}"/>`;
    // Water tank and dish on the roof
    if (r() < 0.7) s += `<path d="M${x + 9} ${y - 13}h13v10h-13z" fill="${l}"/><path d="M${x + 17} ${y - 13}h5v10h-5z" fill="${d}"/>`;
    if (r() < 0.6) s += `<path d="M${x + w * 0.62} ${y - 3}v-7" stroke="${d}" stroke-width="1.6"/><path d="M${x + w * 0.62 - 6} ${y - 14}a7 7 0 0 0 11 6z" fill="${l}"/>`;
    return s;
  };
  const mosque = (x: number) => {
    const c = L2;
    const d = D2;
    return `<path d="M${x} ${H - 44}h88v44h-88z" fill="${c}"/><path d="M${x + 66} ${H - 44}h22v44h-22z" fill="${d}"/><path d="M${x - 2} ${H - 47}h92v5h-92z" fill="${d}"/>` +
      `<path d="M${x + 20} ${H - 47}c-3 -20 8 -33 24 -40c16 7 27 20 24 40z" fill="${p.lit ? c : "#4d9a86"}"/><path d="M${x + 44} ${H - 87}c16 7 27 20 24 40h-16c3 -16 0 -31 -8 -40z" fill="${p.lit ? d : "#36766a"}"/><path d="M${x + 44} ${H - 96}v9" stroke="${d}" stroke-width="2"/>` +
      [12, 36, 60].map((a) => `<path d="M${x + a} ${H}v-19c0 -6 4 -9 7 -11c3 2 7 5 7 11v19z" fill="${W}" opacity="${p.lit ? 0.85 : 0.5}"/>`).join("") +
      `<path d="M${x + 98} ${H}v-92h13v92z" fill="${c}"/><path d="M${x + 105.5} ${H}v-92h5.500v92z" fill="${d}"/><path d="M${x + 95} ${H - 92}h19v-5h-19zM${x + 95} ${H - 56}h19v-4h-19z" fill="${d}"/><path d="M${x + 99} ${H - 97}v-14h11v14z" fill="${c}"/><path d="M${x + 98} ${H - 111}l6.5 -16l6.5 16z" fill="${p.lit ? d : "#36766a"}"/><path d="M${x + 101} ${H - 86}h6v9h-6z" fill="${W}" opacity=".7"/>`;
  };
  /** The striped water tower that every child in Riyadh knows. */
  const water = (x: number) => {
    let s = `<path d="M${x + 25} ${H}L${x + 28} ${H - 76}H${x + 42}L${x + 45} ${H}Z" fill="${L2}"/><path d="M${x + 35} ${H}V${H - 76}H${x + 42}L${x + 45} ${H}Z" fill="${D2}"/>`;
    for (let i = 0; i < 10; i++) {
      const a = x + 7 * i;
      const b = x + 28 + 1.4 * i;
      s += `<path d="M${a} ${H - 118}H${a + 7}L${(b + 1.4).toFixed(1)} ${H - 74}H${b.toFixed(1)}Z" fill="${i % 2 ? (p.lit ? D : "#3e7fc4") : L2}"/>`;
    }
    return `${s}<path d="M${x - 2} ${H - 121}h74v5h-74z" fill="${D2}"/>`;
  };
  return block(10, 74, 82) + block(90, 58, 60, true) + block(156, 88, 98) + water(262) + block(350, 66, 72, true) + block(424, 80, 88) + mosque(526) + block(654, 72, 66) + block(734, 60, 94, true) +
    block(802, 92, 74) + block(908, 64, 104) + block(980, 78, 62, true) + block(1066, 70, 86) + mosque(1152) + block(1284, 84, 76, true) + block(1376, 62, 96) + block(1446, 76, 64, true) + block(1530, 60, 84) +
    `<path d="M0 ${H - 3}H1600V${H}H0Z" fill="${p.ground}"/>`;
}

function near(p: Palette): string {
  const [L, D] = p.leaf;
  const H = 190;
  const palm = (x: number, h: number, lean = 0) => {
    const y = H - h;
    const cx = x + lean;
    let s = `<path d="M${x - 4} ${H}C${x - 3} ${H - h * 0.5} ${cx - 3} ${y + 30} ${cx - 2.4} ${y}H${cx + 2.4}C${cx + 3} ${y + 30} ${x + 3.6} ${H - h * 0.5} ${x + 5} ${H}Z" fill="${p.trunk}"/>`;
    const leaves: [number, number, number, string][] = [[-158, 38, 15, D], [-22, 38, 15, D], [-178, 33, 19, D], [-2, 33, 19, D], [-132, 38, 9, L], [-48, 38, 9, L], [-106, 33, 4, D], [-74, 33, 4, D], [-90, 34, 0, L]];
    for (const [a, len, drop, fill] of leaves) {
      const rad = (a * Math.PI) / 180;
      const ex = cx + Math.cos(rad) * len;
      const ey = y + Math.sin(rad) * len + drop;
      const mx = cx + Math.cos(rad) * len * 0.55;
      const my = y + Math.sin(rad) * len * 0.95 - 5;
      s += `<path d="M${cx} ${y}Q${mx.toFixed(1)} ${(my - 4).toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}Q${mx.toFixed(1)} ${(my + 9).toFixed(1)} ${cx} ${y + 3}Z" fill="${fill}"/>`;
    }
    return `${s}<circle cx="${cx - 3.5}" cy="${y + 6}" r="3.6" fill="${p.lit ? D : "#b3541e"}"/><circle cx="${cx + 3.5}" cy="${y + 7}" r="3.6" fill="${p.lit ? D : "#8f3f14"}"/>`;
  };
  const post = p.lit ? p.trunk : "#6b7684";
  const lamp = (x: number) => `<path d="M${x} ${H}V${H - 150}Q${x} ${H - 164} ${x + 14} ${H - 164}H${x + 30}" stroke="${post}" stroke-width="3.4" fill="none"/><path d="M${x + 22} ${H - 167}h20l3 6h-23z" fill="${post}"/>` +
    (p.lit ? `<path d="M${x + 25} ${H - 161}h17l34 161h-86z" fill="#ffe2a0" opacity=".10"/><path d="M${x + 24} ${H - 161}h19v2.600h-19z" fill="#ffe7b0"/>` : "");
  const bush = (x: number, w: number) => `<path d="M${x} ${H}c0 -13 8 -17 ${w * 0.2} -14c3 -9 ${w * 0.24} -11 ${w * 0.32} -2c5 -7 ${w * 0.24} -5 ${w * 0.26} 3c6 -2 ${w * 0.2} 4 ${w * 0.22} 13z" fill="${D}"/><path d="M${x + 5} ${H}c0 -9 6 -11 ${w * 0.16} -9c3 -6 ${w * 0.2} -7 ${w * 0.26} -1c4 -4 ${w * 0.16} -3 ${w * 0.2} 10z" fill="${L}"/>`;
  return palm(60, 112, 5) + bush(104, 58) + lamp(190) + palm(300, 92, -4) + palm(346, 126, 6) + bush(396, 70) + lamp(520) + palm(640, 104, 4) + bush(690, 54) + palm(790, 120, -6) + lamp(850) + bush(930, 72) +
    palm(1030, 98, 5) + palm(1078, 128, -5) + lamp(1180) + bush(1236, 60) + palm(1330, 110, 4) + bush(1380, 66) + lamp(1510) + palm(1564, 88, -3) + `<path d="M0 ${H - 3}H1600V${H}H0Z" fill="${p.ground}"/>`;
}

export function drawStrip(phase: Phase, layer: Layer): string {
  const { w, h } = STRIP[layer];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${{ far, mid, near }[layer](PALETTE[phase])}</svg>`;
}
