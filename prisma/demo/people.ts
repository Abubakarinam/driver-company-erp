import type { Face } from "./draw";

/** Skin and hair tones used for the drawn faces. */
const S = { light: "#eec3a0", wheat: "#d9a47c", tan: "#c08457", brown: "#9a6440", deep: "#6f452c" };
const H = { black: "#1d1a1c", dark: "#2f2320", brown: "#4b3328" };
const B: Record<string, [string, string]> = {
  sky: ["#cfe0fb", "#a9c5f4"], sand: ["#f6e2c3", "#e9c795"], mint: ["#cdeedd", "#9ddac0"], rose: ["#f8d8d3", "#eeb3ab"], lilac: ["#ded8f7", "#bcb0ec"], stone: ["#e4e5e8", "#c5c8cf"], sun: ["#fdeaae", "#f6cf62"], teal: ["#c9e9ee", "#93cfd9"],
};

export const TEAM = [
  { key: "owner", role: "OWNER", name: "Khalid Al Rimal", email: "owner@rimal.example", phone: "+966520000001", face: { skin: S.wheat, hair: H.black, style: "ghutra", beard: "goatee", shirt: "#f6f4ee", back: B.sky } },
  { key: "manager", role: "MANAGER", name: "Faisal Darwish", email: "manager@rimal.example", phone: "+966520000002", face: { skin: S.wheat, hair: H.dark, style: "side", beard: "full", shirt: "#2f3f63", back: B.sand } },
  { key: "accountant", role: "ACCOUNTANT", name: "Usman Tariq", email: "accountant@rimal.example", phone: "+966520000003", face: { skin: S.tan, hair: H.black, style: "side", beard: "stubble", shirt: "#e8edf5", back: B.mint, glasses: true } },
  { key: "supervisor", role: "SUPERVISOR", name: "Omar Siddig", email: "supervisor@rimal.example", phone: "+966520000004", face: { skin: S.deep, hair: H.black, style: "short", beard: "goatee", shirt: "#7a3d2b", back: B.sun } },
  { key: "documents", role: "DOCUMENTS", name: "Sara Haddad", email: "documents@rimal.example", phone: "+966520000005", face: { skin: S.light, hair: "#3f6f73", style: "hijab", beard: "none", shirt: "#2f5257", back: B.rose } },
] as const satisfies readonly { key: string; role: string; name: string; email: string; phone: string; face: Face }[];

export type TeamKey = (typeof TEAM)[number]["key"];

export interface DemoDriver {
  key: string;
  en: string;
  ar: string;
  company: "RML" | "WHA";
  nationality: string;
  city: string;
  job: string;
  born: string;
  status?: "ACTIVE" | "ONBOARDING" | "ON_LEAVE" | "ABROAD" | "SUSPENDED" | "EXITED";
  face?: Face;
  /** Days from today until each paper runs out. Left out: not in the file yet. */
  iqama?: number;
  licence?: number;
  tga?: number;
  passport?: number;
  contract?: number;
  medical?: number;
  app?: string;
}

export const DRIVERS: DemoDriver[] = [
  { key: "imran", en: "Imran Yousaf", ar: "عمران يوسف", company: "RML", nationality: "Pakistan", city: "Riyadh", job: "Light transport driver", born: "1993-04-12", face: { skin: S.tan, hair: H.black, style: "short", beard: "full", shirt: "#2440f0", back: B.sand }, iqama: 214, licence: 611, tga: 128, passport: 1420, contract: 240, medical: 96, app: "4400121" },
  { key: "rafiq", en: "Rafiqul Hasan", ar: "رفيق الحسن", company: "RML", nationality: "Bangladesh", city: "Riyadh", job: "Light transport driver", born: "1996-09-03", face: { skin: S.brown, hair: H.black, style: "cap", beard: "stubble", shirt: "#2440f0", back: B.sky }, iqama: 23, licence: 402, tga: 88, passport: 830, app: "4400135" },
  { key: "mahmoud", en: "Mahmoud Adel", ar: "محمود عادل", company: "RML", nationality: "Egypt", city: "Riyadh", job: "Private driver", born: "1989-01-27", face: { skin: S.wheat, hair: H.dark, style: "side", beard: "moustache", shirt: "#3c4250", back: B.mint }, iqama: 301, licence: 45, tga: 190, passport: 512, contract: 301, app: "4400142" },
  { key: "sajid", en: "Sajid Mehmood", ar: "ساجد محمود", company: "RML", nationality: "Pakistan", city: "Riyadh", job: "Light transport driver", born: "1990-11-15", face: { skin: S.tan, hair: H.black, style: "side", beard: "stubble", shirt: "#7d8794", back: B.lilac }, iqama: -12, licence: 288, tga: 61, passport: 1033, contract: 70, app: "4400158" },
  { key: "biniam", en: "Biniam Tesfay", ar: "بينيام تسفاي", company: "RML", nationality: "Eritrea", city: "Riyadh", job: "Light transport driver", born: "1995-06-08", face: { skin: S.deep, hair: H.black, style: "curly", beard: "goatee", shirt: "#0b6b45", back: B.sun }, iqama: 156, licence: 733, tga: 156, passport: 960, medical: 210, app: "4400163" },
  { key: "arjun", en: "Arjun Nair", ar: "أرجون ناير", company: "RML", nationality: "India", city: "Riyadh", job: "Light transport driver", born: "1992-02-19", face: { skin: S.brown, hair: H.black, style: "side", beard: "moustache", shirt: "#d9dde4", back: B.rose, glasses: true }, iqama: 402, licence: 910, tga: 302, passport: 1702, contract: 402, medical: 188, app: "4400177" },
  { key: "yahya", en: "Yahya Saleh", ar: "يحيى صالح", company: "RML", nationality: "Yemen", city: "Riyadh", job: "Private driver", born: "1987-08-30", face: { skin: S.wheat, hair: H.black, style: "short", beard: "full", shirt: "#8b5e34", back: B.teal, grey: true }, iqama: 88, licence: 190, tga: 21, passport: 402, app: "4400189" },
  { key: "bishal", en: "Bishal Gurung", ar: "بيشال غورونغ", company: "RML", nationality: "Nepal", city: "Riyadh", job: "Light transport driver", born: "1998-12-21", face: { skin: S.light, hair: H.black, style: "side", beard: "none", shirt: "#2440f0", back: B.stone }, iqama: 340, licence: 505, tga: 233, passport: 1211, app: "4400194" },
  { key: "hamza", en: "Hamza Farooq", ar: "حمزة فاروق", company: "RML", nationality: "Pakistan", city: "Riyadh", job: "Light transport driver", born: "1999-05-05", face: { skin: S.wheat, hair: H.brown, style: "cap", beard: "none", shirt: "#2440f0", back: B.sun }, iqama: 510, licence: 1200, tga: 402, passport: 1500, contract: 510, app: "4400206" },
  { key: "eltayeb", en: "Eltayeb Musa", ar: "الطيب موسى", company: "RML", nationality: "Sudan", city: "Riyadh", job: "Private driver", born: "1984-03-14", face: { skin: S.deep, hair: H.black, style: "bald", beard: "full", shirt: "#ece7dc", back: B.sky, grey: true }, iqama: 57, licence: 77, passport: 220, app: "4400211" },
  { key: "sunil", en: "Sunil Perera", ar: "سونيل بيريرا", company: "RML", nationality: "Sri Lanka", city: "Riyadh", job: "Light transport driver", born: "1991-07-07", status: "ON_LEAVE", face: { skin: S.brown, hair: H.black, style: "short", beard: "moustache", shirt: "#b0123b", back: B.mint }, iqama: 260, licence: 340, tga: 260, passport: 640, app: "4400225" },
  { key: "nabil", en: "Nabil Qasim", ar: "نبيل قاسم", company: "WHA", nationality: "Yemen", city: "Al Kharj", job: "Light transport driver", born: "1994-10-10", face: { skin: S.wheat, hair: H.dark, style: "curly", beard: "stubble", shirt: "#5a6473", back: B.lilac }, iqama: 122, licence: 260, tga: 122, passport: 700, app: "4400301" },
  { key: "jamal", en: "Jamal Uddin", ar: "جمال الدين", company: "WHA", nationality: "Bangladesh", city: "Al Kharj", job: "Light transport driver", born: "1990-01-01", face: { skin: S.brown, hair: H.black, style: "side", beard: "full", shirt: "#22507a", back: B.sand }, iqama: 190, licence: -31, tga: 190, passport: 455, app: "4400318" },
  { key: "waqas", en: "Waqas Aslam", ar: "وقاص أسلم", company: "WHA", nationality: "Pakistan", city: "Al Kharj", job: "Light transport driver", born: "1997-04-25", face: { skin: S.tan, hair: H.black, style: "short", beard: "goatee", shirt: "#c65d1e", back: B.teal }, iqama: 77, licence: 420, tga: 77, passport: 1010, app: "4400327" },
  { key: "tariq", en: "Tariq Zaman", ar: "طارق زمان", company: "RML", nationality: "Pakistan", city: "Riyadh", job: "Light transport driver", born: "2000-02-02", status: "ONBOARDING", face: { skin: S.tan, hair: H.dark, style: "curly", beard: "none", shirt: "#6b7280", back: B.rose }, iqama: 362, passport: 1780 },
  { key: "karim", en: "Karim Benali", ar: "كريم بن علي", company: "RML", nationality: "Morocco", city: "Riyadh", job: "Private driver", born: "1986-06-16", status: "EXITED", iqama: -80, licence: 30, passport: 300 },
];
