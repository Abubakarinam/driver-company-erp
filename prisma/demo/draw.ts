/** Drawings for the sample company: faces, cards, car photos and receipts. Nothing here shows a real person or document. */
import { drawCar, paintHex, shade } from "../../src/lib/draw/car";

export interface Face {
  skin: string;
  hair: string;
  style: "short" | "side" | "curly" | "bald" | "cap" | "ghutra" | "hijab";
  beard: "none" | "stubble" | "full" | "goatee" | "moustache";
  shirt: string;
  back: [string, string];
  glasses?: boolean;
  grey?: boolean;
}

/** A calm, friendly portrait, 480 × 560. */
export function portrait(f: Face, id = "p"): string {
  const s = f.skin;
  const sh = shade(s, -0.16);
  const deep = shade(s, -0.3);
  const hi = shade(s, 0.14);
  const hair = f.hair;
  const hairHi = shade(hair, 0.16);
  const thobe = f.style === "ghutra";
  const p: string[] = [];
  p.push(`<defs><linearGradient id="${id}b" x1="0" y1="0" x2="0" y2="1"><stop stop-color="${f.back[0]}"/><stop offset="1" stop-color="${f.back[1]}"/></linearGradient>` +
    `<linearGradient id="${id}s" x1="0" y1="0" x2="1" y2="0"><stop stop-color="${hi}"/><stop offset=".55" stop-color="${s}"/><stop offset="1" stop-color="${sh}"/></linearGradient>` +
    `<linearGradient id="${id}t" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${shade(f.shirt, 0.12)}"/><stop offset="1" stop-color="${shade(f.shirt, -0.14)}"/></linearGradient>` +
    `<clipPath id="${id}h"><path d="M150 214C150 128 186 92 240 92S330 128 330 214C330 288 306 352 240 352S150 288 150 214Z"/></clipPath></defs>`);
  p.push(`<path d="M0 0H480V560H0Z" fill="url(#${id}b)"/><circle cx="240" cy="236" r="196" fill="#fff" opacity=".13"/>`);
  // Behind the head
  if (f.style === "ghutra") p.push(`<path d="M118 250C108 120 166 62 240 62S372 120 362 250C366 330 392 398 404 470L76 470C88 398 114 330 118 250Z" fill="#f3f1ec"/><path d="M362 250C366 330 392 398 404 470L330 470C346 400 352 320 352 230Z" fill="#dcd8cf"/>`);
  if (f.style === "hijab") p.push(`<path d="M126 236C116 118 170 68 240 68S364 118 354 236C356 318 376 380 392 440L88 440C104 380 124 318 126 236Z" fill="${hair}"/>`);
  // Shoulders and neck
  p.push(`<path d="M20 560C24 470 70 432 150 414L204 396H276L330 414C410 432 456 470 460 560Z" fill="url(#${id}t)"/>`);
  p.push(`<path d="M198 316H282V398C282 424 262 440 240 440S198 424 198 398Z" fill="${sh}"/><path d="M198 344C212 372 266 374 282 344V358C264 386 214 386 198 358Z" fill="${deep}" opacity=".5"/>`);
  if (thobe) p.push(`<path d="M196 402C208 432 226 444 240 444S272 432 284 402L296 410C286 446 262 462 240 462S194 446 184 410Z" fill="${shade(f.shirt, -0.07)}"/><path d="M240 460V560" stroke="${shade(f.shirt, -0.18)}" stroke-width="3"/><circle cx="240" cy="486" r="4" fill="${shade(f.shirt, -0.3)}"/><circle cx="240" cy="520" r="4" fill="${shade(f.shirt, -0.3)}"/>`);
  else if (f.style === "hijab") p.push(`<path d="M150 330C176 392 304 392 330 330C350 380 372 430 380 470C300 520 180 520 100 470C108 430 130 380 150 330Z" fill="${hair}"/><path d="M168 372C206 418 288 410 340 352C322 412 262 452 180 440Z" fill="${hairHi}" opacity=".5"/>`);
  else p.push(`<path d="M190 402L240 452L290 402L316 410L262 486H218L164 410Z" fill="${shade(f.shirt, 0.22)}"/><path d="M190 402L240 452L218 486L164 410Z" fill="${shade(f.shirt, 0.3)}"/><path d="M240 470V560" stroke="${shade(f.shirt, -0.24)}" stroke-width="2.6"/><circle cx="240" cy="506" r="3.6" fill="${shade(f.shirt, -0.34)}"/><circle cx="240" cy="540" r="3.6" fill="${shade(f.shirt, -0.34)}"/>`);
  // Ears and head
  if (!["ghutra", "hijab"].includes(f.style)) p.push(`<ellipse cx="149" cy="236" rx="15" ry="25" fill="${s}"/><ellipse cx="331" cy="236" rx="15" ry="25" fill="${sh}"/><ellipse cx="149" cy="238" rx="7" ry="14" fill="${deep}" opacity=".35"/><ellipse cx="331" cy="238" rx="7" ry="14" fill="${deep}" opacity=".5"/>`);
  p.push(`<path d="M150 214C150 128 186 92 240 92S330 128 330 214C330 288 306 352 240 352S150 288 150 214Z" fill="url(#${id}s)"/>`);
  // Beard
  const g = `<g clip-path="url(#${id}h)">`;
  const bc = f.grey ? "#8d8a86" : shade(hair, 0.04);
  if (f.beard === "full") p.push(`${g}<path d="M146 236C160 262 172 276 190 282C206 270 274 270 290 282C308 276 320 262 334 236V360H146ZM212 300C222 308 258 308 268 300C262 294 218 294 212 300Z" fill="${bc}" fill-rule="evenodd"/></g>`);
  if (f.beard === "stubble") p.push(`${g}<path d="M146 240C160 266 172 280 190 284C206 272 274 272 290 284C308 280 320 266 334 240V360H146Z" fill="${hair}" opacity=".24"/></g>`);
  if (f.beard === "goatee") p.push(`${g}<path d="M200 282C214 270 266 270 280 282C286 300 282 330 270 352H210C198 330 194 300 200 282ZM214 299C224 307 256 307 266 299C260 293 220 293 214 299Z" fill="${bc}" fill-rule="evenodd"/></g>`);
  if (f.beard === "moustache") p.push(`<path d="M202 287C212 272 230 270 240 276C250 270 268 272 278 287C264 291 250 289 240 285C230 289 216 291 202 287Z" fill="${bc}"/>`);
  // Mouth, nose, eyes
  const lip = f.beard === "full" || f.beard === "goatee" ? shade("#a8574a", -0.05) : shade(s, -0.36);
  p.push(`<path d="M214 299C226 309 254 309 266 299" stroke="${lip}" stroke-width="5" stroke-linecap="round" fill="none"/>`);
  p.push(`<path d="M243 206C247 226 256 244 254 254C250 262 232 262 226 256" stroke="${deep}" stroke-width="4.4" stroke-linecap="round" stroke-linejoin="round" fill="none" opacity=".75"/>`);
  for (const x of [203, 277]) p.push(`<ellipse cx="${x}" cy="219" rx="15" ry="9.4" fill="#fbfaf7"/><circle cx="${x}" cy="219" r="8" fill="#2a1d18"/><circle cx="${x + 2.6}" cy="216.4" r="2.3" fill="#fff"/><path d="M${x - 16} 217C${x - 9} 208 ${x + 9} 208 ${x + 16} 217" stroke="${shade(hair, -0.1)}" stroke-width="3.4" fill="none" stroke-linecap="round"/>`);
  const brow = f.grey ? "#77736e" : hair === "#efece6" ? "#3a2f2a" : f.style === "hijab" ? "#3a2a24" : hair;
  p.push(`<path d="M182 199C190 189 212 188 223 195M257 195C268 188 290 189 298 199" stroke="${brow}" stroke-width="8" stroke-linecap="round" fill="none"/>`);
  if (f.glasses) p.push(`<g fill="#fff" fill-opacity=".14" stroke="#23262c" stroke-width="5"><rect x="177" y="201" width="52" height="38" rx="14"/><rect x="251" y="201" width="52" height="38" rx="14"/><path d="M229 215Q240 209 251 215M177 214L152 209M303 214L328 209" fill="none"/></g>`);
  // Hair and headwear
  if (f.style === "short") p.push(`<path d="M146 206C136 116 180 72 246 74C312 76 344 122 334 206C328 178 320 160 306 148C270 158 206 158 176 146C160 160 152 180 146 206Z" fill="${hair}"/><path d="M170 124C188 92 230 82 268 90C236 92 200 106 184 134Z" fill="${hairHi}" opacity=".6"/>`);
  if (f.style === "side") p.push(`<path d="M146 210C134 124 172 74 238 70C308 66 350 116 334 210C330 184 324 166 312 154C262 160 214 146 196 122C184 150 156 168 146 210Z" fill="${hair}"/><path d="M200 112C232 84 284 88 312 122C278 102 236 102 206 122Z" fill="${hairHi}" opacity=".6"/>`);
  if (f.style === "curly") {
    p.push(`<path d="M148 208C140 178 144 150 158 138C172 150 300 152 322 138C338 150 340 178 332 208C326 180 318 168 306 160H174C162 168 154 180 148 208Z" fill="${hair}"/>`);
    for (const [x, y, r] of [[164, 132, 25], [188, 104, 27], [222, 90, 28], [258, 90, 28], [292, 104, 27], [316, 132, 25], [210, 122, 27], [240, 116, 27], [272, 122, 27]]) p.push(`<circle cx="${x}" cy="${y}" r="${r}" fill="${hair}"/>`);
    for (const [x, y] of [[190, 96], [224, 80], [262, 82], [208, 112], [244, 106]]) p.push(`<path d="M${x - 9} ${y + 5}A10 10 0 0 1 ${x + 9} ${y + 2}" stroke="${hairHi}" stroke-width="3.6" fill="none" stroke-linecap="round" opacity=".7"/>`);
  }
  if (f.style === "bald") p.push(`<path d="M148 212C146 184 150 168 158 158C156 176 156 192 158 206ZM332 212C334 184 330 168 322 158C324 176 324 192 322 206Z" fill="${f.grey ? "#8d8a86" : hair}"/><path d="M190 116C206 102 226 98 244 100C226 104 210 112 200 126Z" fill="#fff" opacity=".2"/>`);
  if (f.style === "cap") p.push(`<path d="M148 214C146 196 148 184 152 174H328C332 184 334 196 332 214C326 200 322 190 316 184H164C158 190 154 200 148 214Z" fill="${hair}"/><path d="M144 178C140 104 184 64 240 64S340 104 336 178C300 166 180 166 144 178Z" fill="var(--cap,#2440f0)"/><path d="M240 64V168M190 78C176 104 170 136 170 170M290 78C304 104 310 136 310 170" stroke="#0e1f8f" stroke-opacity=".35" stroke-width="2.6" fill="none"/><path d="M136 184C170 160 310 160 344 184C352 194 344 202 332 198C300 186 180 186 148 198C136 202 128 194 136 184Z" fill="#1a31c4"/><circle cx="240" cy="66" r="7" fill="#1a31c4"/><circle cx="240" cy="124" r="19" fill="#fff"/><circle cx="240" cy="124" r="9.5" fill="none" stroke="#2440f0" stroke-width="4"/>`);
  if (f.style === "ghutra") p.push(`<path d="M126 236C116 128 168 66 240 66S364 128 354 236C350 190 338 160 322 146C290 128 190 128 158 146C142 160 130 190 126 236Z" fill="#faf9f5"/><path d="M126 236C130 190 142 160 158 146C150 210 146 300 112 420C96 420 88 430 84 440C92 380 124 320 126 236Z" fill="#fff"/><path d="M354 236C350 190 338 160 322 146C330 210 334 300 368 420C384 420 392 430 396 440C388 380 356 320 354 236Z" fill="#e9e6de"/><path d="M142 152C170 118 310 118 338 152" stroke="#17181b" stroke-width="13" fill="none" stroke-linecap="round"/><path d="M146 136C174 104 306 104 334 136" stroke="#222429" stroke-width="11" fill="none" stroke-linecap="round"/>`);
  if (f.style === "hijab") p.push(`<path d="M150 330C128 268 126 196 150 150C178 108 302 108 330 150C354 196 352 268 330 330C344 250 334 184 308 160C276 138 204 138 172 160C146 184 136 250 150 330Z" fill="${hair}"/><path d="M160 150C186 104 262 92 312 132C268 114 206 122 176 160Z" fill="${hairHi}" opacity=".6"/>`);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 560" width="480" height="560">${p.join("").replace(/var\(--cap,(#\w+)\)/g, "$1")}</svg>`;
}

const esc = (v: string) => v.replace(/&/g, "&amp;").replace(/</g, "&lt;");

/** A plain card marked SAMPLE. It does not copy the look of any official card. */
export function card(o: { title: string; titleAr: string; name: string; nameAr?: string; rows: [string, string][]; tint: string; photo?: string; back?: boolean }): string {
  const W = 1012;
  const H = 638;
  const t = o.tint;
  const mark = `<g transform="rotate(-24 506 340)" fill="${t}" opacity=".1" font-family="Archivo, sans-serif" font-weight="800" font-size="120" text-anchor="middle"><text x="506" y="250">SAMPLE</text><text x="506" y="420">SAMPLE</text><text x="506" y="590">SAMPLE</text></g>`;
  const head = `<path d="M0 0H${W}V118H0Z" fill="${t}"/><path d="M${W - 300} 0H${W}V118H${W - 240}Z" fill="#fff" opacity=".12"/><text x="44" y="74" fill="#fff" font-size="40" font-weight="700" font-family="Archivo, sans-serif">${esc(o.title)}</text><text x="${W - 44}" y="76" fill="#fff" font-size="38" font-weight="600" text-anchor="end" font-family="Alexandria, sans-serif">${esc(o.titleAr)}</text>`;
  let body: string;
  if (o.back) {
    let lines = "";
    for (let i = 0; i < 46; i++) lines += `<path d="M${64 + i * 19.3} 470V${560 - (i % 3 ? 0 : 0)}" stroke="#1a1c20" stroke-width="${[3, 7, 4, 10, 5, 2][(i * 7 + 3) % 6]}"/>`;
    body = `<path d="M0 150H${W}V232H0Z" fill="#22252b"/>${o.rows.map(([k, v], i) => `<text x="64" y="${298 + i * 58}" font-size="25" fill="#6a707b" font-family="Archivo, sans-serif">${esc(k)}</text><text x="380" y="${298 + i * 58}" font-size="30" font-weight="600" fill="#1a1c20" font-family="Archivo, Alexandria, sans-serif">${esc(v)}</text>`).join("")}${lines}`;
  } else {
    body = `<clipPath id="ph"><rect x="44" y="154" width="250" height="308" rx="16"/></clipPath><rect x="44" y="154" width="250" height="308" rx="16" fill="#dfe2e8"/>${o.photo ? `<image href="${o.photo}" x="44" y="154" width="264" height="308" preserveAspectRatio="xMidYMid slice" clip-path="url(#ph)"/>` : ""}` +
      `<text x="336" y="196" font-size="38" font-weight="700" fill="#14161b" font-family="Archivo, sans-serif">${esc(o.name)}</text>${o.nameAr ? `<text x="336" y="246" font-size="34" font-weight="600" fill="#14161b" font-family="Alexandria, sans-serif">${esc(o.nameAr)}</text>` : ""}` +
      o.rows.map(([k, v], i) => {
        const x = 336 + (i % 2) * 330;
        const y = 304 + Math.floor(i / 2) * 92;
        return `<text x="${x}" y="${y}" font-size="23" fill="#6a707b" font-family="Archivo, sans-serif">${esc(k)}</text><text x="${x}" y="${y + 37}" font-size="32" font-weight="650" fill="#14161b" font-family="Archivo, Alexandria, sans-serif">${esc(v)}</text>`;
      }).join("") +
      `<rect x="44" y="500" width="76" height="58" rx="10" fill="#d9b45a"/><path d="M44 520H72V540H44M120 520H92V540H120M72 500V520M92 500V520M72 558V540M92 558V540" stroke="#9c7a27" stroke-width="3" fill="none"/>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fdfdfc"/><stop offset="1" stop-color="${shade(t, 0.86)}"/></linearGradient></defs><path d="M0 0H${W}V${H}H0Z" fill="url(#bg)"/>${mark}${head}${body}<text x="${W - 44}" y="${H - 34}" text-anchor="end" font-size="22" fill="${t}" font-weight="600" font-family="Archivo, sans-serif">SAMPLE, NOT A REAL DOCUMENT</text></svg>`;
}

/** A picture of a car as if taken with a phone in the company yard. */
export function carPhoto(o: { body: string; color: string; plate: string; view: "side" | "other" | "front" | "rear" | "km"; damage?: number; km?: number; stamp: string; warm?: boolean }): string {
  const W = 1280;
  const H = 960;
  const hex = paintHex(o.color);
  const stamp = `<text x="${W - 34}" y="${H - 34}" text-anchor="end" font-size="34" font-weight="600" fill="#ffd34d" stroke="#3a2c00" stroke-width="1.2" font-family="Archivo, sans-serif">${esc(o.stamp)}</text>`;
  if (o.view === "km") {
    const digits = String(o.km ?? 0).padStart(6, "0");
    let ticks = "";
    for (let i = 0; i <= 22; i++) {
      const a = ((-214 + i * 11.3) * Math.PI) / 180;
      const long = i % 2 === 0;
      ticks += `<path d="M${640 + Math.cos(a) * 330} ${500 + Math.sin(a) * 330}L${640 + Math.cos(a) * (long ? 292 : 308)} ${500 + Math.sin(a) * (long ? 292 : 308)}" stroke="${i > 16 ? "#ff6a55" : "#eef1f6"}" stroke-width="${long ? 8 : 4}"/>`;
      if (long) ticks += `<text x="${640 + Math.cos(a) * 248}" y="${512 + Math.sin(a) * 248}" fill="#dfe4ec" font-size="36" font-weight="600" text-anchor="middle" font-family="Archivo, sans-serif">${i * 10}</text>`;
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><defs><radialGradient id="d"><stop stop-color="#2b313c"/><stop offset="1" stop-color="#0d1015"/></radialGradient></defs><path d="M0 0H${W}V${H}H0Z" fill="#17191e"/><path d="M0 170C260 40 1020 40 ${W} 170V${H}H0Z" fill="#23262d"/><circle cx="640" cy="500" r="386" fill="#0a0c10"/><circle cx="640" cy="500" r="366" fill="url(#d)" stroke="#5a6270" stroke-width="6"/>${ticks}<path d="M640 500L${640 + Math.cos(-3.735) * 280} ${500 + Math.sin(-3.735) * 280}" stroke="#ff5a43" stroke-width="11" stroke-linecap="round"/><circle cx="640" cy="500" r="30" fill="#e9ecf1"/><rect x="476" y="610" width="328" height="92" rx="14" fill="#05070a" stroke="#4a525f" stroke-width="3"/><text x="620" y="678" fill="#bff3ff" font-size="62" font-weight="600" text-anchor="middle" letter-spacing="7" font-family="Archivo, sans-serif">${digits}</text><text x="768" y="676" fill="#7fa9b5" font-size="28" text-anchor="middle" font-family="Archivo, sans-serif">km</text>${stamp}</svg>`;
  }
  const car = drawCar(o.body, hex, "c");
  const zoom = { side: 4.7, other: 4.7, front: 9.2, rear: 9.2 }[o.view];
  const flip = o.view === "other";
  const cx = o.view === "front" ? car.width * 0.8 : o.view === "rear" ? car.width * 0.19 : car.width / 2;
  const ground = 760;
  // Marks and dents sit on the doors and the bumper.
  let marks = "";
  if (o.damage) {
    const dark = shade(hex, -0.42);
    const light = shade(hex, 0.75);
    const w = car.width;
    const h = car.height;
    marks += `<path d="M${w * 0.4} ${h * 0.58}l27 -3M${w * 0.42} ${h * 0.62}l17 -1.8M${w * 0.47} ${h * 0.555}l12 -1.3" stroke="${light}" stroke-width=".8" stroke-linecap="round"/><path d="M${w * 0.4} ${h * 0.59}l27 -3" stroke="${dark}" stroke-width=".5"/>`;
    if (o.damage > 1) marks += `<path d="M${w * 0.925} ${h * 0.65}l11 2.6M${w * 0.915} ${h * 0.69}l13 2M${w * 0.93} ${h * 0.73}l8 .8" stroke="${light}" stroke-width=".9" stroke-linecap="round"/><path d="M${w * 0.92} ${h * 0.67}l12 2.4M${w * 0.925} ${h * 0.71}l10 1.4" stroke="${dark}" stroke-width=".8" stroke-linecap="round"/><ellipse cx="${w * 0.95}" cy="${h * 0.69}" rx="8" ry="5" fill="${dark}" opacity=".28"/>`;
  }
  const sky = o.warm ? ["#f7d9b0", "#f3e6d0"] : ["#a9cdf2", "#e6eef4"];
  const wall = o.warm ? "#d9b98c" : "#e0d3bd";
  let bricks = "";
  for (let y = 0; y < 6; y++) bricks += `<path d="M0 ${330 + y * 54}H${W}" stroke="#000" stroke-opacity=".055" stroke-width="3"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop stop-color="${sky[0]}"/><stop offset="1" stop-color="${sky[1]}"/></linearGradient><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#8b8d92"/><stop offset="1" stop-color="#5e6167"/></linearGradient><filter id="soft"><feGaussianBlur stdDeviation="14"/></filter></defs>` +
    `<path d="M0 0H${W}V330H0Z" fill="url(#s)"/><path d="M0 276H${W}V660H0Z" fill="${wall}"/>${bricks}<path d="M0 262H${W}V288H0Z" fill="${shade(wall, -0.16)}"/>` +
    (o.view === "side" || o.view === "other" ? `<rect x="${flip ? 90 : 930}" y="330" width="250" height="330" rx="6" fill="#6f7f8e"/><path d="M${flip ? 90 : 930} 386h250M${flip ? 90 : 930} 442h250M${flip ? 90 : 930} 498h250M${flip ? 90 : 930} 554h250M${flip ? 90 : 930} 610h250" stroke="#5a6875" stroke-width="5"/>` : "") +
    `<path d="M0 650H${W}V${H}H0Z" fill="url(#g)"/><path d="M0 646H${W}V662H0Z" fill="#c9c4b8"/><path d="M120 ${H}L230 680M${W - 120} ${H}L${W - 230} 680" stroke="#f1efe8" stroke-width="13" opacity=".75"/>` +
    `<ellipse cx="640" cy="${ground + 6}" rx="${Math.min(660, (car.width / 2) * zoom)}" ry="30" fill="#000" opacity=".42" filter="url(#soft)"/>` +
    `<g transform="translate(640 ${ground}) scale(${flip ? -zoom : zoom} ${zoom}) translate(${-cx} ${-(car.height - 5)})">${car.svg}${marks}</g>` +
    (o.view === "front" || o.view === "rear" ? `<g transform="translate(${o.view === "front" ? 1040 : 60} ${ground - 190})"><rect width="180" height="90" rx="9" fill="#fdfdfb" stroke="#1b1d21" stroke-width="4"/><text x="90" y="60" text-anchor="middle" font-size="38" font-weight="700" fill="#15171b" font-family="Archivo, sans-serif">${esc(o.plate)}</text></g>` : "") +
    `<path d="M0 0H${W}V${H}H0Z" fill="${o.warm ? "#ff9d3c" : "#fff"}" opacity="${o.warm ? 0.06 : 0.03}"/>${stamp}</svg>`;
}

/** A shop receipt marked SAMPLE. */
export function receipt(o: { shop: string; lines: [string, number][]; date: string; no: string }): string {
  const total = o.lines.reduce((a, l) => a + l[1], 0);
  const H = 520 + o.lines.length * 46;
  const row = (y: number, a: string, b: string, bold = false) => `<text x="40" y="${y}" font-size="25" ${bold ? 'font-weight="700"' : ""}>${esc(a)}</text><text x="560" y="${y}" font-size="25" text-anchor="end" ${bold ? 'font-weight="700"' : ""}>${esc(b)}</text>`;
  let zig = `M0 ${H - 14}`;
  for (let x = 0; x < 600; x += 20) zig += `L${x + 10} ${H}L${x + 20} ${H - 14}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-60 -50 720 ${H + 100}" width="720" height="${H + 100}"><path d="M-60 -50H660V${H + 50}H-60Z" fill="#b9a68a"/><path d="M0 0H600V${H - 14}${zig.replace("M0", "L600 " + (H - 14) + "M0")}V0Z" fill="#fff"/><path d="M0 0H600V${H - 14}H0Z" fill="#fff"/><g fill="#22252b" font-family="Archivo, sans-serif"><text x="300" y="70" font-size="38" font-weight="750" text-anchor="middle">${esc(o.shop)}</text><text x="300" y="108" font-size="23" text-anchor="middle">Riyadh · Receipt ${esc(o.no)}</text><text x="300" y="140" font-size="23" text-anchor="middle">${esc(o.date)}</text><path d="M40 168H560" stroke="#22252b" stroke-width="2" stroke-dasharray="7 7"/>${o.lines.map((l, i) => row(212 + i * 46, l[0], l[1].toFixed(2))).join("")}<path d="M40 ${200 + o.lines.length * 46}H560" stroke="#22252b" stroke-width="2" stroke-dasharray="7 7"/>${row(250 + o.lines.length * 46, "Before VAT", (total / 1.15).toFixed(2))}${row(292 + o.lines.length * 46, "VAT 15%", (total - total / 1.15).toFixed(2))}${row(342 + o.lines.length * 46, "Total SAR", total.toFixed(2), true)}<text x="300" y="${430 + o.lines.length * 46}" font-size="34" font-weight="800" text-anchor="middle" fill="#c0392b" opacity=".7">SAMPLE</text></g></svg>`;
}
