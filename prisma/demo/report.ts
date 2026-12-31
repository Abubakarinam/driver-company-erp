import ExcelJS from "exceljs";

export interface DemoRider {
  id: string;
  name: string;
  iqama: string;
  orders: number;
  km: number;
  days: number;
  active: boolean;
  /** Cash on delivery the rider still holds. */
  cash: number;
  declined?: number;
  noShow?: number;
  bonus?: number;
}

/** A made-up monthly file with the same sheets and columns as the one HungerStation sends. */
export async function demoReport(period: string, contract: string, riders: DemoRider[]): Promise<Buffer> {
  const [y, m] = period.split("-").map(Number);
  const rows = riders.map((r) => ({
    ...r, basic: r.orders * (r.active ? 8 : 6), distance: Math.round(r.km * (r.active ? 1.15 : 0.9) * 100) / 100, declined: -(r.declined ?? 0), noShow: -(r.noShow ?? 0),
  }));
  const wb = new ExcelJS.Workbook();
  const sum = (f: (r: (typeof rows)[number]) => number) => Math.round(rows.reduce((a, r) => a + f(r), 0) * 100) / 100;
  const support = 500;
  const excl = Math.round((sum((r) => r.basic + r.distance + r.declined + r.noShow) + support) * 100) / 100;
  const vat = Math.round(excl * 15) / 100;
  const cash = sum((r) => r.cash);
  const co = wb.addWorksheet("Co LVL");
  co.addRow(["Contract Name", "VAT No.", "completed_orders", "basic_payment", "declined_penalties_day_logic", "no_show_penalty", "distance_payment", "segment_payment", "Driver Card Support", "Amount Excl. VAT", "VAT", "Amount Incl. VAT", "Rider Balance", "Total Deduction", "Net FTR"]);
  co.addRow([contract, 300000000000003, sum((r) => r.orders), sum((r) => r.basic), sum((r) => r.declined), sum((r) => r.noShow), sum((r) => r.distance), 0, support, excl, vat, excl + vat, cash, cash, Math.round((excl + vat - cash) * 100) / 100]);
  const rl = wb.addWorksheet("Rider LVL");
  rl.addRow(["rider_id", "Contract Name", "completed_orders", "basic_payment", "declined_penalties_day_logic", "no_show_penalty", "distance_payment", "segment_payment", "Rider Balance"]);
  for (const r of rows) rl.addRow([Number(r.id), contract, r.orders, r.basic, r.declined, r.noShow, r.distance, 0, r.cash]);
  const bd = wb.addWorksheet("Breakdown");
  bd.addRow(["report_month", "Contract Name", "rider_id", "is_active", "city_name", "rider_vehicle_type", "completed_orders", "working_hours", "working_days", "basic_rate", "manhattan_distance_payable"]);
  for (const r of rows) bd.addRow([new Date(Date.UTC(y, m - 1, 1)), contract, Number(r.id), r.active, "Riyadh", "car", r.orders, r.days * 10, r.days, r.active ? 8 : 6, r.km]);
  const sd = wb.addWorksheet("Supervisor Data");
  sd.addRow(["Hunger ID Number", "Iqama Number", "Rider Name", "Nafath Status"]);
  for (const r of rows) sd.addRow([Number(r.id), Number(r.iqama), r.name, "Done"]);
  const bw = wb.addWorksheet("Rider_Bonus_Wallet");
  bw.addRow(["Contract Name", "Rider ID", "Bonus Achieved"]);
  for (const r of rows) if (r.bonus) bw.addRow([contract, Number(r.id), r.bonus]);
  return Buffer.from(await wb.xlsx.writeBuffer());
}
