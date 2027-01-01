/**
 * Fills an empty database with a made-up company: people, cars, papers and three months of petty cash.
 * It uses the same functions as the pages, so every balance is a real result of the entries.
 *
 *   DATABASE_URL=... npm run db:demo
 */
import type { DocumentType, Prisma } from "@prisma/client";
import bcrypt from "bcryptjs";
import sharp from "sharp";
import { audit } from "../../src/lib/audit";
import { checkCar, giveCar, takeBackCar } from "../../src/lib/cars";
import { askForCash, cashInHand, closeBox, confirmCash, countBox, giveCash, NOTES, spend, undoEntry, type CashActor, type SpendInput } from "../../src/lib/cash";
import { addMonths, currentPeriod, isoDay, todayUTC } from "../../src/lib/dates";
import { db } from "../../src/lib/db";
import { fmtDate } from "../../src/lib/format";
import { dueFor, getBalancesFor, giveLoan, recordCharge, recordSalaryPayment } from "../../src/lib/ledger";
import { D } from "../../src/lib/money";
import type { Mark } from "../../src/lib/cars/marks";
import { addCost } from "../../src/lib/costs";
import { startMove, tickTask } from "../../src/lib/costs/moves";
import { BUILT_IN } from "../../src/lib/lists";
import { owedTotal } from "../../src/lib/salary/check";
import { acceptPoint, approveSheet, decide, owedNow, uploadSalarySheet } from "../../src/lib/salary/service";
import { storeFile } from "../../src/lib/storage";
import { card, carPhoto, portrait, receipt } from "./draw";
import { DRIVERS, TEAM, type TeamKey } from "./people";
import { demoSheet, type SheetLine } from "./report";

const ORG = "Rimal Riders";
const PASSWORD = process.env.DEMO_PASSWORD || "demo1234";
const DAY = 86_400_000;
const today = todayUTC();
const P = currentPeriod();
const P1 = addMonths(P, -1);
const P2 = addMonths(P, -2);
const started = Date.now();
const pair = (list: "PHOTO" | "ITEM" | "PART" | "GEAR", key: string) => { const [, label, labelAr] = BUILT_IN[list].find(([k]) => k === key)!; return { key, label, labelAr }; };
const day = (n: number) => new Date(today.getTime() + n * DAY);
/** The day each date was meant to be, so that what is pressed into one day still happens in its order. */
const meant = new WeakMap<Date, number>();
/** Day `d` of a month, never after today. In a young month the days are pressed together. */
const on = (period: string, d: number) => {
  const now = today.getUTCDate();
  const real = period === P && now < 30 ? Math.max(1, Math.round((d * now) / 30)) : d;
  const date = new Date(`${period}-${String(real).padStart(2, "0")}T00:00:00.000Z`);
  meant.set(date, d);
  return date;
};
const jpeg = (svg: string, width?: number) => {
  const s = sharp(Buffer.from(svg));
  return (width ? s.resize(width) : s).jpeg({ quality: 82 }).toBuffer();
};

/** Numbers that fail the check digit on purpose, so they can never belong to a real person. */
function iqamaOf(i: number): string {
  for (let n = 2_000_000_100 + i * 137; ; n++) {
    const s = String(n);
    const luhn = [...s].reverse().reduce((a, c, k) => a + (k % 2 ? ((+c * 2) % 10) + Math.floor((+c * 2) / 10) : +c), 0);
    if (luhn % 10) return s;
  }
}
const ibanOf = (i: number) => {
  const bban = `99${String(5_000_000 + i * 7919).padStart(18, "0")}`; // bank 99 does not exist
  const rest = [...`${bban}281000`].reduce((a, c) => (a * 10 + +c) % 97, 0);
  return `SA${String(98 - rest).padStart(2, "0")}${bban}`;
};

const CARS = [
  ["accent", "RML", "4821 KRB", "Hyundai", "Accent", 2023, "White", "SEDAN", 190, 240],
  ["yaris", "RML", "7136 DSL", "Toyota", "Yaris", 2022, "Silver", "SEDAN", 38, 122],
  ["pegas", "RML", "2950 HTA", "Kia", "Pegas", 2024, "Red", "SEDAN", 402, 402],
  ["dzire", "RML", "6604 GNB", "Suzuki", "Dzire", 2023, "Blue", "SEDAN", 260, -6],
  ["sunny", "RML", "3372 XEK", "Nissan", "Sunny", 2021, "Grey", "SEDAN", 88, 210],
  ["rush", "RML", "9018 JRS", "Toyota", "Rush", 2022, "White", "SUV", 311, 95],
  ["picanto", "RML", "5543 LUD", "Kia", "Picanto", 2023, "Yellow", "HATCHBACK", 505, 140],
  ["i10", "RML", "1287 VBA", "Hyundai", "Grand i10", 2022, "Orange", "HATCHBACK", 160, 160],
  ["hilux", "RML", "8459 TKG", "Toyota", "Hilux", 2020, "White", "PICKUP", 71, 280],
  ["h1", "RML", "6120 NAZ", "Hyundai", "H-1", 2019, "Silver", "VAN", 130, 33],
  ["corolla", "RML", "2714 BDE", "Toyota", "Corolla", 2021, "Black", "SEDAN", 220, 220],
  ["pegas2", "WHA", "3905 SLH", "Kia", "Pegas", 2024, "White", "SEDAN", 350, 350],
  ["accent2", "WHA", "7748 ETR", "Hyundai", "Accent", 2022, "Beige", "SEDAN", 12, 77],
  ["boxer", "WHA", "5061 RKD", "Bajaj", "Boxer", 2023, "Red", "MOTORCYCLE", 199, 199],
] as const;
type CarKey = (typeof CARS)[number][0];

const PAPERS: Partial<Record<DocumentType, { title: string; titleAr: string; tint: string }>> = {
  IQAMA: { title: "Residence card", titleAr: "هوية مقيم", tint: "#1d6b4f" },
  LIGHT_TRANSPORT_LICENSE: { title: "Driving licence", titleAr: "رخصة قيادة", tint: "#2a5c9a" },
  PRIVATE_LICENSE: { title: "Driving licence", titleAr: "رخصة قيادة", tint: "#2a5c9a" },
  TGA_DRIVER_CARD: { title: "Driver card", titleAr: "بطاقة سائق", tint: "#6a3fa0" },
  PASSPORT: { title: "Passport", titleAr: "جواز سفر", tint: "#7a2436" },
  WORK_CONTRACT: { title: "Work contract", titleAr: "عقد عمل", tint: "#4a4f5a" },
  MEDICAL: { title: "Health card", titleAr: "شهادة صحية", tint: "#0c7c8c" },
};

async function main() {
  const existing = await db.organization.findFirst();
  if (existing) {
    console.log(existing.name === ORG ? "The sample company is already there." : "This database already has a company in it. The sample needs an empty database.");
    return;
  }

  // ─── Company, apps and accounts ───────────────────────────────────────────
  const org = await db.organization.create({ data: { name: ORG, createdAt: day(-420) } });
  const organizationId = org.id;
  const save = (name: string, bytes: Buffer) => storeFile(organizationId, name, bytes).then((f) => f.id);
  const logo = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512"><path d="M0 0H512V512H0Z" fill="#fff"/><circle cx="256" cy="200" r="92" fill="#ffb21a"/><path d="M40 330C130 214 214 236 286 300C346 352 412 352 472 300V400C472 430 452 448 424 448H88C60 448 40 430 40 400Z" fill="#2440f0"/><path d="M40 392C140 306 236 334 316 380C372 412 424 408 472 380V400C472 430 452 448 424 448H88C60 448 40 430 40 400Z" fill="#14279f"/></svg>`;
  await db.organization.update({ where: { id: org.id }, data: { logoFileId: await save("logo.png", await sharp(Buffer.from(logo)).png().toBuffer()) } });

  const companies = {
    RML: await db.company.create({ data: { organizationId, code: "RML", nameEn: "Rimal Riders Co.", nameAr: "شركة رمال للتوصيل", crNumber: "1010000000", unifiedNumber: "7000000000", vatNumber: "300000000000003", tgaLicenseNumber: "38/00000011", tgaLicenseCity: "Riyadh", tgaLicenseExpiry: day(286), bankName: "Sample Bank", iban: ibanOf(900), address: "Olaya, Riyadh" } }),
    WHA: await db.company.create({ data: { organizationId, code: "WHA", nameEn: "Waha Delivery Co.", nameAr: "شركة واحة التوصيل", crNumber: "1011000000", unifiedNumber: "7000000001", tgaLicenseNumber: "38/00000024", tgaLicenseCity: "Al Kharj", tgaLicenseExpiry: day(41), bankName: "Sample Bank", iban: ibanOf(901), address: "King Fahd Road, Al Kharj" } }),
  };
  const platforms = new Map<string, string>();
  for (const [code, name] of [["HUNGERSTATION", "HungerStation"], ["KEETA", "Keeta"], ["JAHEZ", "Jahez"], ["TOYOU", "ToYou"], ["MRSOOL", "Mrsool"], ["NINJA", "Ninja"], ["NOON", "Noon"]]) {
    platforms.set(code, (await db.platform.create({ data: { organizationId, code, name } })).id);
  }
  for (const c of Object.values(companies)) {
    await db.payRule.create({ data: { companyId: c.id, platformId: platforms.get("HUNGERSTATION")!, name: "HungerStation standard", effectiveFrom: new Date("2026-01-01"), config: { activeOrderRate: 8, inactiveOrderRate: 6, activeKmRate: 1.15, inactiveKmRate: 0.9, carRentPerDay: 26.67, includeBonusWallet: true } } });
  }

  const passwordHash = await bcrypt.hash(PASSWORD, 10);
  const staff = {} as Record<TeamKey, CashActor>;
  for (const [i, m] of TEAM.entries()) {
    const u = await db.user.create({
      data: {
        organizationId, name: m.name, email: m.email, phone: m.phone, role: m.role, passwordHash, createdAt: new Date(day(-400).getTime() + i * 60_000),
        photoFileId: await save(`${m.key}.jpg`, await jpeg(portrait(m.face))), lastSeenAt: new Date(started - (i * 47 + 6) * 60_000),
        ...(m.key === "supervisor" ? { customRights: true, rights: ["drivers.edit", "documents.edit", "cars.edit", "cash.hold"] } : {}),
      },
    });
    staff[m.key] = { organizationId, userId: u.id, name: u.name, canGive: ["owner", "manager"].includes(m.key) };
  }

  // ─── Drivers and their papers ─────────────────────────────────────────────
  const drivers = new Map<string, { id: string; name: string; iqama: string; app?: string }>();
  for (const [i, d] of DRIVERS.entries()) {
    const face = d.face ? await jpeg(portrait(d.face)) : null;
    const photo = face ? `data:image/jpeg;base64,${face.toString("base64")}` : undefined;
    const iqama = iqamaOf(i);
    const joined = day(d.status === "ONBOARDING" ? -4 : -(120 + ((i * 53) % 260)));
    const mobile = `+96652000${String(1100 + i * 37).slice(-4)}`;
    const row = await db.driver.create({
      data: {
        companyId: companies[d.company].id, employeeCode: `${d.company}-${String(101 + i)}`, fullNameEn: d.en, fullNameAr: d.ar, iqamaNumber: iqama, iqamaLast4: iqama.slice(-4),
        nationality: d.nationality, dateOfBirth: new Date(d.born), gender: "Male", phone: mobile, whatsapp: mobile, city: d.city, occupationOnIqama: d.job, passportNumber: `SMP${1000 + i * 91}`,
        bankName: "Sample Bank", iban: ibanOf(i), status: d.status ?? "ACTIVE", statusNote: d.status === "ON_LEAVE" ? "Yearly leave, back next month" : d.status === "EXITED" ? "Moved to another company" : null,
        nafathStatus: d.status === "ONBOARDING" ? "PENDING" : "DONE", joinDate: joined, exitDate: d.status === "EXITED" ? day(-94) : null, createdAt: new Date(joined.getTime() + 8 * 3_600_000),
        photoFileId: face ? await save(`${d.key}.jpg`, face) : null, emergencyContactName: i % 3 ? null : "Brother", emergencyContactPhone: i % 3 ? null : `+96652000${2200 + i}`,
        languages: d.nationality === "Pakistan" ? "Urdu, English" : d.nationality === "Bangladesh" ? "Bengali, Arabic" : "Arabic, English", bloodGroup: ["O+", "A+", "B+", "AB+"][i % 4], uniformSize: ["M", "L", "XL"][i % 3], shift: ["Evening", "Full day"][i % 2], workArea: d.city === "Riyadh" ? ["Olaya", "Malaz", "Yasmin"][i % 3] : "Centre",
        payMethod: i % 5 === 4 ? "CASH" : "BANK_TRANSFER", supervisorId: staff.supervisor.userId, contractEnd: d.contract ? day(d.contract) : null,
        needsReview: d.key === "tariq", reviewReason: d.key === "tariq" ? "The iqama photo is not clear. Take it again." : null,
        statusHistory: { create: [{ toStatus: "ONBOARDING", changedAt: new Date(joined.getTime() - 6 * DAY) }, ...(d.status === "ONBOARDING" ? [] : [{ fromStatus: "ONBOARDING" as const, toStatus: "ACTIVE" as const, changedAt: joined }]),
          ...(d.status === "ON_LEAVE" ? [{ fromStatus: "ACTIVE" as const, toStatus: "ON_LEAVE" as const, note: "Yearly leave, back next month", changedAt: day(-24) }] : []), ...(d.status === "EXITED" ? [{ fromStatus: "ACTIVE" as const, toStatus: "EXITED" as const, note: "Moved to another company", changedAt: day(-94) }] : [])] },
      },
    });
    await db.auditLog.create({ data: { organizationId, userId: staff.supervisor.userId, action: "create", entity: "Driver", entityId: row.id, data: { name: d.en }, createdAt: new Date(joined.getTime() - 6 * DAY) } });
    drivers.set(d.key, { id: row.id, name: d.en, iqama, app: d.app });
    if (d.app) await db.platformAccount.create({ data: { companyId: companies[d.company].id, platformId: platforms.get("HUNGERSTATION")!, driverId: row.id, externalId: d.app, city: d.city, vehicleType: "Car", startDate: joined, status: d.status === "EXITED" ? "CLOSED" : "ACTIVE" } });
    if (i % 4 === 0 && d.app) await db.platformAccount.create({ data: { companyId: companies[d.company].id, platformId: platforms.get("KEETA")!, driverId: row.id, externalId: `KT${70_000 + i * 13}`, city: d.city, startDate: day(-60) } });

    const light = d.job.startsWith("Light");
    const papers: [DocumentType, number | undefined, string, number][] = [
      ["IQAMA", d.iqama, iqama, 365], [light ? "LIGHT_TRANSPORT_LICENSE" : "PRIVATE_LICENSE", d.licence, iqama, 1825], ["TGA_DRIVER_CARD", d.tga, `38.${String(11_000 + i * 31).padStart(8, "0")}`, 365],
      ["PASSPORT", d.passport, `SMP${1000 + i * 91}`, 1825], ["WORK_CONTRACT", d.contract, `C-${2026_000 + i}`, 365], ["MEDICAL", d.medical, `H-${7000 + i}`, 365],
    ];
    for (const [type, left, number, term] of papers) {
      if (left === undefined) continue;
      const p = PAPERS[type]!;
      const expiry = day(left);
      const base = { title: p.title, titleAr: p.titleAr, tint: p.tint, name: d.en, nameAr: d.ar };
      const twoSides = ["IQAMA", "LIGHT_TRANSPORT_LICENSE", "PRIVATE_LICENSE", "TGA_DRIVER_CARD"].includes(type);
      await db.driverDocument.create({
        data: {
          driverId: row.id, type, number, issueDate: day(left - term), expiryDate: expiry, verified: left > -20 && d.key !== "tariq", createdAt: joined,
          fileId: await save(`${d.key}-${type.toLowerCase()}.jpg`, await jpeg(card({ ...base, photo, rows: [["Number", number], ["Nationality", d.nationality], ["Date of birth", fmtDate(d.born, "en", "medium")], ["Expires", fmtDate(expiry, "en", "medium")]] }))),
          backFileId: twoSides ? await save(`${d.key}-${type.toLowerCase()}-back.jpg`, await jpeg(card({ ...base, back: true, rows: [["Holder", d.en], ["Employer", companies[d.company].nameEn], ["Job", d.job]] }))) : null,
        },
      });
      // Last year's iqama stays in the file as history.
      if (type === "IQAMA" && i % 3 === 0 && left < 365) await db.driverDocument.create({ data: { driverId: row.id, type, number, issueDate: day(left - 730), expiryDate: day(left - 365), verified: true, replacedAt: day(left - 372), createdAt: day(left - 730) } });
    }
  }

  // ─── Cars ─────────────────────────────────────────────────────────────────
  const cars = new Map<CarKey, { id: string; plate: string; color: string; body: string }>();
  for (const [i, [key, company, plate, make, model, year, color, body, reg, ins]] of CARS.entries()) {
    const c = await db.vehicle.create({
      data: {
        companyId: companies[company].id, plateNumber: plate, make, model, year, color, bodyType: body, registrationType: body === "PICKUP" || body === "VAN" ? "Transport" : "Private", seats: body === "MOTORCYCLE" ? 2 : 5,
        chassisNumber: `SAMPLE${String(100_000 + i * 311)}`, registrationExpiry: day(reg), insuranceExpiry: day(ins), insuranceCompany: "Sample Insurance", insurancePolicy: `P-${88_000 + i}`, dailyRent: body === "MOTORCYCLE" ? 12 : 26.67, createdAt: day(-390 + i),
        fuelType: body === "PICKUP" ? "DIESEL" : "PETROL91", gearbox: body === "MOTORCYCLE" || body === "PICKUP" ? "MANUAL" : "AUTO", serviceEveryKm: 10_000, trackerId: `SMP-TRK-${2000 + i * 7}`, keys: 2, parkedAt: "Office",
        inspectionExpiry: year < 2023 ? day(60 + i * 23) : null, permitExpiry: body === "VAN" || body === "PICKUP" ? day(140 + i) : null,
        ...(i % 4 === 2 ? { ownership: "RENTED", rentedFrom: "Sample Car Rental", rentPerMonth: 1450, rentEnds: day(75 + i * 11) } : { ownership: "OWNED", boughtOn: day(-600 - i * 40), boughtFor: body === "MOTORCYCLE" ? 7900 : 41_000 + i * 900 }),
      },
    });
    cars.set(key, { id: c.id, plate, color, body });
  }

  // ─── What happened, day by day ────────────────────────────────────────────
  const events: { at: Date; date: number; order: number; run: (at: Date) => Promise<unknown> }[] = [];
  const at = (date: Date, hour: number, run: (at: Date) => Promise<unknown>) => {
    const t = new Date(Math.min(date.getTime() + hour * 3_600_000, started - 60_000 - Math.random() * 600_000));
    events.push({ at: t, date: date.getTime(), order: (meant.get(date) ?? 0) * 24 + hour, run });
  };
  const who = (k: string) => drivers.get(k)!.id;

  const photos = async (key: CarKey, when: Date, damage: number, km: number, views: readonly ("side" | "other" | "front" | "rear" | "km")[] = ["front", "rear", "other", "side", "km"]) => {
    const c = cars.get(key)!;
    const stamp = new Date(when.getTime() + 3 * 3_600_000).toISOString().slice(0, 16).replace("T", " ");
    const warm = when.getUTCHours() > 11;
    const PLACE = { side: "RIGHT", other: "LEFT", front: "FRONT", rear: "BACK", km: "DASH" } as const;
    return Promise.all(views.map(async (view) => {
      const { key: slot, label, labelAr } = pair("PHOTO", PLACE[view]);
      return { slot, label, labelAr, fileId: await save(`${c.plate}-${view}.jpg`, await jpeg(carPhoto({ body: c.body, color: c.color, plate: c.plate, view, damage, km, stamp, warm }), 960)) };
    }));
  };
  type State = readonly [condition: "GOOD" | "MINOR" | "DAMAGED", km: number, note?: string];
  /** The same mark keeps its id, so the system knows since when it is there. */
  const marksOf = (key: CarKey, s: State): Mark[] => {
    const one = (id: string, zone: Mark["zone"], x: number, y: number, kind: Mark["kind"], size: Mark["size"], note: string | null = null): Mark => ({ id: `${key}-${id}`, zone, x, y, kind, size, note, since: null });
    if (s[0] === "GOOD") return [];
    const old = [one("door", "RIGHT", 0.56, 0.52, "SCRATCH", "S", s[0] === "MINOR" ? (s[2] ?? null) : null)];
    return s[0] === "MINOR" ? old : [...old, one("bumper", "FRONT", 0.5, 0.74, "BROKEN", "L", "Bumper"), one("lamp", "FRONT", 0.2, 0.56, "CRACK", "M", "Right lamp")];
  };
  const drive = (key: CarKey, driver: string, from: number, given: State, opts: { terms?: { purpose?: string; returnBy?: Date; kmPerDay?: number }; checks?: (readonly [day: number, ...State])[]; back?: readonly [day: number, ...State]; workshop?: boolean; charge?: number } = {}) => {
    let assignmentId = "";
    const mark = { GOOD: 0, MINOR: 1, DAMAGED: 2 } as const;
    const state = async (t: Date, s: State, views?: readonly ("side" | "other" | "front" | "rear" | "km")[]) => ({ at: t, condition: s[0], odometerKm: s[1], note: s[2], photos: await photos(key, t, mark[s[0]], s[1], views), marks: marksOf(key, s), fuel: 2 + ((s[1] + key.length) % 7), clean: s[0] === "GOOD" ? "CLEAN" : "NORMAL", place: "Office",
      parts: ["TYRES", "BRAKES", "LIGHTS", "AC", "ENGINE", "GLASS", "SEATS", "BATTERY"].map((k, i) => ({ ...pair("PART", k), state: s[0] === "DAMAGED" && k === "LIGHTS" ? ("DAMAGED" as const) : s[1] > 60_000 && i === s[1] % 8 ? ("MINOR" as const) : ("GOOD" as const) })),
      items: ["KEY", "KEY2", "REG", "INS", "SPARE", "JACK", "TRIANGLE", "EXT", "MATS", "HOLDER"].map((k) => ({ ...pair("ITEM", k), ok: !(k === "KEY2" && s[0] !== "GOOD") && !(k === "TRIANGLE" && s[0] === "DAMAGED") })) });
    at(day(from), 6 + (Math.abs(from) % 9), async (t) => {
      assignmentId = (await giveCar(staff.supervisor, { vehicleId: cars.get(key)!.id, driverId: who(driver), ...opts.terms, ...(await state(t, given)) })).id;
    });
    for (const [d, ...s] of opts.checks ?? []) at(day(d), 8, async (t) => checkCar(staff.supervisor, { assignmentId, ...(await state(t, s, ["front", "side", "km"])) }));
    if (opts.back) {
      const [d, ...s] = opts.back;
      at(day(d), 13, async (t) => takeBackCar(staff.supervisor, { assignmentId, toWorkshop: opts.workshop ?? false, charge: opts.charge ? D(opts.charge) : null, ...(await state(t, s, ["front", "rear", "other", "side", "km"])) }));
    }
  };
  drive("accent", "karim", -300, ["GOOD", 18_240], { back: [-95, "GOOD", 31_870] });
  drive("accent", "imran", -93, ["GOOD", 31_905, "Full tank, spare tyre in the boot"], { checks: [[-6, "MINOR", 42_310, "Small scratch on the right door"]] });
  drive("yaris", "rafiq", -171, ["MINOR", 52_110, "Old mark on the door"], { checks: [[-20, "MINOR", 61_480]] });
  drive("pegas", "sunil", -200, ["GOOD", 2_140], { back: [-24, "GOOD", 19_660] });
  drive("pegas", "mahmoud", -22, ["GOOD", 19_672]);
  drive("dzire", "biniam", -128, ["GOOD", 24_900], { checks: [[-11, "GOOD", 37_020]] });
  drive("sunny", "arjun", -141, ["MINOR", 71_300, "Scratch on the driver's door"]);
  drive("rush", "yahya", -88, ["GOOD", 40_020], { terms: { kmPerDay: 90 }, checks: [[-3, "GOOD", 49_770]] });
  drive("picanto", "hamza", -60, ["GOOD", 12_450]);
  drive("i10", "bishal", -49, ["GOOD", 33_080], { terms: { purpose: "REPLACEMENT", returnBy: day(-2) } });
  drive("h1", "eltayeb", -210, ["GOOD", 88_000], { back: [-61, "MINOR", 97_350, "Mark on the back door"] });
  drive("hilux", "eltayeb", -60, ["MINOR", 104_220, "Old scratches on the side"]);
  drive("corolla", "bishal", -260, ["GOOD", 60_100], { back: [-120, "GOOD", 71_940] });
  drive("corolla", "sajid", -118, ["GOOD", 71_990], { back: [-9, "DAMAGED", 83_215, "Front bumper hit a wall while parking"], workshop: true, charge: 450 });
  drive("pegas2", "nabil", -77, ["GOOD", 5_310]);
  drive("accent2", "jamal", -102, ["GOOD", 28_700]);
  drive("boxer", "waqas", -36, ["GOOD", 9_100]);

  // Bigger loans, paid by bank
  const loan = (key: string, d: Date, amount: number, part: number, first: string, reason: string, type: "LOAN" | "LICENSE_FEE" = "LOAN") =>
    at(d, 9, () => db.$transaction((tx) => giveLoan(tx, staff.manager, { driverId: who(key), type, amount, date: d, monthlyInstalment: part, firstDeductionPeriod: first, method: "BANK_TRANSFER", reason })));
  loan("biniam", on(P2, 9), 3000, 500, P2, "Family medical bill");
  loan("arjun", on(P2, 17), 2400, 400, P1, "Flight home in summer");
  loan("hamza", on(P1, 12), 1200, 300, P1, "Heavy licence course", "LICENSE_FEE");

  // ─── Freelancers: no iqama, and they ride on the courier ID of somebody else ──
  const free = [["bilal", "Bilal Shafiq", "بلال شفيق", "Pakistan", "sunil", "+966520007101"], ["moses", "Moses Kiptoo", "موسى كيبتو", "Kenya", "rafiq", "+966520007102"], ["adnan", "Adnan Haidar", null, "Syria", "mahmoud", null]] as const;
  for (const [key, en, ar, nationality, owner, phone] of free) {
    const f = await db.driver.create({ data: { companyId: companies.RML.id, kind: "FREELANCER", fullNameEn: en, fullNameAr: ar, nationality, phone, city: "Riyadh", status: "ACTIVE", joinDate: day(-70), createdAt: day(-70), payMethod: "CASH", referredBy: drivers.get(owner)!.name, supervisorId: staff.supervisor.userId, statusHistory: { create: { toStatus: "ACTIVE", changedAt: day(-70) } } } });
    drivers.set(key, { id: f.id, name: en, iqama: "", app: drivers.get(owner)!.app });
    const account = await db.platformAccount.findFirstOrThrow({ where: { driverId: who(owner) } });
    await db.accountUse.create({ data: { accountId: account.id, driverId: f.id, startDate: day(-68), createdBy: staff.supervisor.name } });
  }

  // ─── The company's own salary Excel of the two months before this one ─────
  const linesOf = async (company: "RML" | "WHA", seed: number, forget?: string): Promise<SheetLine[]> => {
    const number = new Map((await db.driver.findMany({ select: { id: true, number: true } })).map((d) => [d.id, d.number]));
    const own = DRIVERS.filter((d) => d.app && d.company === company && !["ONBOARDING", "EXITED", "ON_LEAVE"].includes(d.status ?? "ACTIVE")).map((d, i): SheetLine => {
      const k = (i * 37 + seed * 53) % 100;
      return { number: d.key === forget ? null : number.get(who(d.key))!, courier: d.app!, name: d.en, ...(free.some(([, , , , owner]) => owner === d.key) ? { days: 13, orders: 305 + (k % 20) } : { days: 22 + (k % 5), orders: 392 + k * 2 }), foodCut: k % 4 === 0 ? 40 : 0, ruleCut: k % 3 === 0 ? 150 : 0, fine: k % 7 === 0 ? 150 : 0, bonus: k % 5 === 0 ? 200 : 0 };
    });
    const others = company === "RML" ? free.map(([key, en, , , owner], i): SheetLine => ({ number: number.get(who(key))!, courier: `${drivers.get(owner)!.app}-2`, name: drivers.get(owner)!.name, user: en, days: 12 + i * 2, orders: 170 + i * 45, bonus: 0 })) : [];
    return [...own, ...others];
  };
  const payMonth = (company: "RML" | "WHA", period: string, when: Date, payDay: Date | null, skip: string[] = []) => {
    at(when, 9, async (t) => {
      const lines = await linesOf(company, Number(period.slice(5)), payDay ? undefined : "waqas");
      const sheet = await uploadSalarySheet(staff.accountant, { companyId: companies[company].id, period, fileName: `salary-${company.toLowerCase()}-${period}.xlsx`, bytes: await demoSheet(fmtDate(`${period}-01`, "en", "medium").slice(3), lines) });
      if (!payDay) return; // this one still waits for the choices of a person
      const rows = await db.salaryRow.findMany({ where: { sheetId: sheet.id } });
      for (const x of rows) for (const code of ["NAME_DIFFERENT", "ZERO", "NEGATIVE", "BIG", "SMALL", "TWICE", "LEFT", "PARTS_DIFFER"]) await acceptPoint(staff.accountant, x.id, code, true);
      const seen = { drivers: 0, net: D(0), take: D(0), pay: D(0) };
      for (const x of rows) {
        const owed = await owedNow(db, x.driverId!);
        const plan = owed.loans.reduce((a, l) => a.plus(l.monthly ? (l.monthly.lt(l.left) ? l.monthly : l.left) : 0), owed.current);
        const max = x.net!.times(0.4).toDecimalPlaces(0);
        const take = owedTotal(owed).lte(0) ? D(0) : plan.lt(max) ? plan : max;
        await decide(staff.manager, sheet.id, [{ driverId: x.driverId!, already: null, take, note: take.lt(plan) ? "The rest next month" : null }]);
        seen.drivers += 1; seen.net = seen.net.plus(x.net!); seen.take = seen.take.plus(take); seen.pay = seen.pay.plus(x.net!.minus(take));
      }
      await approveSheet(staff.manager, sheet.id, seen);
      await db.salarySheet.update({ where: { id: sheet.id }, data: { postedAt: new Date(t.getTime() + 5_400_000) } });
    });
    if (payDay) at(payDay, 11, async (t) => {
      const ids = (await db.salaryLine.findMany({ where: { sheet: { period, companyId: companies[company].id, status: "POSTED" } }, select: { driverId: true } })).map((x) => x.driverId).filter((id) => !skip.some((k) => who(k) === id));
      const due = await dueFor(ids, await getBalancesFor(ids));
      for (const id of ids) if (due.get(id)!.salary.gt(0)) await db.$transaction((tx) => recordSalaryPayment(tx, staff.accountant, { driverId: id, amount: due.get(id)!.salary, date: new Date(isoDay(t)), method: "BANK_TRANSFER", period, reference: `TRF-${period.replace("-", "")}` }));
    });
  };
  payMonth("RML", P2, on(P1, 4), on(P1, 6));
  payMonth("WHA", P2, on(P1, 4), on(P1, 6), ["jamal"]);
  payMonth("RML", P1, on(P, 4), on(P, 6), ["eltayeb", "yahya", "bishal", "hamza"]);
  payMonth("WHA", P1, on(P, 28), null);

  // ─── Costs for drivers, who pays them, joining and leaving ────────────────
  const cost = (d: Date, key: string, type: string, label: string, total: number, driver = 0, plan: "ONCE" | "MONTHS" = "ONCE", months = 1, extra: Record<string, unknown> = {}) =>
    at(d, 10, () => db.$transaction((tx) => addCost(tx, staff.manager, { driverId: who(key), type, label, date: new Date(isoDay(d)), total: D(total), driverPart: D(driver), otherPart: D(0), plan, months, firstPeriod: addMonths(isoDay(d).slice(0, 7), 1), from: "BANK_TRANSFER", ...extra })));
  for (const [i, k] of ["imran", "mahmoud", "biniam", "arjun", "nabil", "waqas"].entries()) cost(day(-110 + i * 9), k, "TRANSFER_IN", "Transfer to our company", i === 3 ? 4000 : 2000);
  cost(on(P2, 11), "rafiq", "IQAMA", "Iqama renewal", 163, 0, "ONCE", 1, { coversFrom: day(-68), coversTo: day(23) });
  cost(on(P1, 7), "yahya", "WORK_PERMIT", "Work permit", 100);
  cost(on(P1, 19), "bishal", "DRIVING_SCHOOL", "Driving school", 2500, 1250, "MONTHS", 5);
  cost(on(P, 6), "jamal", "LICENSE", "Driving licence fee", 400, 200, "MONTHS", 2);
  cost(on(P, 10), "sajid", "IQAMA", "Iqama renewal", 650);
  cost(on(P, 15), "eltayeb", "PHONE", "Phone or SIM card", 450, 450, "MONTHS", 3);
  at(day(-3), 9, async () => {
    const m = await startMove(staff.supervisor, { driverId: who("tariq"), kind: "JOIN", way: "TRANSFER", date: day(-3), otherCompany: "Sample Transport Est.", transferNo: 1, iqamaExpiry: day(52) });
    for (const k of ["IQAMA", "PASSPORT", "LICENSE"]) await tickTask(staff.supervisor, m.id, k, true);
    await db.$transaction((tx) => addCost(tx, staff.manager, { driverId: who("tariq"), type: "TRANSFER_IN", label: "Transfer to our company", date: day(-2), total: D(2000), driverPart: D(0), otherPart: D(0), plan: "ONCE", from: "BANK_TRANSFER", moveId: m.id }));
  });
  at(day(-6), 9, async () => {
    const m = await startMove(staff.supervisor, { driverId: who("arjun"), kind: "LEAVE", way: "TRANSFER", date: day(24), otherCompany: "Sample Logistics Co.", transferNo: 2, note: "Moves closer to his brother" });
    for (const k of ["NOTICE", "FINES"]) await tickTask(staff.supervisor, m.id, k, true);
    await db.$transaction((tx) => addCost(tx, staff.manager, { driverId: who("arjun"), type: "TRANSFER_OUT", label: "Transfer to another company", date: day(-5), total: D(4000), driverPart: D(2000), otherPart: D(0), plan: "MONTHS", months: 2, firstPeriod: P, from: "BANK_TRANSFER", moveId: m.id, note: "Agreed: half and half" }));
  });
  for (const [i, d] of DRIVERS.filter((x) => !["ONBOARDING", "EXITED"].includes(x.status ?? "ACTIVE")).entries()) {
    for (const [k, value] of [["UNIFORM", 120], ["BAG", 180], ...(i % 3 === 0 ? [["SIM", null], ["PHONE", 650]] : []), ...(i % 4 === 1 ? [["FUELCARD", null]] : [])] as [string, number | null][]) {
      await db.driverGear.create({ data: { driverId: who(d.key), item: k, label: pair("GEAR", k).label, value, serial: k === "SIM" ? `0550000${100 + i}` : k === "PHONE" ? `SMP-IMEI-${7000 + i}` : null, givenAt: day(-100 + i), givenBy: staff.supervisor.name } });
    }
  }

  // ─── Things that happened with cars ───────────────────────────────────────
  const happened = (d: Date, key: CarKey, driver: string, data: Omit<Prisma.VehicleIncidentUncheckedCreateInput, "vehicleId" | "driverId" | "at">, charge = 0) => at(d, 15, async (t) => {
    const c = cars.get(key)!;
    const x = charge ? await db.$transaction((tx) => recordCharge(tx, staff.manager, { driverId: who(driver), type: data.kind === "FINE" ? "TRAFFIC_FINE" : "VEHICLE_DAMAGE", amount: charge, date: new Date(isoDay(d)), description: `${c.plate}: ${data.text}` })) : null;
    const photo = data.kind === "ACCIDENT" ? await photos(key, t, 2, 83_000, ["front"]) : [];
    await db.vehicleIncident.create({ data: { ...data, vehicleId: c.id, driverId: who(driver), at: t, charged: charge, chargeTxId: x?.id ?? null, createdById: staff.supervisor.userId, photos: { create: photo.map((p) => ({ fileId: p.fileId })) } } });
  });
  happened(day(-9), "corolla", "sajid", { kind: "ACCIDENT", place: "Exit 9, Riyadh", text: "Hit a wall while parking. Nobody else was there.", reportNumber: "NJM-SAMPLE-118", fault: 100, claimNumber: "CL-SAMPLE-41", cost: 1850 });
  happened(day(-31), "sunny", "arjun", { kind: "BREAKDOWN", place: "Northern Ring Road", text: "Battery was empty. Jump start and a new battery.", cost: 340, closedAt: day(-30), closedNote: "New battery, works again" });
  happened(day(-13), "yaris", "rafiq", { kind: "FINE", place: "King Fahd Road", text: "Speeding, camera", reportNumber: "SAMPLE-90071", cost: 150 }, 150);

  // ─── Petty cash ───────────────────────────────────────────────────────────
  const give = (to: TeamKey, period: string, d: Date, hour: number, amount: number, note: string, confirm = true) => {
    let id = "";
    at(d, hour, async () => (id = (await giveCash(staff.manager, { toUserId: staff[to].userId, amount: D(amount), period, date: new Date(isoDay(d)), method: "CASH", note })).id));
    if (confirm) at(d, hour + 0.7, async (t) => {
      await confirmCash(staff[to], id);
      await db.cashHandover.update({ where: { id }, data: { answeredAt: t } });
    });
  };
  type Spend = Prisma.JsonObject & { shop?: string };
  const use = (d: Date, hour: number, input: Record<string, unknown> & { kind: SpendInput["kind"]; amount: number }, by: TeamKey = "accountant", bill?: string | [string, number][]) => at(d, hour, async () => {
    const { amount, ...rest } = input;
    const lines: [string, number][] = Array.isArray(bill) ? bill : [[String(input.description ?? "Service"), amount]];
    const fileId = bill ? await save(`receipt-${isoDay(d)}-${amount}.jpg`, await jpeg(receipt({ shop: Array.isArray(bill) ? "Najd Stationery" : bill, lines, date: isoDay(d), no: String(400 + Math.round(amount)) }))) : null;
    return spend(staff[by], { ...(rest as unknown as SpendInput), amount: D(amount), date: new Date(isoDay(d)), fileId } as SpendInput & Spend);
  });
  const lend = (d: Date, key: string, amount: number, description?: string, hour = 9, extra: Record<string, unknown> = {}) => use(d, hour, { kind: "DRIVER_BORROWED", driverId: who(key), amount, description, ...extra });
  const office = (d: Date, category: string, amount: number, description: string, bill?: string | [string, number][], by: TeamKey = "accountant", hour = 10) => use(d, hour, { kind: "OFFICE", category, amount, description }, by, bill);
  const car = (d: Date, key: CarKey, category: string, amount: number, description: string, bill?: string, charge?: string, by: TeamKey = "accountant", hour = 12) =>
    use(d, hour, { kind: "VEHICLE", vehicleId: cars.get(key)!.id, category, amount, description, ...(charge ? { chargeDriverId: who(charge), chargeAmount: D(amount) } : {}) }, by, bill);
  const salary = (d: Date, key: string, amount: number, period: string) => use(d, 13, { kind: "DRIVER_SALARY", driverId: who(key), amount, period, description: "Part of the salary in cash" });
  const count = (by: TeamKey, period: string, off: number, comment?: string) => {
    const next = on(addMonths(period, 1), 1);
    at(next, 6, async (t) => {
      const box = await db.cashBox.findUniqueOrThrow({ where: { holderId_period: { holderId: staff[by].userId, period } } });
      let rest = (await cashInHand(staff[by].userId)).plus(off);
      const notes: Record<string, number> = {};
      for (const n of NOTES) {
        notes[n] = Math.floor(rest.div(n).toNumber());
        rest = rest.minus(D(n).times(notes[n]));
      }
      await countBox(staff[by], { boxId: box.id, notes, comment, leftover: "KEEP" });
      await closeBox(staff.manager, { boxId: box.id, leftover: "KEEP" });
      await db.cashBox.update({ where: { id: box.id }, data: { countedAt: t, closedAt: new Date(t.getTime() + 3_600_000) } });
    });
  };

  give("accountant", P2, on(P2, 1), 5, 6000, "Petty cash for the month");
  office(on(P2, 2), "SUPPLIES", 240, "Paper and folders", "Najd Stationery");
  lend(on(P2, 3), "yahya", 200);
  car(on(P2, 5), "yaris", "MAINTENANCE", 420, "Brake pads", "Al Waha Garage");
  office(on(P2, 6), "BILLS", 230, "Mobile internet for the office");
  lend(on(P2, 8), "sajid", 350, "Rent for his room");
  salary(on(P2, 10), "eltayeb", 1200, P2);
  office(on(P2, 12), "FOOD", 118.5, "Water, tea and sugar", "Corner Market");
  car(on(P2, 14), "hilux", "FUEL", 90, "Diesel");
  lend(on(P2, 16), "mahmoud", 150);
  office(on(P2, 18), "GOVERNMENT", 600, "Service fee for two licence renewals");
  car(on(P2, 21), "h1", "TYRES", 760, "Two back tyres", "Tyre House");
  lend(on(P2, 24), "rafiq", 250);
  office(on(P2, 26), "REPAIRS", 310, "Air conditioner in the office cleaned", "Cool Air Service");
  lend(on(P2, 28), "bishal", 100);
  count("accountant", P2, 0);

  give("accountant", P1, on(P1, 1), 8, 6500, "Petty cash for the month");
  lend(on(P1, 2), "imran", 100, "Fuel until payday");
  office(on(P1, 3), "SUPPLIES", 185, "Printer ink", "Najd Stationery");
  car(on(P1, 5), "sunny", "MAINTENANCE", 540, "Battery and oil change", "Al Waha Garage");
  office(on(P1, 6), "BILLS", 230, "Mobile internet for the office");
  lend(on(P1, 8), "arjun", 200);
  salary(on(P1, 9), "jamal", 1500, P2);
  office(on(P1, 11), "FOOD", 96, "Coffee, dates and cups", "Corner Market");
  lend(on(P1, 13), "nabil", 300);
  car(on(P1, 15), "accent", "CLEANING", 45, "Full wash");
  car(on(P1, 17), "rush", "TRAFFIC_FINE", 150, "Speed camera", undefined, "yahya");
  office(on(P1, 19), "TRANSPORT", 72, "Taxi to the traffic office and back");
  lend(on(P1, 21), "waqas", 400);
  lend(on(P1, 23), "biniam", 150);
  car(on(P1, 25), "dzire", "MAINTENANCE", 880, "Clutch repair", "Al Waha Garage");
  office(on(P1, 27), "REPAIRS", 140, "New lock for the front door", "Key Corner");
  lend(on(P1, 29), "rafiq", 200);
  count("accountant", P1, -5.5, "Coins were missing in the box");

  give("accountant", P, on(P, 1), 9, 8000, "Petty cash for the month");
  lend(on(P, 1), "imran", 50, "Lunch before the first orders", 11);
  office(on(P, 2), "SUPPLIES", 305, "Printer paper and ink", [["A4 paper, 5 packs", 95], ["Printer ink, black", 210]]);
  car(on(P, 3), "sunny", "TYRES", 380, "Two front tyres", "Tyre House");
  lend(on(P, 4), "rafiq", 200, "Family transfer");
  office(on(P, 5), "FOOD", 64.5, "Water and tea for the office", "Corner Market");
  office(on(P, 6), "BILLS", 230, "Mobile internet for the office");
  salary(on(P, 7), "eltayeb", 900, P1);
  lend(on(P, 8), "yahya", 150);
  car(on(P, 9), "pegas", "CLEANING", 35, "Full wash");
  office(on(P, 10), "GOVERNMENT", 160, "Service fee, iqama renewal of Sajid");
  car(on(P, 12), "accent", "MAINTENANCE", 145, "Oil and filter", "Al Waha Garage");
  lend(on(P, 13), "mahmoud", 300, "New phone for work");
  lend(on(P, 14), "hamza", 100);
  office(on(P, 15), "TRANSPORT", 48, "Taxi to the traffic office");
  office(on(P, 16), "REPAIRS", 120, "New key cabinet lock", "Key Corner");
  lend(on(P, 17), "waqas", 250);
  car(on(P, 18), "hilux", "TRAFFIC_FINE", 300, "Parking fine at the mall", undefined, "eltayeb");
  lend(on(P, 19), "bishal", 80);
  office(on(P, 20), "SUPPLIES", 175, "Phone chargers for the cars", "Najd Stationery");
  salary(on(P, 21), "jamal", 1100, P2);
  use(on(P, 21), 9, { kind: "DRIVER_REPAID", driverId: who("mahmoud"), amount: 100, description: "First part of the phone money" });
  lend(on(P, 22), "nabil", 600, "Rent for his room", 9, { monthlyInstalment: D(200), firstMonth: addMonths(P, 1) });
  car(on(P, 23), "corolla", "MAINTENANCE", 640, "Bumper repair, first part", "Al Waha Garage");
  office(on(P, 24), "FOOD", 92.75, "Coffee, dates and cups", "Corner Market");
  at(on(P, 25), 9, async () => {
    const r = await spend(staff.accountant, { kind: "OFFICE", category: "SUPPLIES", amount: D(500), date: new Date(isoDay(on(P, 25))), description: "Stamps and envelopes" });
    await undoEntry(staff.accountant, r.entry.id, "Typed 500, the bill was 50");
  });
  office(on(P, 25), "SUPPLIES", 50, "Stamps and envelopes", "Najd Stationery");
  lend(on(P, 26), "sajid", 120);
  car(on(P, 27), "picanto", "FUEL", 60, "Fuel, driver had no cash");
  lend(on(P, 28), "imran", 50, undefined, 9);
  lend(on(P, 29), "biniam", 200, "Medicine");
  lend(on(P, 30), "rafiq", 100, undefined, 8);
  give("accountant", P, on(P, 30), 10, 2500, "Extra for the car repair", false);

  give("supervisor", P, on(P, 3), 9, 600, "For fuel and car washes");
  car(on(P, 8), "i10", "FUEL", 70, "Fuel for the handover", undefined, undefined, "supervisor");
  car(on(P, 17), "rush", "CLEANING", 40, "Wash before the check", undefined, undefined, "supervisor");
  office(on(P, 24), "TRANSPORT", 55, "Taxi back from Al Kharj", undefined, "supervisor");
  at(on(P, 30), 11, () => askForCash(staff.supervisor, { amount: D(400), note: "Fuel and washing for two car handovers" }));

  // Run everything in the right order, then give each row the time it is meant to have.
  events.sort((a, b) => a.date - b.date || a.order - b.order);
  for (let i = 1; i < events.length; i++) if (events[i].at <= events[i - 1].at) events[i].at = new Date(events[i - 1].at.getTime() + 1000);
  const tables = ["AuditLog", "CashBox", "CashEntry", "CashHandover", "DriverTransaction", "Loan", "VehicleAssignment", "VehicleHandover", "VehicleExpense", "DriverCost", "DriverMove", "SalarySheet", "VehicleIncident"];
  for (const [i, e] of events.entries()) {
    const t0 = new Date();
    await e.run(e.at);
    const t = new Date(e.at.getTime() + i);
    await db.$transaction(tables.map((name) => db.$executeRawUnsafe(`UPDATE "${name}" SET "createdAt" = $1 WHERE "createdAt" >= $2`, t, t0)));
  }
  // A service that is close, one that is late, and the others somewhere in between.
  for (const [i, v] of (await db.vehicle.findMany({ orderBy: { createdAt: "asc" } })).entries()) if (v.odometerKm) await db.vehicle.update({ where: { id: v.id }, data: { serviceAtKm: v.odometerKm + [6200, -340, 8100, 900, 4300][i % 5] } });
  await audit(db, { ...staff.owner, action: "update", entity: "Organization", data: { name: ORG } });
  console.log(`The sample company is ready: ${drivers.size} drivers, ${cars.size} cars, ${events.length} events.`);
  console.log(`Sign in as ${TEAM.map((t) => t.email).join(", ")} ${process.env.DEMO_PASSWORD ? "with the password from DEMO_PASSWORD" : `with the password ${PASSWORD}`}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
