"""HungerStation monthly report: parsing, pay calculation and reconciliation.

Pure Python (no Odoo imports) so it can be tested on its own.

The report has these sheets (names as HungerStation sends them):
 - "Co LVL"             company totals for the month
 - "Rider LVL"          one row per rider with earnings, penalties and "Rider Balance" (cash held)
 - "Breakdown"          raw metrics per rider: active flag, rate, hours, days, distance
 - "Supervisor Data"    rider roster: HungerStation ID, iqama, name, Nafath status
 - "Rider_Bonus_Wallet" bonuses per rider

Columns that companies add by hand ("Actual user", "Salary", "Payable amount") are ignored,
except "Rent days", which is used when no vehicle assignment exists in the system.
"Actual user" is never imported: one verified rider per app account.
"""
import io
import re
from dataclasses import dataclass, field
from datetime import date, datetime

PENALTY_COLUMNS = (
    "acceptance_rate_penalties",
    "contact_rate_penalties",
    "stacking_deduction",
    "declined_penalties_day_logic",
    "late_penalty",
    "no_show_penalty",
    "no_show_penalty_special_cities",
    "daily_acceptance_rate_penalty",
    "missed_days_penalty",
    "working_days_penalty",
)


def r2(n):
    return round(n + 1e-9 if n >= 0 else n - 1e-9, 2)


def header_key(h):
    return re.sub(r"\s+", " ", str(h if h is not None else "")).strip().lower()


def num(v):
    if v is None or v == "":
        return 0.0
    if isinstance(v, bool):
        return float(v)
    if isinstance(v, (int, float)):
        return float(v)
    cleaned = re.sub(r"[^0-9.\-]", "", str(v))
    try:
        return float(cleaned)
    except ValueError:
        return 0.0


def id_text(v):
    """IDs are always text. Numbers are converted without scientific notation."""
    if v is None:
        return ""
    if isinstance(v, float):
        return str(int(round(v)))
    if isinstance(v, int):
        return str(v)
    return str(v).strip()


def to_bool(v):
    if isinstance(v, bool):
        return v
    if v is None or v == "":
        return None
    s = str(v).strip().lower()
    if s in ("true", "yes", "1"):
        return True
    if s in ("false", "no", "0"):
        return False
    return None


def _get(row, *keys):
    for k in keys:
        if k in row:
            return row[k]
    return None


def sheet_rows(ws):
    rows = ws.iter_rows(values_only=True)
    try:
        header = next(rows)
    except StopIteration:
        return []
    keys = [header_key(h) for h in header]
    out = []
    for values in rows:
        row = {}
        has_value = False
        for k, v in zip(keys, values):
            if not k or v is None or v == "":
                continue
            if isinstance(v, str):
                v = v.strip()
                if not v:
                    continue
            row[k] = v
            has_value = True
        if has_value:
            out.append(row)
    return out


def find_sheet(wb, names):
    wanted = {n.strip().lower() for n in names}
    for ws in wb.worksheets:
        if ws.title.strip().lower() in wanted:
            return ws
    return None


@dataclass
class HsRider:
    external_id: str
    completed_orders: float
    basic_payment: float
    distance_payment: float
    segment_payment: float
    courier_basic_payment: float
    penalties: dict
    rider_balance: float  # cash the rider holds, deducted by HungerStation
    supervisor_deduction: float  # negative or 0
    rent_days_from_file: float | None


@dataclass
class HsBreakdown:
    external_id: str
    is_active: bool | None
    city: str | None
    vehicle_type: str | None
    basic_rate: float | None
    working_hours: float
    working_days: float
    distance_payable_km: float
    segment: str | None
    inactive_reason: str | None


@dataclass
class HsReport:
    period: str | None
    contract_name: str | None
    company: dict | None
    riders: list
    breakdown: dict
    roster: list
    bonuses: dict
    problems: list = field(default_factory=list)


def parse_report(data: bytes) -> HsReport:
    import openpyxl  # shipped with Odoo

    wb = openpyxl.load_workbook(io.BytesIO(data), data_only=True, read_only=True)
    try:
        return parse_workbook(wb)
    finally:
        wb.close()


def parse_workbook(wb) -> HsReport:
    problems = []
    rider_sheet = find_sheet(wb, ["Rider LVL", "Rider Level"])
    if rider_sheet is None:
        raise ValueError('The file has no "Rider LVL" sheet. Is it a HungerStation monthly report?')

    riders, seen = [], set()
    for r in sheet_rows(rider_sheet):
        ext = id_text(_get(r, "rider_id", "rider id"))
        if not ext:
            continue
        if ext in seen:
            problems.append(f'Rider {ext} appears more than once in "Rider LVL".')
        seen.add(ext)
        rent = _get(r, "rent days")
        riders.append(HsRider(
            external_id=ext,
            completed_orders=num(r.get("completed_orders")),
            basic_payment=num(r.get("basic_payment")),
            distance_payment=num(r.get("distance_payment")),
            segment_payment=num(r.get("segment_payment")),
            courier_basic_payment=num(r.get("courier_basic_payment")),
            penalties={k: num(r.get(k)) for k in PENALTY_COLUMNS},
            rider_balance=num(r.get("rider balance")),
            supervisor_deduction=-abs(num(r.get("supervisor deduction"))),
            rent_days_from_file=None if rent in (None, "") else num(rent),
        ))

    breakdown, period, contract_name = {}, None, None
    b_sheet = find_sheet(wb, ["Breakdown"])
    if b_sheet is not None:
        for r in sheet_rows(b_sheet):
            ext = id_text(r.get("rider_id"))
            if not ext:
                continue
            rm = r.get("report_month")
            if isinstance(rm, (datetime, date)) and not period:
                period = rm.strftime("%Y-%m")
            if not contract_name and r.get("contract name"):
                contract_name = str(r["contract name"])
            breakdown[ext] = HsBreakdown(
                external_id=ext,
                is_active=to_bool(r.get("is_active")),
                city=str(r["city_name"]) if r.get("city_name") else None,
                vehicle_type=str(r["rider_vehicle_type"]) if r.get("rider_vehicle_type") else None,
                basic_rate=None if r.get("basic_rate") is None else num(r.get("basic_rate")),
                working_hours=num(_get(r, "working_hours", "total_monthly_working_hours")),
                working_days=num(r.get("working_days")),
                distance_payable_km=num(r.get("manhattan_distance_payable")),
                segment=str(r["segment"]) if r.get("segment") else None,
                inactive_reason=str(r["inactive_reason"]) if r.get("inactive_reason") else None,
            )
    else:
        problems.append('No "Breakdown" sheet, so rates and working days cannot be checked.')

    roster = []
    s_sheet = find_sheet(wb, ["Supervisor Data"])
    if s_sheet is not None:
        for r in sheet_rows(s_sheet):
            ext = id_text(_get(r, "hunger id number", "rider_id", "rider id"))
            if not ext:
                continue
            iq = id_text(_get(r, "iqama number", "iqama"))
            name = _get(r, "rider name")
            nafath = _get(r, "nafath status")
            roster.append({
                "external_id": ext,
                "iqama_number": iq or None,
                "name": str(name).strip() if name else None,
                "nafath_status": str(nafath).strip() if nafath else None,
            })

    bonuses = {}
    bonus_sheet = find_sheet(wb, ["Rider_Bonus_Wallet", "Rider Bonus Wallet"])
    if bonus_sheet is not None:
        for r in sheet_rows(bonus_sheet):
            ext = id_text(_get(r, "rider id", "rider_id"))
            if ext:
                bonuses[ext] = bonuses.get(ext, 0.0) + num(_get(r, "bonus achieved", "bonus"))

    company = None
    c_sheet = find_sheet(wb, ["Co LVL", "Company Level"])
    if c_sheet is not None:
        rows = sheet_rows(c_sheet)
        if len(rows) > 1:
            problems.append('"Co LVL" has more than one contract row; only the first is checked.')
        if rows:
            r = rows[0]
            known = {
                "contract name", "vat no.", "completed_orders", "basic_payment", "distance_payment",
                "segment_payment", "amount excl. vat", "vat", "amount incl. vat", "courier_basic_payment",
                "rider balance", "total deduction", "net ftr", "beneficiary name", "iban", "bank name",
                *PENALTY_COLUMNS,
            }
            other = {}
            for k, v in r.items():
                # Month-specific extras such as "Driver Card Support Oct 2026" are earnings.
                # Deductions such as "CAR Deduction" are part of Total Deduction, not earnings.
                if k in known or "deduction" in k:
                    continue
                n = num(v)
                if isinstance(v, (int, float)) or n:
                    other[k] = n
            company = {
                "contract_name": str(r["contract name"]) if r.get("contract name") else None,
                "vat_number": id_text(r["vat no."]) if r.get("vat no.") else None,
                "completed_orders": num(r.get("completed_orders")),
                "basic_payment": num(r.get("basic_payment")),
                "distance_payment": num(r.get("distance_payment")),
                "segment_payment": num(r.get("segment_payment")),
                "penalties": {k: num(r.get(k)) for k in PENALTY_COLUMNS if k in r},
                "other_earnings": other,
                "amount_excl_vat": num(r.get("amount excl. vat")),
                "vat": num(r.get("vat")),
                "amount_incl_vat": num(r.get("amount incl. vat")),
                "rider_balance": num(r.get("rider balance")),
                "total_deduction": num(r.get("total deduction")),
                "net_payable": num(r.get("net ftr")),
            }
            contract_name = contract_name or company["contract_name"]
    else:
        problems.append('No "Co LVL" sheet, so company totals cannot be reconciled.')

    return HsReport(period, contract_name, company, riders, breakdown, roster, bonuses, problems)


# ─── Pay calculation ────────────────────────────────────────────────────────

DEFAULT_CONFIG = {
    "active_order_rate": 8.0,
    "inactive_order_rate": 6.0,
    "active_km_rate": 1.15,
    "inactive_km_rate": 0.90,
    "car_rent_per_day": 26.67,  # used only when no vehicle assignment applies
    "include_bonus_wallet": True,
    "deduct_car_rent": True,    # False: no car rent is cut from pay
}


def calculate_line(rider: HsRider, breakdown: HsBreakdown | None = None, bonus=0.0,
                   assignment_rent=None, instalments=(), config=None):
    """Pay for one rider.

    assignment_rent: (days, amount) from vehicle assignments in the system, or None.
    instalments: [(loan_id, amount)] loan instalments due this period.
    Returns a dict; amounts in SAR, deductions as positive numbers, net may be negative.
    """
    cfg = {**DEFAULT_CONFIG, **(config or {})}
    b = breakdown
    warnings = []

    earnings = {
        "basic_payment": rider.basic_payment,
        "distance_payment": r2(rider.distance_payment),
        "segment_payment": rider.segment_payment,
        "courier_basic_payment": rider.courier_basic_payment,
        "bonus_wallet": bonus if cfg["include_bonus_wallet"] else 0.0,
    }
    penalties = {k: v for k, v in rider.penalties.items() if v}

    car_rent, car_rent_days, car_rent_source = 0.0, 0.0, "none"
    if not cfg["deduct_car_rent"]:
        pass
    elif assignment_rent and assignment_rent[0] > 0:
        car_rent_days, car_rent = assignment_rent[0], r2(assignment_rent[1])
        car_rent_source = "vehicle_assignment"
    elif rider.rent_days_from_file:
        car_rent_days = rider.rent_days_from_file
        car_rent = r2(car_rent_days * cfg["car_rent_per_day"])
        car_rent_source = "report_rent_days"

    loan_total = r2(sum(a for _l, a in instalments))
    gross = r2(sum(earnings.values()))
    penalty_total = r2(sum(penalties.values()))  # negative
    supervisor = rider.supervisor_deduction  # negative or 0
    total_deductions = r2(-penalty_total + rider.rider_balance + car_rent - supervisor + loan_total)
    net = r2(gross - total_deductions)

    if b:
        if b.basic_rate is not None and abs(rider.completed_orders * b.basic_rate - rider.basic_payment) > 0.01:
            warnings.append(f"Basic pay {rider.basic_payment:g} does not equal "
                            f"{rider.completed_orders:g} orders × {b.basic_rate:g}.")
        expected = cfg["active_order_rate"] if b.is_active else cfg["inactive_order_rate"]
        if b.is_active is not None and b.basic_rate is not None and b.basic_rate != expected:
            warnings.append(f"Rate per order is {b.basic_rate:g} but the configured rate for "
                            f"{'active' if b.is_active else 'inactive'} riders is {expected:g}.")
        if b.distance_payable_km > 0 and b.is_active is not None:
            km_rate = rider.distance_payment / b.distance_payable_km
            expected_km = cfg["active_km_rate"] if b.is_active else cfg["inactive_km_rate"]
            if abs(km_rate - expected_km) > 0.01:
                warnings.append(f"Distance pay works out to {km_rate:.3f} SAR per km, expected {expected_km:g}.")
        if car_rent_days > 0 and b.working_days > 0 and car_rent_days - b.working_days >= 10:
            warnings.append(f"Car rent charged for {car_rent_days:g} days but the rider worked {b.working_days:g} days.")
    if net < 0:
        warnings.append(f"Net pay is negative ({net:.2f}). It will be carried forward as money the rider owes.")

    return {
        "earnings": earnings,
        "penalties": penalties,
        "penalty_total": penalty_total,
        "cash_held": rider.rider_balance,
        "car_rent": car_rent,
        "car_rent_days": car_rent_days,
        "car_rent_source": car_rent_source,
        "supervisor": supervisor,
        "loans": list(instalments),
        "loan_total": loan_total,
        "gross": gross,
        "total_deductions": total_deductions,
        "net": net,
        "warnings": warnings,
    }


# ─── Reconciliation ─────────────────────────────────────────────────────────

def reconcile(report: HsReport, tolerance=0.05):
    """Checks our rider totals against HungerStation's company totals. Returns (ok, checks)."""
    c = report.company
    if not c:
        return False, []
    checks = []

    def s(f):
        return r2(sum(f(r) for r in report.riders))

    def add(name, report_value, ours):
        checks.append({"name": name, "report": r2(report_value), "ours": r2(ours),
                       "ok": abs(report_value - ours) <= tolerance})

    add("Completed orders", c["completed_orders"], s(lambda r: r.completed_orders))
    add("Basic payment", c["basic_payment"], s(lambda r: r.basic_payment))
    add("Distance payment", c["distance_payment"], s(lambda r: r.distance_payment))
    add("Segment payment", c["segment_payment"], s(lambda r: r.segment_payment))
    for k, v in c["penalties"].items():
        add(k.replace("_", " ").capitalize(), v, s(lambda r, k=k: r.penalties.get(k, 0.0)))
    add("Rider balance (cash held)", c["rider_balance"], s(lambda r: r.rider_balance))

    rider_total = s(lambda r: r.basic_payment + r.distance_payment + r.segment_payment
                    + r.courier_basic_payment + sum(r.penalties.values()))
    extras = sum(c["other_earnings"].values())
    add("Amount excluding VAT", c["amount_excl_vat"], rider_total + extras)
    add("VAT at 15%", c["vat"], c["amount_excl_vat"] * 0.15)
    add("Net payable (incl. VAT − deductions)", c["net_payable"], c["amount_incl_vat"] - c["total_deduction"])
    return all(x["ok"] for x in checks), checks
