"""Keeta riders paid as a monthly salary with conditions (Mashariq's salary sheet).

Pure Python (no Odoo imports) so it can be tested on its own.

The rules mirror the formulas in Mashariq's monthly Keeta salary sheet:

  valid rider:
    basic salary      = 5300 / 26 × online days
    order target      = ROUND(450 / 26 × online days)
    order difference  = delivered orders − target
    extra orders      = difference × 7 when over the target
    less orders       = difference × 10 when under the target (a deduction)
    experience        = −ROUNDDOWN(|2000 / 26 × online days − experience incentive|) (a deduction)
  invalid rider:
    pay               = delivered orders × 6, nothing else from the rules above
  then the sheet's own columns are added as they are (signed): Keeta deduction, food compensation,
  advance, HR deduction, traffic fine, bonus, old adjustments, protection;
  and the net is rounded up away from zero (Excel ROUNDUP).

No car rent is cut: the company owns its cars. The sheet's "Vehicle Rent" column is read only to
compare our net with the sheet's net, with that rent added back.

On-time rate and cancellation conditions apply when the pay rule sets their limits.
"""
import io
import math
import re
from dataclasses import dataclass, field
from decimal import ROUND_HALF_UP, Decimal

DEFAULT_SALARY_CONFIG = {
    "monthly_salary": 5300.0,
    "full_month_days": 26.0,
    "order_target": 450.0,
    "extra_order_rate": 7.0,
    "missing_order_rate": 10.0,
    "experience_cap": 2000.0,
    "invalid_order_rate": 6.0,       # what an invalid rider earns per order
    "min_on_time_rate": 0.0,         # e.g. 0.95; 0 = off
    "on_time_deduction": 0.0,        # fixed amount when under the minimum
    "max_cancellations": -1.0,       # -1 = off
    "cancellation_rate": 0.0,        # per cancellation over the limit
    "round_net_up": True,
}

# Sheet columns added to the net as they are (signed), by normalised header.
SHEET_ITEMS = {
    "deduction": "Keeta deduction",
    "food compensation": "Food compensation",
    "advance paid by ibrahim": "Advance paid by staff",
    "hr deduction": "HR deduction",
    "traffic fine": "Traffic fine",
    "bonus": "Bonus",
    "old adjustments": "Old adjustments",
    "protection": "Protection",
}
SHEET_RENT_COLUMN = "vehicle rent"   # not cut from pay; only used to compare with the sheet's net


def r2(n):
    return float(Decimal(str(n)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP))


def excel_round(n):
    return float(Decimal(str(n)).quantize(Decimal("1"), rounding=ROUND_HALF_UP))


def excel_roundup(n):
    n = round(n, 6)
    return float(math.ceil(n)) if n >= 0 else float(-math.ceil(-n))


def header_key(h):
    return re.sub(r"\s+", " ", str(h if h is not None else "")).strip().lower()


def num(v):
    if v is None or v == "":
        return 0.0
    if isinstance(v, bool):
        return float(v)
    if isinstance(v, (int, float)):
        return float(v)
    s = str(v).strip()
    neg = s.startswith("-") or s.startswith("(") or "-" in s[:5]
    cleaned = re.sub(r"[^0-9.]", "", s)
    try:
        n = float(cleaned) if cleaned else 0.0
    except ValueError:
        return 0.0
    return -n if neg else n


def id_text(v):
    if v is None:
        return ""
    if isinstance(v, float):
        return str(int(round(v)))
    if isinstance(v, int):
        return str(v)
    return str(v).strip()


@dataclass
class KeetaRider:
    external_id: str
    name: str | None = None
    is_valid: bool = True
    online_days: float = 0.0
    orders: float = 0.0
    experience_incentive: float = 0.0
    capacity_incentive: float = 0.0          # not part of the net in the sheet
    on_time_rate: float | None = None
    cancellations: float = 0.0
    sheet_items: dict = field(default_factory=dict)   # normalised header -> signed amount
    sheet_net: float | None = None
    sheet_rent: float = 0.0                  # the sheet's vehicle rent (negative), never cut
    shared_account: bool = False             # sheet says someone else rides this account


@dataclass
class KeetaSheet:
    riders: list
    problems: list


def _rows_with_unique_keys(ws):
    rows = ws.iter_rows(values_only=True)
    try:
        header = next(rows)
    except StopIteration:
        return []
    keys, seen = [], {}
    for h in header:
        k = header_key(h)
        if k:
            seen[k] = seen.get(k, 0) + 1
            if seen[k] > 1:
                k = f"{k} {seen[k]}"
        keys.append(k)
    out = []
    for values in rows:
        row = {k: v for k, v in zip(keys, values) if k and v not in (None, "")}
        if row:
            out.append(row)
    return out


def parse_sheet(data: bytes) -> KeetaSheet:
    import openpyxl

    wb = openpyxl.load_workbook(io.BytesIO(data), data_only=True, read_only=True)
    try:
        ws = wb.worksheets[0]
        ws.reset_dimensions()          # some exports declare a wrong sheet size; read every cell
        rows = _rows_with_unique_keys(ws)
    finally:
        wb.close()
    if not rows or not any("courier id" in r for r in rows):
        raise ValueError('The first sheet has no "Courier ID" column. Is it the Keeta salary sheet?')
    riders, problems, seen = [], [], set()
    for r in rows:
        ext = id_text(r.get("courier id"))
        if not ext:
            continue
        if ext in seen:
            problems.append(f"Courier {ext} appears more than once.")
        seen.add(ext)
        valid_text = str(r.get("is valid", "")).strip().lower()
        is_valid = not (valid_text.startswith("in") or valid_text in ("no", "false", "0"))
        name = str(r["courier name"]).strip() if r.get("courier name") else None
        actual = str(r["actual user"]).strip() if r.get("actual user") else None
        riders.append(KeetaRider(
            external_id=ext,
            name=name,
            is_valid=is_valid,
            online_days=num(r.get("online days-valid", r.get("online days"))),
            orders=num(r.get("delivered orders")),
            experience_incentive=num(r.get("experience incentive")),
            capacity_incentive=num(r.get("valid da capacity incentives")),
            on_time_rate=(num(r["on time rate"]) / (100 if num(r["on time rate"]) > 1 else 1)) if r.get("on time rate") not in (None, "") else None,
            cancellations=num(r.get("cancelled orders")),
            sheet_items={k: num(r.get(k)) for k in SHEET_ITEMS if num(r.get(k))},
            sheet_net=num(r["net salary"]) if r.get("net salary") not in (None, "") else None,
            sheet_rent=num(r.get(SHEET_RENT_COLUMN)),
            shared_account=bool(actual and name and actual.strip().lower() != name.lower()),
        ))
    return KeetaSheet(riders, problems)


def comparable_sheet_net(rider: KeetaRider):
    """The sheet's net with its vehicle rent added back, since rent is not cut."""
    if rider.sheet_net is None:
        return None
    return r2(rider.sheet_net - rider.sheet_rent)


def sheet_tolerance(rider: KeetaRider):
    """How far our net may be from the sheet's net with rent added back, from rounding alone.

    The sheet rounds its net away from zero (ROUNDUP). Adding the rent back can move the net by up to
    one riyal when the rent has halalas, or when the sheet's net was negative and turns positive
    (−346.06 rounds to −347 in the sheet, while 1,053.94 rounds to 1,054 for us)."""
    if not rider.sheet_rent or rider.sheet_net is None:
        return 0.009
    comparable = rider.sheet_net - rider.sheet_rent
    if not float(rider.sheet_rent).is_integer() or rider.sheet_net < 0 <= comparable:
        return 1.009
    return 0.009


def calculate_salary(rider: KeetaRider, config=None, instalments=(), adjustment=0.0):
    """Salary for one rider. Returns itemised amounts; deductions as positive numbers; net may be negative.

    adjustment: signed manual amount approved by a manager (more than zero pays the rider more). It is
    added after rounding and kept out of gross and deductions, so it shows as its own line.
    """
    c = {**DEFAULT_SALARY_CONFIG, **(config or {})}
    days_full = c["full_month_days"] or 26.0
    warnings = []
    if rider.is_valid:
        base = c["monthly_salary"] / days_full * rider.online_days
        target = excel_round(c["order_target"] / days_full * rider.online_days)
        diff = rider.orders - target
        extra = diff * c["extra_order_rate"] if diff > 0 else 0.0
        less = -diff * c["missing_order_rate"] if diff < 0 else 0.0
        experience = float(math.floor(abs(c["experience_cap"] / days_full * rider.online_days
                                          - rider.experience_incentive)))
        invalid_pay = 0.0
        if rider.online_days > days_full:
            warnings.append(f"{rider.online_days:g} online days is more than {days_full:g}.")
    else:
        base = target = diff = extra = less = experience = 0.0
        invalid_pay = rider.orders * c["invalid_order_rate"]
        warnings.append(f"Invalid this month: paid {c['invalid_order_rate']:g} per order only.")

    on_time = 0.0
    if c["min_on_time_rate"] > 0 and rider.on_time_rate is not None and rider.on_time_rate < c["min_on_time_rate"]:
        on_time = c["on_time_deduction"]
        warnings.append(f"On-time rate {rider.on_time_rate:.1%} is under the minimum {c['min_on_time_rate']:.0%}.")
    cancel = 0.0
    if c["max_cancellations"] >= 0 and rider.cancellations > c["max_cancellations"]:
        over = rider.cancellations - c["max_cancellations"]
        cancel = over * c["cancellation_rate"]
        warnings.append(f"{rider.cancellations:g} cancellations, {over:g} over the limit.")

    items = dict(rider.sheet_items)
    other_earn = {k: v for k, v in items.items() if v > 0}
    other_ded = {k: -v for k, v in items.items() if v < 0}
    loans = sum(a for _l, a in instalments)

    total = (base + extra + invalid_pay + sum(other_earn.values())
             - less - experience - on_time - cancel - sum(other_ded.values()) - loans)
    net = excel_roundup(total) if c["round_net_up"] else r2(total)
    rounding = r2(net - total)

    gross = r2(base + extra + invalid_pay + sum(other_earn.values()) + max(rounding, 0))
    performance = r2(less + experience + on_time + cancel)
    other_deductions = r2(sum(other_ded.values()) + max(-rounding, 0))
    total_deductions = r2(performance + other_deductions + loans)
    # Keep the parts adding up to the rounded net exactly.
    gross = r2(net + total_deductions)
    adjustment = r2(adjustment or 0.0)
    net = r2(net + adjustment)

    if diff < 0:
        warnings.insert(0, f"{-diff:g} orders under the target of {target:g}.")
    if rider.experience_incentive > c["experience_cap"] / days_full * rider.online_days and rider.is_valid:
        warnings.append("Experience incentive is above the cap, and the sheet's formula deducts the gap anyway.")
    if rider.shared_account:
        warnings.append("The sheet says someone else rides this account. One rider per app account: check it.")
    sheet_net = comparable_sheet_net(rider)
    if sheet_net is not None and abs(sheet_net - net) > sheet_tolerance(rider):
        warnings.append(f"Net differs from the sheet: ours {net:.2f}, sheet {sheet_net:.2f}.")
    if net < 0:
        warnings.append(f"Net pay is negative ({net:.2f}). It is carried forward as money the rider owes.")

    labels = {**SHEET_ITEMS}
    detail = []
    for k, v in other_earn.items():
        detail.append(f"{labels.get(k, k)} +{v:.2f}")
    for k, v in other_ded.items():
        detail.append(f"{labels.get(k, k)} -{v:.2f}")
    if rounding:
        detail.append(f"Rounding {rounding:+.2f}")
    return {
        "base_salary": r2(base),
        "order_target": target,
        "order_difference": diff,
        "extra_order_pay": r2(extra),
        "invalid_order_pay": r2(invalid_pay),
        "missing_order_deduction": r2(less),
        "experience_deduction": r2(experience),
        "on_time_deduction": r2(on_time),
        "cancellation_deduction": r2(cancel),
        "performance_deduction": performance,
        "other_earnings": r2(sum(other_earn.values()) + max(rounding, 0)),
        "other_deductions": other_deductions,
        "other_detail": ", ".join(detail),
        "loans": list(instalments),
        "loan_total": r2(loans),
        "gross": gross,
        "total_deductions": total_deductions,
        "manual_adjustment": adjustment,
        "sheet_net": sheet_net,
        "net": net,
        "warnings": warnings,
    }


def reconcile(sheet: KeetaSheet, results: dict):
    """Our nets against the sheet's Net Salary column (with the sheet's vehicle rent added back).
    results: external_id -> calculate_salary() output."""
    with_net = [r for r in sheet.riders if r.sheet_net is not None]
    if not with_net:
        return False, []
    sheet_total = sum(comparable_sheet_net(r) for r in with_net)
    ours_total = sum(results[r.external_id]["net"] for r in with_net)
    differ = sum(1 for r in with_net
                 if abs(results[r.external_id]["net"] - comparable_sheet_net(r)) > sheet_tolerance(r))
    total_tolerance = 0.05 + sum(1 for r in with_net if sheet_tolerance(r) > 0.5)
    checks = [
        {"name": "Riders", "report": float(len(sheet.riders)), "ours": float(len(results)), "ok": len(sheet.riders) == len(results)},
        {"name": "Net salary total", "report": r2(sheet_total), "ours": r2(ours_total),
         "ok": abs(sheet_total - ours_total) <= total_tolerance},
        {"name": "Riders whose net differs from the sheet", "report": 0.0, "ours": float(differ), "ok": differ == 0},
    ]
    return all(c["ok"] for c in checks), checks


# ─── Keeta performance export (on-time rate and rejected tasks) ─────────────

@dataclass
class KeetaPerformance:
    courier_id: str
    on_time_rate: float | None = None       # 0..1, None when Keeta shows no rate ("-" or no deliveries)
    rejected_by_courier: float | None = None
    delivered: float = 0.0


@dataclass
class KeetaPerformanceReport:
    couriers: dict           # courier_id -> KeetaPerformance
    has_on_time: bool
    has_rejections: bool
    problems: list


def _find(keys, *patterns):
    for p in patterns:
        for k in keys:
            if k and p in k:
                return k
    return None


def _rate(v):
    if v in (None, "", "-"):
        return None
    n = num(v)
    return n / 100 if n > 1 else n


def parse_performance(data: bytes) -> KeetaPerformanceReport:
    """Reads Keeta's courier performance export (or the rank plan export) for on-time rate and the
    tasks the courier rejected. A courier listed on several rows is added up; the on-time rate is
    weighted by delivered tasks."""
    import openpyxl

    wb = openpyxl.load_workbook(io.BytesIO(data), data_only=True, read_only=True)
    try:
        ws = wb.worksheets[0]
        ws.reset_dimensions()          # Keeta's export declares a one-column sheet size
        rows = list(ws.iter_rows(values_only=True))
    finally:
        wb.close()
    if not rows:
        raise ValueError("The file is empty.")
    keys = [header_key(h) for h in rows[0]]
    id_key = _find(keys, "courier id")
    if not id_key:
        raise ValueError('The first sheet has no "Courier ID" column. Is it a Keeta courier report?')
    on_time_key = _find(keys, "on-time rate (d)", "on-time rate", "on time rate")
    rejected_key = _find(keys, "rejected tasks (courier)")
    delivered_key = _find(keys, "delivered tasks", "order volume", "delivered orders")
    if not on_time_key and not rejected_key:
        raise ValueError("The file has no on-time rate or rejected tasks column.")

    acc, problems = {}, []
    for values in rows[1:]:
        r = dict(zip(keys, values))
        cid = id_text(r.get(id_key))
        if not cid:
            continue
        delivered = num(r.get(delivered_key)) if delivered_key else 0.0
        rate = _rate(r.get(on_time_key)) if on_time_key else None
        if delivered_key and not delivered:
            rate = None                       # no deliveries: Keeta's 0% is not a real rate
        a = acc.setdefault(cid, {"delivered": 0.0, "weighted": 0.0, "rated": 0.0, "rejected": None})
        a["delivered"] += delivered
        if rate is not None:
            weight = delivered or 1.0
            a["weighted"] += rate * weight
            a["rated"] += weight
        if rejected_key:
            a["rejected"] = (a["rejected"] or 0.0) + num(r.get(rejected_key))
    couriers = {
        cid: KeetaPerformance(
            courier_id=cid,
            on_time_rate=(a["weighted"] / a["rated"]) if a["rated"] else None,
            rejected_by_courier=a["rejected"],
            delivered=a["delivered"],
        )
        for cid, a in acc.items()
    }
    return KeetaPerformanceReport(couriers, bool(on_time_key), bool(rejected_key), problems)


def base_courier_id(external_id: str) -> str:
    """The salary sheet marks a courier's second line with a suffix such as "-1"."""
    return re.sub(r"-\d+$", "", external_id or "")


def apply_performance(sheet: KeetaSheet, report: KeetaPerformanceReport):
    """Sets on-time rate and cancellations (tasks rejected by the courier) on the salary sheet's riders.
    Returns {external_id: warning} for riders the report does not cover, and report-only courier IDs."""
    sheet_ids = {r.external_id for r in sheet.riders}
    missing, used = {}, set()
    for r in sheet.riders:
        p = report.couriers.get(r.external_id)
        if p is None:
            base = base_courier_id(r.external_id)
            if base != r.external_id and base not in sheet_ids:
                p = report.couriers.get(base)
        if p is None:
            missing[r.external_id] = "Not in the on-time and cancellations report."
            continue
        used.add(p.courier_id)
        if report.has_on_time:
            r.on_time_rate = p.on_time_rate
        if report.has_rejections:
            r.cancellations = p.rejected_by_courier or 0.0
    extra = sorted(set(report.couriers) - used)
    return missing, extra
