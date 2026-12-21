import base64
import dataclasses
import io

from odoo.exceptions import UserError
from odoo.tests import BaseCase, TransactionCase, tagged

from ..models import keeta

HEADERS = ["S/R", "Courier ID", "Courier name", "Actual User", "Is Valid", "Online Days-Valid", "Delivered Orders",
           "Valid DA Capacity Incentives", "Experience incentive", "Deduction", "food compensation", "Total Income",
           "Basic Salary", "Orders Target", "Order Difference", "Extra Orders Incentive", "Less Orders Deduction",
           "Experience Incentive Deduction", "Invalid per order income", "Advance Paid by Ibrahim", "Vehicle Rent",
           "HR Deduction", "Traffic Fine", "Bonus", "Old adjustments", "Protection", "Net Salary", "Old adjustments",
           "Status"]


def build_keeta_sheet():
    """Synthetic Keeta salary sheet (made-up riders) with the same columns as Mashariq's sheet."""
    import openpyxl
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "Sheet1"
    ws.append(HEADERS)
    # Short of target: 5300 − 820 − 500 − 1400 − 16.52 − 24.20 = 2539.28 → 2540 in the sheet.
    # The sheet's vehicle rent (1400) is not cut, so ours is 3939.28 → 3940.
    ws.append([1, 9000001, "Test Rider A", "Test Rider A", "Valid", 26, 368, 900, 1500, -16.52, None,
               "SAR 3,000.00", 5300, 450, -82, 0, -820, -500, 0, None, -1400, None, -24.2, None, None, None, 2540, 300, ""])
    # Over target, 25 days: base 5096.15, target ROUND(432.69)=433, +17 × 7 = 119,
    # experience |1923.08 − 1923.08| → 0; rent 1400; bonus 100 → 3915.15 → 3916 in the sheet, 5316 without rent
    ws.append([2, 9000002, "Test Rider B", "Someone Else", "Valid", 25, 450, 0, 2000 / 26 * 25, None, None,
               None, 5096.15, 433, 17, 119, 0, 0, 0, None, -1400, None, None, 100, None, None, 3916, None, ""])
    # Invalid: 40 orders × 6 = 240, rent 1400 → −1160 in the sheet, 240 without rent
    ws.append([3, 9000003, "Test Rider C", None, "Invalid", 4, 40, 0, 0, None, None,
               None, 0, 0, 0, 0, 0, 0, 240, None, -1400, None, None, None, None, None, -1160, None, ""])
    ws.append([None] * len(HEADERS))
    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()


PERF_HEADERS = ["Courier ID", "Courier first name", "Courier last name", "Shift_Valid Days (On-Shift)",
                "Task volumes_Accepted tasks", "Task volumes_Delivered tasks", "Task volumes_Rejected orders",
                "Task volumes_Rejected Tasks (Courier)", "Task volumes_Rejected Tasks (Auto)",
                "Delivery experience_On-time rate (D)"]


def build_performance_report():
    """Synthetic Keeta courier performance export (made-up couriers)."""
    import openpyxl
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.append(PERF_HEADERS)
    ws.append(["9000001", "Test", "A", 26, 380, 368, 5, 4, 1, 0.90])        # under 92%, 4 rejected
    ws.append(["9000002", "Test", "B", 20, 210, 200, 1, 1, 0, 1.0])         # listed on two rows:
    ws.append(["9000002", "Test", "B", 5, 105, 100, 1, 1, 0, 0.94])         # 98% weighted, 2 rejected
    ws.append(["9000009", "Not", "InSheet", 0, 0, 0, 0, 0, 0, "-"])
    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()


MASHARIQ_RULES = {"min_on_time_rate": 92, "on_time_deduction": 300, "max_cancellations": 2, "cancellation_rate": 50}


@tagged("post_install", "-at_install")
class TestKeetaSalary(BaseCase):

    def test_parse(self):
        sheet = keeta.parse_sheet(build_keeta_sheet())
        self.assertEqual(len(sheet.riders), 3)
        a, b, c = sheet.riders
        self.assertEqual(a.external_id, "9000001")
        self.assertEqual(a.sheet_items, {"deduction": -16.52, "traffic fine": -24.2})   # vehicle rent is not cut
        self.assertEqual(a.sheet_rent, -1400)
        self.assertNotIn("old adjustments", a.sheet_items)   # the second "Old adjustments" column is not part of net
        self.assertTrue(b.shared_account)
        self.assertFalse(c.is_valid)

    def test_matches_sheet_formulas(self):
        sheet = keeta.parse_sheet(build_keeta_sheet())
        results = {r.external_id: keeta.calculate_salary(r) for r in sheet.riders}
        a = results["9000001"]
        self.assertEqual(a["missing_order_deduction"], 820)
        self.assertEqual(a["experience_deduction"], 500)
        self.assertEqual(a["net"], 3940)                               # the sheet's 2540 plus its 1400 rent
        self.assertEqual(a["sheet_net"], 3940)
        self.assertAlmostEqual(a["gross"] - a["total_deductions"], 3940, places=2)
        b = results["9000002"]
        self.assertEqual(b["order_target"], 433)
        self.assertEqual(b["extra_order_pay"], 119)
        self.assertEqual(b["net"], 5316)
        self.assertTrue(any("someone else" in w for w in b["warnings"]))
        self.assertEqual(results["9000003"]["net"], 240)
        self.assertFalse(any("differs" in w for r in results.values() for w in r["warnings"]))
        ok, checks = keeta.reconcile(sheet, results)
        self.assertTrue(ok, checks)

    def test_on_time_and_cancellation_conditions(self):
        r = keeta.KeetaRider("K", online_days=26, orders=450, experience_incentive=2000, on_time_rate=0.90,
                             cancellations=9)
        res = keeta.calculate_salary(r, {"min_on_time_rate": 0.95, "on_time_deduction": 300,
                                         "max_cancellations": 5, "cancellation_rate": 20})
        self.assertEqual(res["on_time_deduction"], 300)
        self.assertEqual(res["cancellation_deduction"], 80)
        self.assertEqual(res["net"], 5300 - 380)

    def test_performance_report(self):
        report = keeta.parse_performance(build_performance_report())
        a, b = report.couriers["9000001"], report.couriers["9000002"]
        self.assertAlmostEqual(a.on_time_rate, 0.90)
        self.assertEqual(a.rejected_by_courier, 4)                    # the courier's own, not auto rejections
        self.assertAlmostEqual(b.on_time_rate, (200 * 1.0 + 100 * 0.94) / 300)
        self.assertEqual(b.rejected_by_courier, 2)
        self.assertIsNone(report.couriers["9000009"].on_time_rate)    # no deliveries: no rate
        sheet = keeta.parse_sheet(build_keeta_sheet())
        missing, extra = keeta.apply_performance(sheet, report)
        self.assertEqual(set(missing), {"9000003"})
        self.assertEqual(extra, ["9000009"])
        # A second line in the salary sheet ("-1") takes the courier's figures when the main ID is not there.
        sheet2 = keeta.KeetaSheet([keeta.KeetaRider("9000001-1")], [])
        keeta.apply_performance(sheet2, report)
        self.assertEqual(sheet2.riders[0].cancellations, 4)

    def test_mashariq_on_time_and_cancellation_limits(self):
        report = keeta.parse_performance(build_performance_report())
        sheet = keeta.parse_sheet(build_keeta_sheet())
        keeta.apply_performance(sheet, report)
        cfg = {**MASHARIQ_RULES, "min_on_time_rate": 0.92}
        a = keeta.calculate_salary(sheet.riders[0], cfg)
        self.assertEqual(a["on_time_deduction"], 300)
        self.assertEqual(a["cancellation_deduction"], 100)            # 4 rejected, 2 allowed, 50 each
        self.assertEqual(a["net"], 3540)                               # 3939.28 − 400 = 3539.28, rounded up
        b = keeta.calculate_salary(sheet.riders[1], cfg)
        self.assertEqual(b["on_time_deduction"], 0)                    # 98% passes
        self.assertEqual(b["cancellation_deduction"], 0)               # exactly at the limit
        self.assertEqual(b["net"], 5316)

    def test_sheet_rent_with_halalas_still_matches(self):
        # Sheet: ROUNDUP(5300 − 0.30 − 933.36) = 4367. Ours, with no rent: ROUNDUP(5299.70) = 5300,
        # and the sheet's net with its rent added back is 5300.36: only rounding apart.
        r = keeta.KeetaRider("K", online_days=26, orders=450, experience_incentive=2000,
                             sheet_items={"deduction": -0.30}, sheet_rent=-933.36, sheet_net=4367)
        res = keeta.calculate_salary(r)
        self.assertEqual(res["net"], 5300)
        self.assertFalse(any("differs" in w for w in res["warnings"]))
        ok, _checks = keeta.reconcile(keeta.KeetaSheet([r], []), {"K": res})
        self.assertTrue(ok)

    def test_negative_sheet_net_turning_positive_still_matches(self):
        # Invalid rider: 40 orders × 6 = 240, plus 813.94 = 1053.94. The sheet also cut 1400 rent:
        # −346.06, which it rounds to −347. Adding the rent back gives 1053, but ROUNDUP(1053.94) is 1054.
        r = keeta.KeetaRider("K", is_valid=False, orders=40, sheet_items={"bonus": 813.94},
                             sheet_rent=-1400, sheet_net=-347)
        res = keeta.calculate_salary(r)
        self.assertEqual(res["net"], 1054)
        self.assertFalse(any("differs" in w for w in res["warnings"]))
        ok, _checks = keeta.reconcile(keeta.KeetaSheet([r], []), {"K": res})
        self.assertTrue(ok)

    def test_manual_adjustment_after_rounding(self):
        a = keeta.parse_sheet(build_keeta_sheet()).riders[0]
        res = keeta.calculate_salary(a, adjustment=-40)
        self.assertEqual(res["net"], 3900)
        self.assertEqual(res["manual_adjustment"], -40)
        self.assertAlmostEqual(res["gross"] - res["total_deductions"], 3940, places=2)   # parts stay as calculated
        self.assertTrue(any("differs from the sheet" in w for w in res["warnings"]))
        # A manager kept a hand-typed value in the sheet: the adjustment makes ours match it.
        res = keeta.calculate_salary(dataclasses.replace(a, sheet_net=2600), adjustment=60)
        self.assertEqual(res["net"], 4000)                             # sheet 2600 + its 1400 rent
        self.assertFalse(any("differs from the sheet" in w for w in res["warnings"]))


@tagged("post_install", "-at_install")
class TestKeetaPayroll(TransactionCase):

    def test_import_create_riders_post(self):
        Run = self.env["rider.payroll.run"]
        run = Run.import_keeta_salary(self.env.company, build_keeta_sheet(), "nov.xlsx", "2026-11")
        self.assertTrue(run.reconciled)
        self.assertEqual(run.unlinked_count, 3)
        run.action_create_missing_riders()
        self.assertEqual(run.unlinked_count, 0)
        self.assertTrue(all(run.line_ids.rider_id.mapped("needs_review")))
        self.assertAlmostEqual(run.total_net, 3940 + 5316 + 240, places=2)
        run.action_post()
        for line in run.line_ids:
            posted = self.env["rider.transaction"].search([("payroll_line_id", "=", line.id), ("account", "=", "current")])
            self.assertAlmostEqual(sum(posted.mapped("amount")), line.net, places=2)
        a = run.line_ids.filtered(lambda l: l.external_id == "9000001").rider_id
        self.assertEqual(a.balance_current, 3940)
        types = set(self.env["rider.transaction"].search([("rider_id", "=", a.id)]).mapped("type"))
        self.assertEqual(types, {"earning", "performance_deduction", "other_deduction"})   # no car rent

    def test_payslip_shows_salary_items(self):
        run = self.env["rider.payroll.run"].import_keeta_salary(self.env.company, build_keeta_sheet(), "nov.xlsx", "2026-11")
        run.action_create_missing_riders()
        html, _ = self.env["ir.actions.report"]._render_qweb_html("rider_erp.report_payslip", run.line_ids[:1].ids)
        self.assertIn("Basic salary", html.decode())
        self.assertIn("Orders under target", html.decode())

    def test_manual_adjustment(self):
        run = self.env["rider.payroll.run"].import_keeta_salary(self.env.company, build_keeta_sheet(), "nov.xlsx", "2026-11")
        run.action_create_missing_riders()

        def line_a():
            return run.line_ids.filtered(lambda l: l.external_id == "9000001")

        wiz = self.env["rider.payroll.adjust.wizard"].with_context(default_line_id=line_a().id).create(
            {"amount": 60, "reason": "Manager approved"})
        wiz.action_apply()
        self.assertEqual(line_a().net, 4000)
        self.assertEqual(line_a().manual_adjustment, 60)
        self.assertEqual(line_a().manual_adjustment_reason, "Manager approved")
        self.assertEqual(run.total_adjustments, 60)
        self.assertFalse(run.reconciled)                       # 4000 no longer matches the sheet
        self.assertIn("Manager approved", run.message_ids[0].body)
        run.action_recalculate()
        self.assertEqual(line_a().net, 4000)                   # survives Recalculate
        # The wizard proposes the amount that brings the net back to the sheet.
        defaults = self.env["rider.payroll.adjust.wizard"].with_context(default_line_id=line_a().id).default_get(
            ["line_id", "amount"])
        self.assertEqual(defaults["amount"], -60)
        with self.assertRaises(UserError):
            run.adjustment_ids.write({"amount": 70})
        run.adjustment_ids.action_remove()
        self.assertEqual(line_a().net, 3940)
        self.assertTrue(run.reconciled)

        self.env["rider.payroll.adjustment"].create({"run_id": run.id, "external_id": "9000001",
                                                     "amount": -15.5, "reason": "Late uniform return"})
        run.action_post()
        posted = self.env["rider.transaction"].search([("payroll_line_id", "=", line_a().id)])
        self.assertAlmostEqual(sum(posted.mapped("amount")), 3924.5, places=2)
        adj = posted.filtered(lambda t: t.type == "adjustment")
        self.assertEqual(adj.amount, -15.5)
        self.assertEqual(adj.description, "Late uniform return")
        with self.assertRaises(UserError):
            self.env["rider.payroll.adjustment"].create({"run_id": run.id, "external_id": "9000001",
                                                         "amount": 5, "reason": "Too late"})
        with self.assertRaises(UserError):
            run.adjustment_ids.unlink()
        html, _ = self.env["ir.actions.report"]._render_qweb_html("rider_erp.report_payslip", line_a().ids)
        self.assertIn("Late uniform return", html.decode())

    def test_performance_report_on_payroll(self):
        self.env["rider.pay.rule"].create({
            "name": "Keeta salary", "platform_id": self.env.ref("rider_erp.platform_keeta").id,
            "date_from": "2026-01-01", "pay_model": "salary", **MASHARIQ_RULES})
        run = self.env["rider.payroll.run"].import_keeta_salary(
            self.env.company, build_keeta_sheet(), "nov.xlsx", "2026-11", build_performance_report(), "perf.xlsx")
        run.action_create_missing_riders()
        a = run.line_ids.filtered(lambda l: l.external_id == "9000001")
        self.assertEqual(a.on_time_rate, 90.0)
        self.assertEqual(a.cancellations, 4)
        self.assertEqual(a.on_time_deduction, 300)
        self.assertEqual(a.cancellation_deduction, 100)
        self.assertEqual(a.net, 3540)
        c = run.line_ids.filtered(lambda l: l.external_id == "9000003")
        self.assertIn("Not in the on-time and cancellations report", c.warnings)
        self.assertIn("9000009", run.problems)
        html, _ = self.env["ir.actions.report"]._render_qweb_html("rider_erp.report_payslip", a.ids)
        self.assertIn("90.0%", html.decode())
        run.action_post()
        posted = self.env["rider.transaction"].search([("payroll_line_id", "=", a.id)])
        self.assertAlmostEqual(sum(posted.mapped("amount")), 3540, places=2)
        perf = posted.filtered(lambda t: t.type == "performance_deduction")
        self.assertIn("on-time 90.0%", perf.description)
        self.assertIn("4 cancellations", perf.description)

    def test_attach_performance_later(self):
        run = self.env["rider.payroll.run"].import_keeta_salary(self.env.company, build_keeta_sheet(), "nov.xlsx", "2026-11")
        wiz = self.env["rider.payroll.performance.wizard"].create(
            {"run_id": run.id, "file": base64.b64encode(build_performance_report()).decode(), "file_name": "perf.xlsx"})
        wiz.action_attach()
        self.assertEqual(run.performance_file_name, "perf.xlsx")
        a = run.line_ids.filtered(lambda l: l.external_id == "9000001")
        self.assertEqual(a.cancellations, 4)
        self.assertEqual(a.on_time_deduction, 0)                       # no limits set for this company yet
        with self.assertRaises(UserError):
            run.action_attach_performance(b"not an excel file", "x.xlsx")
