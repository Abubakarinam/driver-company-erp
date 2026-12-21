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
    # Short of target: 5300 − 820 − 500 − 1400 − 16.52 − 24.20 = 2539.28 → 2540
    ws.append([1, 9000001, "Test Rider A", "Test Rider A", "Valid", 26, 368, 900, 1500, -16.52, None,
               "SAR 3,000.00", 5300, 450, -82, 0, -820, -500, 0, None, -1400, None, -24.2, None, None, None, 2540, 300, ""])
    # Over target, 25 days: base 5096.15, target ROUND(432.69)=433, +17 × 7 = 119,
    # experience |1923.08 − 1923.08| → 0; rent 1400; bonus 100 → 3915.15 → 3916
    ws.append([2, 9000002, "Test Rider B", "Someone Else", "Valid", 25, 450, 0, 2000 / 26 * 25, None, None,
               None, 5096.15, 433, 17, 119, 0, 0, 0, None, -1400, None, None, 100, None, None, 3916, None, ""])
    # Invalid: 40 orders × 6 = 240, rent 1400 → −1160
    ws.append([3, 9000003, "Test Rider C", None, "Invalid", 4, 40, 0, 0, None, None,
               None, 0, 0, 0, 0, 0, 0, 240, None, -1400, None, None, None, None, None, -1160, None, ""])
    ws.append([None] * len(HEADERS))
    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()


@tagged("post_install", "-at_install")
class TestKeetaSalary(BaseCase):

    def test_parse(self):
        sheet = keeta.parse_sheet(build_keeta_sheet())
        self.assertEqual(len(sheet.riders), 3)
        a, b, c = sheet.riders
        self.assertEqual(a.external_id, "9000001")
        self.assertEqual(a.sheet_items, {"deduction": -16.52, "vehicle rent": -1400, "traffic fine": -24.2})
        self.assertNotIn("old adjustments", a.sheet_items)   # the second "Old adjustments" column is not part of net
        self.assertTrue(b.shared_account)
        self.assertFalse(c.is_valid)

    def test_matches_sheet_formulas(self):
        sheet = keeta.parse_sheet(build_keeta_sheet())
        results = {r.external_id: keeta.calculate_salary(r) for r in sheet.riders}
        a = results["9000001"]
        self.assertEqual(a["missing_order_deduction"], 820)
        self.assertEqual(a["experience_deduction"], 500)
        self.assertEqual(a["net"], 2540)
        self.assertAlmostEqual(a["gross"] - a["total_deductions"], 2540, places=2)
        b = results["9000002"]
        self.assertEqual(b["order_target"], 433)
        self.assertEqual(b["extra_order_pay"], 119)
        self.assertEqual(b["net"], 3916)
        self.assertTrue(any("someone else" in w for w in b["warnings"]))
        self.assertEqual(results["9000003"]["net"], -1160)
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

    def test_manual_adjustment_after_rounding(self):
        a = keeta.parse_sheet(build_keeta_sheet()).riders[0]
        res = keeta.calculate_salary(a, adjustment=-40)
        self.assertEqual(res["net"], 2500)
        self.assertEqual(res["manual_adjustment"], -40)
        self.assertAlmostEqual(res["gross"] - res["total_deductions"], 2540, places=2)   # parts stay as calculated
        self.assertTrue(any("differs from the sheet" in w for w in res["warnings"]))
        # A manager kept a hand-typed value in the sheet: the adjustment makes ours match it.
        res = keeta.calculate_salary(dataclasses.replace(a, sheet_net=2600), adjustment=60)
        self.assertEqual(res["net"], 2600)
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
        self.assertAlmostEqual(run.total_net, 2540 + 3916 - 1160, places=2)
        run.action_post()
        for line in run.line_ids:
            posted = self.env["rider.transaction"].search([("payroll_line_id", "=", line.id), ("account", "=", "current")])
            self.assertAlmostEqual(sum(posted.mapped("amount")), line.net, places=2)
        a = run.line_ids.filtered(lambda l: l.external_id == "9000001").rider_id
        self.assertEqual(a.balance_current, 2540)
        types = set(self.env["rider.transaction"].search([("rider_id", "=", a.id)]).mapped("type"))
        self.assertEqual(types, {"earning", "performance_deduction", "car_rent", "other_deduction"})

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
        self.assertEqual(line_a().net, 2600)
        self.assertEqual(line_a().manual_adjustment, 60)
        self.assertEqual(line_a().manual_adjustment_reason, "Manager approved")
        self.assertEqual(run.total_adjustments, 60)
        self.assertFalse(run.reconciled)                       # 2600 is no longer the sheet's 2540
        self.assertIn("Manager approved", run.message_ids[0].body)
        run.action_recalculate()
        self.assertEqual(line_a().net, 2600)                   # survives Recalculate
        # The wizard proposes the amount that brings the net back to the sheet.
        defaults = self.env["rider.payroll.adjust.wizard"].with_context(default_line_id=line_a().id).default_get(
            ["line_id", "amount"])
        self.assertEqual(defaults["amount"], -60)
        with self.assertRaises(UserError):
            run.adjustment_ids.write({"amount": 70})
        run.adjustment_ids.action_remove()
        self.assertEqual(line_a().net, 2540)
        self.assertTrue(run.reconciled)

        self.env["rider.payroll.adjustment"].create({"run_id": run.id, "external_id": "9000001",
                                                     "amount": -15.5, "reason": "Late uniform return"})
        run.action_post()
        posted = self.env["rider.transaction"].search([("payroll_line_id", "=", line_a().id)])
        self.assertAlmostEqual(sum(posted.mapped("amount")), 2524.5, places=2)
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
