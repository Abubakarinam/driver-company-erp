"""Synthetic HungerStation report (no real data) with the same layout as the real one."""
import io
from datetime import datetime

RIDERS = [
    # id, orders, basic, stacking, declined, no_show, distance, segment, rider_balance, rent_days, supervisor
    (1000001, 400, 3200, -40, 0, 0, 1150.0, 0, 300.5, 30, 0),
    (1000002, 20, 120, 0, -100, -10, 45.0, 35, 250.0, 30, -50),
    (1000003, 150, 900, -8, 0, 0, 540.0, 0, 0, 12, 0),
]


def build_hs_workbook(break_company_total=False):
    import openpyxl

    wb = openpyxl.Workbook()
    co = wb.active
    co.title = "Co LVL"
    co.append(["Contract Name", "VAT No.", "  completed_orders", "  basic_payment", "  stacking_deduction",
               "  declined_penalties_day_logic", "  no_show_penalty", "  distance_payment", "  segment_payment",
               "Driver Card Support Oct 2026", "Amount Excl. VAT", "VAT", "Amount Incl. VAT", " Rider Balance",
               "CAR Deduction Oct 2026", "Total Deduction", "Net FTR"])

    def s(i):
        return sum(r[i] for r in RIDERS)

    excl = s(2) + s(3) + s(4) + s(5) + s(6) + s(7) + 500 + (100 if break_company_total else 0)
    vat = excl * 0.15
    co.append(["test_contract", 300000000000003, s(1), s(2), s(3), s(4), s(5), s(6), s(7), 500, excl, vat,
               excl + vat, s(8), 0, s(8), excl + vat - s(8)])

    rl = wb.create_sheet("Rider LVL")
    rl.append(["rider_id", "Actual user", "Rent days", "Contract Name", " completed_orders", " basic_payment",
               " stacking_deduction", " declined_penalties_day_logic", " no_show_penalty", " distance_payment",
               " segment_payment", "Supervisor Deduction", "Rider Balance"])
    for r in RIDERS:
        rl.append([r[0], "SOMEONE ELSE", r[9], "test_contract", r[1], r[2], r[3], r[4], r[5], r[6], r[7], r[10], r[8]])

    bd = wb.create_sheet("Breakdown")
    bd.append(["report_month", "Contract Name", "rider_id", "is_active", "city_name", "rider_vehicle_type",
               "completed_orders", "working_hours", "working_days", "basic_rate", "manhattan_distance_payable"])
    bd.append([datetime(2026, 10, 1), "test_contract", 1000001, True, "Riyadh", "car", 400, 320, 30, 8, 1000])
    bd.append([datetime(2026, 10, 1), "test_contract", 1000002, False, "Riyadh", "car", 20, 15, 4, 6, 50])
    bd.append([datetime(2026, 10, 1), "test_contract", 1000003, False, "Riyadh", "car", 150, 96, 12, 6, 600])

    sd = wb.create_sheet("Supervisor Data")
    sd.append(["Hunger ID Number", "Iqama Number", "Rider Name", "Nafath Status", "Actual User"])
    sd.append([1000001, 2000000001, "Test Rider One", "Done", "SOMEONE ELSE"])
    sd.append([1000002, 2000000002, "Test Rider Two", "Cancel", None])

    bw = wb.create_sheet("Rider_Bonus_Wallet")
    bw.append(["Contract Name", "Rider ID", "Bonus Achieved"])
    bw.append(["test_contract", 1000003, 90])

    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()
