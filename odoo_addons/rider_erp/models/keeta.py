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
  advance, vehicle rent, HR deduction, traffic fine, bonus, old adjustments, protection;
  and the net is rounded up away from zero (Excel ROUNDUP).

On-time rate and cancellation conditions are supported but switched off until their limits are known.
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
    "vehicle rent": "Vehicle rent",
    "hr deduction": "HR deduction",
    "traffic fine": "Traffic fine",
    "bonus": "Bonus",
    "old adjustments": "Old adjustments",
    "protection": "Protection",
}
RENT_KEY = "vehicle rent"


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
            shared_account=bool(actual and name and actual.strip().lower() != name.lower()),
        ))
    return KeetaSheet(riders, problems)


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
    rent = -items.pop(RENT_KEY, 0.0)                    # rent is negative in the sheet
    other_earn = {k: v for k, v in items.items() if v > 0}
    other_ded = {k: -v for k, v in items.items() if v < 0}
    loans = sum(a for _l, a in instalments)

    total = (base + extra + invalid_pay + sum(other_earn.values())
             - less - experience - on_time - cancel - rent - sum(other_ded.values()) - loans)
    net = excel_roundup(total) if c["round_net_up"] else r2(total)
    rounding = r2(net - total)

    gross = r2(base + extra + invalid_pay + sum(other_earn.values()) + max(rounding, 0))
    performance = r2(less + experience + on_time + cancel)
    other_deductions = r2(sum(other_ded.values()) + max(-rounding, 0))
    total_deductions = r2(performance + rent + other_deductions + loans)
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
    if rider.sheet_net is not None and abs(rider.sheet_net - net) > 0.009:
        warnings.append(f"Net differs from the sheet: ours {net:.2f}, sheet {rider.sheet_net:.2f}.")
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
        "car_rent": r2(rent),
        "other_earnings": r2(sum(other_earn.values()) + max(rounding, 0)),
        "other_deductions": other_deductions,
        "other_detail": ", ".join(detail),
        "loans": list(instalments),
        "loan_total": r2(loans),
        "gross": gross,
        "total_deductions": total_deductions,
        "manual_adjustment": adjustment,
        "net": net,
        "warnings": warnings,
    }


def reconcile(sheet: KeetaSheet, results: dict):
    """Our nets against the sheet's Net Salary column. results: external_id -> calculate_salary() output."""
    with_net = [r for r in sheet.riders if r.sheet_net is not None]
    if not with_net:
        return False, []
    sheet_total = sum(r.sheet_net for r in with_net)
    ours_total = sum(results[r.external_id]["net"] for r in with_net)
    differ = sum(1 for r in with_net if abs(results[r.external_id]["net"] - r.sheet_net) > 0.009)
    checks = [
        {"name": "Riders", "report": float(len(sheet.riders)), "ours": float(len(results)), "ok": len(sheet.riders) == len(results)},
        {"name": "Net salary total", "report": r2(sheet_total), "ours": r2(ours_total), "ok": abs(sheet_total - ours_total) <= 0.05},
        {"name": "Riders whose net differs from the sheet", "report": 0.0, "ours": float(differ), "ok": differ == 0},
    ]
    return all(c["ok"] for c in checks), checks
