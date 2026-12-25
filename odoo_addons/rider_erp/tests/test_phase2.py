from datetime import date

from odoo.exceptions import AccessError, UserError
from odoo.tests import TransactionCase, new_test_user, tagged

from ..models.eos import end_of_service
from .common import build_hs_workbook


@tagged("post_install", "-at_install")
class TestPhase2(TransactionCase):

    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        cls.sup = new_test_user(cls.env, "sup1", groups="rider_erp.group_rider_supervisor")
        cls.acc = new_test_user(cls.env, "acc1", groups="rider_erp.group_rider_accountant")
        R = cls.env["rider.rider"]
        cls.mine = R.create({"name": "Supervised Rider", "supervisor_id": cls.sup.id, "state": "active"})
        cls.other = R.create({"name": "Other Rider", "state": "active"})

    def test_eos_rules(self):
        # 3 years, contract end: 3 × half month
        r = end_of_service(4000, date(2023, 1, 1), date(2025, 12, 31), "contract_end")
        self.assertAlmostEqual(r["amount"], 6000, delta=20)
        # 7 years: 5 × 0.5 + 2 × 1 = 4.5 months
        r = end_of_service(4000, date(2018, 1, 1), date(2024, 12, 31), "contract_end")
        self.assertAlmostEqual(r["full_award"], 18000, delta=40)
        # resignation after 7 years: two thirds
        r = end_of_service(4000, date(2018, 1, 1), date(2024, 12, 31), "resignation")
        self.assertAlmostEqual(r["amount"], 12000, delta=30)
        # resignation under 2 years: nothing
        self.assertEqual(end_of_service(4000, date(2024, 1, 1), date(2025, 6, 30), "resignation")["amount"], 0)
        self.assertEqual(end_of_service(4000, date(2015, 1, 1), date(2025, 1, 1), "dismissed_art80")["amount"], 0)

    def test_eos_wizard_posts_once(self):
        self.mine.write({"monthly_wage": 3000, "join_date": date(2022, 1, 1)})
        w = self.env["rider.eos.wizard"].with_context(default_rider_id=self.mine.id).create(
            {"exit_date": date(2025, 12, 31), "exit_reason": "contract_end"})
        self.assertAlmostEqual(w.amount, 6000, delta=20)
        w.action_post()
        self.assertEqual(self.mine.state, "exited")
        self.assertAlmostEqual(self.mine.balance_current, w.amount, places=2)
        w2 = self.env["rider.eos.wizard"].with_context(default_rider_id=self.mine.id).create({})
        with self.assertRaises(UserError):
            w2.action_post()

    def test_supervisor_sees_only_own_riders(self):
        Riders = self.env["rider.rider"].with_user(self.sup)
        self.assertEqual(Riders.search([]), self.mine)
        with self.assertRaises(AccessError):
            self.other.with_user(self.sup).read(["name"])
        with self.assertRaises(AccessError):
            self.env["rider.payroll.run"].with_user(self.sup).search([])

    def test_cash_handin_flow(self):
        h = self.env["rider.cash.handin"].with_user(self.sup).create({"rider_id": self.mine.id, "amount": 250})
        h.action_confirm()
        self.assertEqual(h.state, "confirmed")
        self.assertEqual(self.mine.balance_current, 250)
        with self.assertRaises(UserError):
            h.with_user(self.sup).action_mark_deposited()
        with self.assertRaises(UserError):
            h.with_user(self.sup).action_cancel()
        h.with_user(self.acc).action_mark_deposited()
        self.assertEqual(h.state, "deposited")
        h2 = self.env["rider.cash.handin"].with_user(self.sup).create({"rider_id": self.mine.id, "amount": 100})
        h2.action_confirm()
        h2.with_user(self.acc).action_cancel()
        self.mine.invalidate_recordset()
        self.assertEqual(self.mine.balance_current, 250)

    def test_reports_render(self):
        hs = self.env.ref("rider_erp.platform_hungerstation")
        self.env["rider.platform.account"].create({"rider_id": self.mine.id, "platform_id": hs.id, "external_id": "1000001"})
        run = self.env["rider.payroll.run"].import_hungerstation(self.env.company, build_hs_workbook(), "oct.xlsx")
        Report = self.env["ir.actions.report"]
        html, _ = Report._render_qweb_html("rider_erp.report_payslip", run.line_ids[:1].ids)
        self.assertIn("Net pay", html.decode())
        html, _ = Report._render_qweb_html("rider_erp.report_payslip_run", run.ids)
        self.assertIn("Supervised Rider", html.decode())
        run.line_ids.filtered(lambda l: not l.rider_id).write({"rider_id": self.other.id})
        run.action_recalculate()
        run.action_post()
        st = self.env["rider.statement.wizard"].create({"rider_id": self.mine.id, "date_from": date(2026, 1, 1),
                                                        "date_to": date(2026, 12, 31)})
        html, _ = Report._render_qweb_html("rider_erp.report_rider_statement", st.ids)
        self.assertIn("Closing balance", html.decode())
        self.assertIn("HungerStation earnings", html.decode())
