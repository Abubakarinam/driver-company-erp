import ExcelJS from "exceljs";
import { getCurrentUser } from "@/lib/auth";
import { dayInRiyadh } from "@/lib/dates";
import { db } from "@/lib/db";
import { driverNumber } from "@/lib/driver-number";

/** Everything of the company in one Excel file, for owners. Text that looks like a formula stays text. */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return new Response("Unauthorized", { status: 401 });
  if (!user.can("settings.manage")) return new Response("Not allowed", { status: 403 });
  const organizationId = user.organizationId;
  const own = { company: { organizationId } };
  const code = { company: { select: { code: true } } } as const;
  const name = { select: { fullNameEn: true, number: true } } as const;
  const [drivers, papers, cars, moves, cash, money, costs, joins, incidents, sheets, gear] = await Promise.all([
    db.driver.findMany({ where: own, include: code, orderBy: { fullNameEn: "asc" } }),
    db.driverDocument.findMany({ where: { driver: own }, include: { driver: name }, orderBy: { createdAt: "asc" } }),
    db.vehicle.findMany({ where: own, include: code, orderBy: { plateNumber: "asc" } }),
    db.vehicleAssignment.findMany({ where: { vehicle: own }, include: { driver: name, vehicle: { select: { plateNumber: true } } }, orderBy: { startDate: "asc" } }),
    db.cashEntry.findMany({ where: { organizationId }, include: { driver: name, vehicle: { select: { plateNumber: true } }, box: { select: { period: true, holder: { select: { name: true } } } } }, orderBy: { createdAt: "asc" } }),
    db.driverTransaction.findMany({ where: own, include: { driver: name }, orderBy: [{ date: "asc" }, { createdAt: "asc" }] }),
    db.driverCost.findMany({ where: { driver: own }, include: { driver: name }, orderBy: [{ date: "asc" }, { createdAt: "asc" }] }),
    db.driverMove.findMany({ where: { driver: own }, include: { driver: name }, orderBy: { date: "asc" } }),
    db.vehicleIncident.findMany({ where: { vehicle: own }, include: { driver: name, vehicle: { select: { plateNumber: true } } }, orderBy: { at: "asc" } }),
    db.salarySheet.findMany({ where: { organizationId }, include: { company: { select: { code: true } }, lines: { include: { driver: name } } }, orderBy: [{ period: "asc" }, { createdAt: "asc" }] }),
    db.driverGear.findMany({ where: { driver: own }, include: { driver: name } }),
  ]);
  const no = (d: { number: number } | null | undefined) => (d ? driverNumber(d.number) : null);
  const sar = (x: unknown) => (x === null || x === undefined ? null : Number(x));
  const wb = new ExcelJS.Workbook();
  const add = (title: string, head: string[], rows: unknown[][]) => {
    const ws = wb.addWorksheet(title, { views: [{ state: "frozen", ySplit: 1 }] });
    ws.addRow(head).font = { bold: true };
    for (const r of rows) ws.addRow(r as ExcelJS.CellValue[]);
    head.forEach((h, i) => { ws.getColumn(i + 1).width = Math.min(40, Math.max(h.length + 3, ...rows.slice(0, 200).map((r) => String(r[i] instanceof Date ? "2026-12-31" : (r[i] ?? "")).length + 2))); });
  };
  add("Drivers", ["Driver Number", "Kind", "Name", "Name (Arabic)", "Company", "Staff number", "Status", "Iqama", "Passport", "Nationality", "Date of birth", "Mobile", "City", "Bank", "IBAN", "Started on"],
    drivers.map((d) => [no(d), d.kind === "FREELANCER" ? "Freelancer" : "Kafala", d.fullNameEn, d.fullNameAr, d.company.code, d.employeeCode, d.status, d.iqamaNumber, d.passportNumber, d.nationality, d.dateOfBirth, d.phone, d.city, d.bankName, d.iban, d.joinDate]));
  add("Papers", ["Driver Number", "Driver", "Paper", "Number", "Issued", "Expires", "Checked", "Replaced on"], papers.map((p) => [no(p.driver), p.driver.fullNameEn, p.type, p.number, p.issueDate, p.expiryDate, p.verified ? "Yes" : "No", p.replacedAt]));
  add("Cars", ["Plate", "Company", "Make", "Model", "Year", "Colour", "Status", "Chassis number", "Own or rented", "Rented from", "Rent each month", "Rent ends", "Km", "Km read on", "Next service at km", "Next service on", "Registration expires", "Insurance expires", "Inspection expires", "Operating card expires"],
    cars.map((v) => [v.plateNumber, v.company.code, v.make, v.model, v.year, v.color, v.status, v.chassisNumber, v.ownership, v.rentedFrom, sar(v.rentPerMonth), v.rentEnds, v.odometerKm, v.odometerAt, v.serviceAtKm, v.serviceAtDate, v.registrationExpiry, v.insuranceExpiry, v.inspectionExpiry, v.permitExpiry]));
  add("Who had which car", ["Plate", "Driver Number", "Driver", "From", "To", "Agreed return", "Km a day", "Note"], moves.map((m) => [m.vehicle.plateNumber, no(m.driver), m.driver.fullNameEn, m.startDate, m.endDate, m.returnBy, m.kmPerDay, m.notes]));
  add("Car incidents", ["Date", "Plate", "Driver Number", "Driver", "Kind", "Where", "What happened", "Report number", "Cost", "Charged to driver", "Closed on"], incidents.map((x) => [x.at, x.vehicle.plateNumber, no(x.driver), x.driver?.fullNameEn, x.kind, x.place, x.text, x.reportNumber, sar(x.cost), sar(x.charged), x.closedAt]));
  add("Petty cash", ["Date", "Month", "Kept by", "Kind", "Amount", "For", "Driver", "Car"], cash.map((e) => [e.date, e.box.period, e.box.holder.name, e.kind, Number(e.amount), e.description, e.driver?.fullNameEn, e.vehicle?.plateNumber]));
  add("Driver costs", ["Date", "Driver Number", "Driver", "Cost", "Total", "Company pays", "Driver pays", "Someone else pays", "Who", "Months", "Reference", "Note", "Cancelled on", "Why cancelled"],
    costs.map((x) => [x.date, no(x.driver), x.driver.fullNameEn, x.label, sar(x.total), sar(x.companyPart), sar(x.driverPart), sar(x.otherPart), x.otherName, x.months, x.reference, x.note, x.voidedAt, x.voidReason]));
  add("Joining and leaving", ["Date", "Driver Number", "Driver", "Joins or leaves", "How", "Other company", "Reference", "Transfer number", "Iqama days left", "Closed on", "Note"], joins.map((x) => [x.date, no(x.driver), x.driver.fullNameEn, x.kind, x.way, x.otherCompany, x.reference, x.transferNo, x.iqamaLeft, x.closedAt, x.note]));
  add("Things given", ["Driver Number", "Driver", "Thing", "How many", "Size or number", "Given on", "Returned on", "State", "Note"], gear.map((x) => [no(x.driver), x.driver.fullNameEn, x.label, x.quantity, x.serial, x.givenAt, x.returnedAt, x.returnState, x.returnNote ?? x.note]));
  add("Salaries", ["Month", "Company", "File", "State", "Driver Number", "Driver", "Salary in the Excel", "Taken for borrowed money", "Paid", "Owed before", "Owed after", "Chosen by", "Added on"],
    sheets.flatMap((s) => s.lines.map((l) => [s.period, s.company.code, s.fileName, s.status, no(l.driver), l.driver.fullNameEn, sar(l.net), sar(l.take), sar(l.pay), sar(l.owedBefore), sar(l.owedAfter), l.decidedBy, s.postedAt])));
  add("Driver money", ["Date", "Driver Number", "Driver", "Type", "Account", "Amount", "Month", "How", "Note"], money.map((x) => [x.date, no(x.driver), x.driver.fullNameEn, x.type, x.account, Number(x.amount), x.period, x.method, x.description]));
  const bytes = await wb.xlsx.writeBuffer();
  return new Response(new Uint8Array(bytes as ArrayBuffer), {
    headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Content-Disposition": `attachment; filename="everything_${dayInRiyadh()}.xlsx"`, "Cache-Control": "no-store" },
  });
}
