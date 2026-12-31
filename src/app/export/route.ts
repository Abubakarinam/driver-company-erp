import ExcelJS from "exceljs";
import { getCurrentUser } from "@/lib/auth";
import { dayInRiyadh } from "@/lib/dates";
import { db } from "@/lib/db";

/** Everything of the company in one Excel file, for owners. Text that looks like a formula stays text. */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return new Response("Unauthorized", { status: 401 });
  if (!user.can("settings.manage")) return new Response("Not allowed", { status: 403 });
  const organizationId = user.organizationId;
  const own = { company: { organizationId } };
  const code = { company: { select: { code: true } } } as const;
  const name = { select: { fullNameEn: true } } as const;
  const [drivers, papers, cars, moves, cash, money] = await Promise.all([
    db.driver.findMany({ where: own, include: code, orderBy: { fullNameEn: "asc" } }),
    db.driverDocument.findMany({ where: { driver: own }, include: { driver: name }, orderBy: { createdAt: "asc" } }),
    db.vehicle.findMany({ where: own, include: code, orderBy: { plateNumber: "asc" } }),
    db.vehicleAssignment.findMany({ where: { vehicle: own }, include: { driver: name, vehicle: { select: { plateNumber: true } } }, orderBy: { startDate: "asc" } }),
    db.cashEntry.findMany({ where: { organizationId }, include: { driver: name, vehicle: { select: { plateNumber: true } }, box: { select: { period: true, holder: { select: { name: true } } } } }, orderBy: { createdAt: "asc" } }),
    db.driverTransaction.findMany({ where: own, include: { driver: name }, orderBy: [{ date: "asc" }, { createdAt: "asc" }] }),
  ]);
  const wb = new ExcelJS.Workbook();
  const add = (title: string, head: string[], rows: unknown[][]) => {
    const ws = wb.addWorksheet(title, { views: [{ state: "frozen", ySplit: 1 }] });
    ws.addRow(head).font = { bold: true };
    for (const r of rows) ws.addRow(r as ExcelJS.CellValue[]);
    head.forEach((h, i) => { ws.getColumn(i + 1).width = Math.min(40, Math.max(h.length + 3, ...rows.slice(0, 200).map((r) => String(r[i] instanceof Date ? "2026-12-31" : (r[i] ?? "")).length + 2))); });
  };
  add("Drivers", ["Name", "Name (Arabic)", "Company", "Staff number", "Status", "Iqama", "Passport", "Nationality", "Date of birth", "Mobile", "City", "Bank", "IBAN", "Started on"],
    drivers.map((d) => [d.fullNameEn, d.fullNameAr, d.company.code, d.employeeCode, d.status, d.iqamaNumber, d.passportNumber, d.nationality, d.dateOfBirth, d.phone, d.city, d.bankName, d.iban, d.joinDate]));
  add("Papers", ["Driver", "Paper", "Number", "Issued", "Expires", "Checked", "Replaced on"], papers.map((p) => [p.driver.fullNameEn, p.type, p.number, p.issueDate, p.expiryDate, p.verified ? "Yes" : "No", p.replacedAt]));
  add("Cars", ["Plate", "Company", "Make", "Model", "Year", "Colour", "Status", "Registration expires", "Insurance expires"], cars.map((v) => [v.plateNumber, v.company.code, v.make, v.model, v.year, v.color, v.status, v.registrationExpiry, v.insuranceExpiry]));
  add("Who had which car", ["Plate", "Driver", "From", "To"], moves.map((m) => [m.vehicle.plateNumber, m.driver.fullNameEn, m.startDate, m.endDate]));
  add("Petty cash", ["Date", "Month", "Kept by", "Kind", "Amount", "For", "Driver", "Car"], cash.map((e) => [e.date, e.box.period, e.box.holder.name, e.kind, Number(e.amount), e.description, e.driver?.fullNameEn, e.vehicle?.plateNumber]));
  add("Driver money", ["Date", "Driver", "Type", "Account", "Amount", "Month", "How", "Note"], money.map((x) => [x.date, x.driver.fullNameEn, x.type, x.account, Number(x.amount), x.period, x.method, x.description]));
  const bytes = await wb.xlsx.writeBuffer();
  return new Response(new Uint8Array(bytes as ArrayBuffer), {
    headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Content-Disposition": `attachment; filename="everything_${dayInRiyadh()}.xlsx"`, "Cache-Control": "no-store" },
  });
}
