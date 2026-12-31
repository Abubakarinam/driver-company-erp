/** The five sides of a car for the damage sheet and the photo guide, in the car's own colour. */
import { drawCar, paintHex, shade } from "./car";

export const ZONES = ["LEFT", "RIGHT", "FRONT", "BACK", "TOP"] as const;
export type Zone = (typeof ZONES)[number];
export interface View { w: number; h: number; svg: string }

const ROOF: Record<string, number> = { SEDAN: 21, HATCHBACK: 19, SUV: 11, VAN: 5, PICKUP: 12 };
const EDGE = "#14181f";

function end(body: string, paint: string, front: boolean): View {
  const r = ROOF[body] ?? 20;
  const dark = shade(paint, -0.2);
  const light = shade(paint, 0.28);
  const lamp = front ? "#fdf3cf" : "#c81e2c";
  const wide = body === "VAN";
  const l = wide ? 16 : 27, a = wide ? 20 : 37;
  const glassTop = front ? r + 6 : r + (body === "VAN" ? 9 : 7);
  const glassLow = front ? 41 : 38;
  const lamps = front
    ? `<path d="M14 55 C20 54 30 56 36 60 L33 67 C26 67 18 66 14 64Z"/><path d="M118 55 C112 54 102 56 96 60 L99 67 C106 67 114 66 118 64Z"/>`
    : `<path d="M13 48 H32 L30 60 H13Z"/><path d="M119 48 H100 L102 60 H119Z"/>`;
  return {
    w: 132, h: 100,
    svg: `<rect x="14" y="72" width="19" height="24" rx="5" fill="#1b1e24"/><rect x="99" y="72" width="19" height="24" rx="5" fill="#1b1e24"/>
<path d="M${l} 45 L${a} ${r + 6} C${a + 1.5} ${r + 1} ${a + 5} ${r} ${a + 9} ${r} L${123 - a} ${r} C${127 - a} ${r} ${130.5 - a} ${r + 1} ${132 - a} ${r + 6} L${132 - l} 45Z" fill="${dark}"/>
<path d="M10 58 C10 49 15 44 24 42.5 C50 40.5 82 40.5 108 42.5 C117 44 122 49 122 58 L122 81 C122 85 119 87 115 87 L17 87 C13 87 10 85 10 81Z" fill="${paint}"/>
<path d="M24 43.5 C50 41.5 82 41.5 108 43.5" stroke="${light}" stroke-width="2" fill="none" stroke-linecap="round"/>
<path d="M${l + 7} ${glassLow} L${a + 5} ${glassTop} C50 ${glassTop - 2} 82 ${glassTop - 2} ${127 - a} ${glassTop} L${125 - l} ${glassLow} C100 ${glassLow - 1.5} 32 ${glassLow - 1.5} ${l + 7} ${glassLow}Z" fill="#26303d"/>
<path d="M${a + 8} ${glassTop + 1.5} L${a + 21} ${glassTop + 1} L${l + 24} ${glassLow - 2} L${l + 12} ${glassLow - 1.4}Z" fill="#fff" opacity="0.16"/>
<g fill="${lamp}" stroke="${EDGE}" stroke-width="0.8" stroke-opacity="0.5">${lamps}</g>
${front ? `<path d="M43 60 H89 L86 70 H46Z" fill="#1b1e24"/><path d="M46 63.4 H86 M47 66.6 H85" stroke="#4b525d" stroke-width="1"/><path d="M20 79 H40 M92 79 H112" stroke="#1b1e24" stroke-width="4" stroke-linecap="round"/>` : `<path d="M34 48 H98 M34 62 H98" stroke="${dark}" stroke-width="1.3"/><path d="M16 80 H116" stroke="${dark}" stroke-width="4" stroke-linecap="round"/>`}
<rect x="50" y="${front ? 74 : 65}" width="32" height="8.5" rx="1.6" fill="#fff" stroke="${EDGE}" stroke-width="0.9"/><path d="M54 ${front ? 78.3 : 69.3} H78" stroke="${EDGE}" stroke-width="2.4" stroke-dasharray="3 1.6"/>
<path d="M${l - 3} 38 C${l - 13} 34 ${l - 15} 42 ${l - 9} 45 L${l + 1} 45Z M${135 - l} 38 C${145 - l} 34 ${147 - l} 42 ${141 - l} 45 L${131 - l} 45Z" fill="${dark}"/>`,
  };
}

function top(body: string, paint: string): View {
  const dark = shade(paint, -0.18);
  const light = shade(paint, 0.3);
  const van = body === "VAN", pick = body === "PICKUP", long = body === "SUV" || body === "HATCHBACK";
  const rear = van ? 14 : pick ? 100 : long ? 26 : 52;
  const frontGlass = van ? 196 : 176;
  const cab = van ? 178 : 148;
  return {
    w: 246, h: 112,
    svg: `<g fill="#1b1e24"><rect x="34" y="4" width="36" height="9" rx="4"/><rect x="34" y="99" width="36" height="9" rx="4"/><rect x="176" y="4" width="36" height="9" rx="4"/><rect x="176" y="99" width="36" height="9" rx="4"/></g>
<path d="M22 9 C70 5 160 5 206 11 C228 15 240 30 240 56 C240 82 228 97 206 101 C160 107 70 107 22 103 C11 101 6 88 6 56 C6 24 11 11 22 9Z" fill="${paint}"/>
<path d="M22 12 C70 8 160 8 205 14" stroke="${light}" stroke-width="2.4" fill="none" stroke-linecap="round"/>
<path d="M${frontGlass} 22 C${frontGlass + 14} 34 ${frontGlass + 14} 78 ${frontGlass} 90 L${cab} 84 C${cab + 7} 68 ${cab + 7} 44 ${cab} 28Z" fill="#26303d"/>
${van ? "" : `<path d="M${rear} 24 C${rear - 12} 38 ${rear - 12} 74 ${rear} 88 L${rear + 20} 82 C${rear + 15} 66 ${rear + 15} 46 ${rear + 20} 30Z" fill="#26303d"/>`}
<path d="M${(van ? 20 : rear + 6)} 18 L${frontGlass - 6} 18 L${cab - 4} 25 L${van ? 24 : rear + 24} 25Z M${van ? 20 : rear + 6} 94 L${frontGlass - 6} 94 L${cab - 4} 87 L${van ? 24 : rear + 24} 87Z" fill="#26303d"/>
<path d="M${van ? 24 : rear + 24} 29 C${cab - 30} 27 ${cab - 10} 27 ${cab - 3} 30 C${cab + 3} 46 ${cab + 3} 66 ${cab - 3} 82 C${cab - 10} 85 ${cab - 30} 85 ${van ? 24 : rear + 24} 83 C${van ? 20 : rear + 20} 66 ${van ? 20 : rear + 20} 46 ${van ? 24 : rear + 24} 29Z" fill="${light}" fill-opacity="0.55"/>
${pick ? `<rect x="14" y="18" width="74" height="76" rx="5" fill="#2b3038"/><path d="M26 22 V90 M40 22 V90 M54 22 V90 M68 22 V90" stroke="#434a55" stroke-width="2"/>` : ""}
<path d="M208 26 C222 34 222 78 208 86" stroke="${dark}" stroke-width="1.5" fill="none"/><path d="M${frontGlass + 8} 34 H226 M${frontGlass + 8} 78 H226" stroke="${dark}" stroke-width="1.2"/>
<path d="M${cab - 38} 10 V24 M${cab - 38} 88 V102" stroke="${dark}" stroke-width="1.6"/>
<path d="M228 24 C234 30 237 36 238 42 L232 38 C231 33 229 29 226 26Z M228 88 C234 82 237 76 238 70 L232 74 C231 79 229 83 226 86Z" fill="#fdf3cf"/><path d="M9 26 H15 V42 H7.5Z M9 86 H15 V70 H7.5Z" fill="#c81e2c"/>
<path d="M${frontGlass - 12} 9 L${frontGlass - 6} 1 L${frontGlass + 1} 2 L${frontGlass - 1} 10Z M${frontGlass - 12} 103 L${frontGlass - 6} 111 L${frontGlass + 1} 110 L${frontGlass - 1} 102Z" fill="${dark}"/>`,
  };
}

function bike(zone: "FRONT" | "BACK" | "TOP", paint: string): View {
  const dark = shade(paint, -0.2);
  if (zone === "TOP") return { w: 246, h: 112, svg: `<rect x="14" y="50" width="46" height="12" rx="6" fill="#1b1e24"/><rect x="186" y="50" width="46" height="12" rx="6" fill="#1b1e24"/><path d="M52 46 C80 40 110 42 128 40 C156 34 176 42 196 50 V62 C176 70 156 78 128 72 C110 70 80 72 52 66Z" fill="${paint}"/><path d="M56 48 C84 44 104 46 120 46 V66 C104 66 84 68 56 64Z" fill="#23272e"/><path d="M176 14 C182 30 184 42 184 56 C184 70 182 82 176 98" stroke="#1b1e24" stroke-width="6" fill="none" stroke-linecap="round"/><rect x="16" y="32" width="40" height="48" rx="6" fill="${dark}"/><circle cx="196" cy="56" r="7" fill="#fdf3cf"/>` };
  const front = zone === "FRONT";
  return { w: 132, h: 100, svg: `<rect x="59" y="50" width="14" height="46" rx="7" fill="#1b1e24"/><path d="M28 30 C44 22 88 22 104 30" stroke="#1b1e24" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M50 26 C54 14 78 14 82 26 L88 54 C84 66 48 66 44 54Z" fill="${paint}"/>${front ? `<circle cx="66" cy="38" r="9" fill="#fdf3cf" stroke="${EDGE}"/>` : `<rect x="42" y="8" width="48" height="36" rx="5" fill="${dark}"/><rect x="56" y="48" width="20" height="6" rx="3" fill="#c81e2c"/><rect x="55" y="58" width="22" height="9" rx="1.5" fill="#fff" stroke="${EDGE}"/>`}<path d="M24 16 L30 28 M108 16 L102 28" stroke="${EDGE}" stroke-width="2.5"/><ellipse cx="22" cy="14" rx="8" ry="5.5" fill="${dark}"/><ellipse cx="110" cy="14" rx="8" ry="5.5" fill="${dark}"/>` };
}

/** Left and right are seen from outside: the front of the car points left on its left side. */
export function drawView(zone: Zone, body: string, color: string | null, id: string): View {
  const paint = paintHex(color);
  if (zone === "LEFT" || zone === "RIGHT") {
    const c = drawCar(body, paint, `${id}-${zone}`);
    return { w: c.width + 8, h: c.height + 8, svg: `<g transform="${zone === "LEFT" ? `translate(${c.width + 4} 4) scale(-1 1)` : "translate(4 4)"}">${c.svg}</g>` };
  }
  if (body === "MOTORCYCLE") return bike(zone, paint);
  return zone === "TOP" ? top(body, paint) : end(body, paint, zone === "FRONT");
}
