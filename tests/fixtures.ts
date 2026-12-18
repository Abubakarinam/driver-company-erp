import ExcelJS from "exceljs";

/** Builds a synthetic HungerStation monthly report (no real data) with the same layout as the real one. */
export async function buildHsWorkbook(opts: { breakCompanyTotal?: boolean } = {}) {
  const wb = new ExcelJS.Workbook();
  const riders = [
    // id, orders, basic, stacking, declined, noShow, distance, segment, riderBalance, rentDays, supervisor
    [1000001, 400, 3200, -40, 0, 0, 1150.0, 0, 300.5, 30, 0],
    [1000002, 20, 120, 0, -100, -10, 45.0, 35, 250.0, 30, -50],
    [1000003, 150, 900, -8, 0, 0, 540.0, 0, 0, 12, 0],
  ] as const;

  const co = wb.addWorksheet("Co LVL");
  co.addRow(["Contract Name", "VAT No.", "  completed_orders", "  basic_payment", "  stacking_deduction", "  declined_penalties_day_logic",
    "  no_show_penalty", "  distance_payment", "  segment_payment", "Driver Card Support Oct 2026", "Amount Excl. VAT", "VAT",
    "Amount Incl. VAT", " Rider Balance", "CAR Deduction Oct 2026", "Total Deduction", "Net FTR"]);
  const sum = (i: number) => riders.reduce((a, r) => a + (r[i] as number), 0);
  const excl = sum(2) + sum(3) + sum(4) + sum(5) + sum(6) + sum(7) + 500 + (opts.breakCompanyTotal ? 100 : 0);
  const vat = excl * 0.15;
  co.addRow(["test_contract", 300000000000003, sum(1), sum(2), sum(3), sum(4), sum(5), sum(6), sum(7), 500, excl, vat, excl + vat, sum(8), 0, sum(8), excl + vat - sum(8)]);

  const rl = wb.addWorksheet("Rider LVL");
  rl.addRow(["rider_id", "Actual user", "Rent days", "Contract Name", " completed_orders", " basic_payment", " stacking_deduction",
    " declined_penalties_day_logic", " no_show_penalty", " distance_payment", " segment_payment", "Supervisor Deduction", "Rider Balance"]);
  for (const r of riders) rl.addRow([r[0], "SOMEONE ELSE", r[9], "test_contract", r[1], r[2], r[3], r[4], r[5], r[6], r[7], r[10], r[8]]);

  const bd = wb.addWorksheet("Breakdown");
  bd.addRow(["report_month", "Contract Name", "rider_id", "is_active", "city_name", "rider_vehicle_type", "completed_orders",
    "working_hours", "working_days", "basic_rate", "manhattan_distance_payable"]);
  bd.addRow([new Date(Date.UTC(2026, 9, 1)), "test_contract", 1000001, true, "Riyadh", "car", 400, 320, 30, 8, 1000]);
  bd.addRow([new Date(Date.UTC(2026, 9, 1)), "test_contract", 1000002, false, "Riyadh", "car", 20, 15, 4, 6, 50]);
  bd.addRow([new Date(Date.UTC(2026, 9, 1)), "test_contract", 1000003, false, "Riyadh", "car", 150, 96, 12, 6, 600]);

  const sd = wb.addWorksheet("Supervisor Data");
  sd.addRow(["Hunger ID Number", "Iqama Number", "Rider Name", "Nafath Status", "Actual User"]);
  sd.addRow([1000001, 2000000001, "Test Rider One", "Done", "SOMEONE ELSE"]);
  sd.addRow([1000002, 2000000002, "Test Rider Two", "Cancel", null]);

  const bw = wb.addWorksheet("Rider_Bonus_Wallet");
  bw.addRow(["Contract Name", "Rider ID", "Bonus Achieved"]);
  bw.addRow(["test_contract", 1000003, 90]);

  return Buffer.from(await wb.xlsx.writeBuffer());
}
