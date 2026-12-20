from datetime import date

from odoo.exceptions import UserError, ValidationError
from odoo.tests import TransactionCase, tagged

from .common import build_hs_workbook


@tagged("post_install", "-at_install")
class TestLedgerAndPayroll(TransactionCase):

    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        cls.company = cls.env.company
        Rider = cls.env["rider.rider"]
        cls.r1 = Rider.create({"name": "Test Rider One", "iqama_number": "2000000001", "state": "active"})
        cls.r2 = Rider.create({"name": "Test Rider Two", "iqama_number": "2000000002", "state": "active"})
        cls.r3 = Rider.create({"name": "Test Rider Three", "iqama_last4": "0003", "state": "active"})
        cls.hs = cls.env.ref("rider_erp.platform_hungerstation")
        Acc = cls.env["rider.platform.account"]
        for rider, ext in ((cls.r1, "1000001"), (cls.r2, "1000002")):
            Acc.create({"rider_id": rider.id, "platform_id": cls.hs.id, "external_id": ext})
        model = cls.env["fleet.vehicle.model"].create({
            "name": "Alsvin", "brand_id": cls.env["fleet.vehicle.model.brand"].create({"name": "TestBrand"}).id,
        })
        cls.car = cls.env["fleet.vehicle"].create({"model_id": model.id, "license_plate": "9999 TST",
                                                   "rider_daily_rent": 30.0})

    def test_ledger_is_append_only(self):
        t = self.env["rider.transaction"].create({
            "rider_id": self.r1.id, "type": "company_fine", "amount": -100, "date": date(2026, 10, 5)})
        with self.assertRaises(UserError):
            t.amount = -50
        with self.assertRaises(UserError):
            t.unlink()
        rev = t.action_reverse("typo")
        self.assertEqual(rev.amount, 100)
        self.assertTrue(t.is_reversed)
        self.assertEqual(self.r1.balance_current, 0)
        with self.assertRaises(UserError):
            t.action_reverse("again")
        with self.assertRaises(UserError):
            rev.action_reverse("reverse a reversal")

    def test_iqama_validation(self):
        with self.assertRaises(ValidationError):
            self.env["rider.rider"].create({"name": "Bad", "iqama_number": "12345"})

    def test_one_rider_per_app_account(self):
        with self.assertRaises(Exception):
            with self.env.cr.savepoint():
                self.env["rider.platform.account"].create(
                    {"rider_id": self.r3.id, "platform_id": self.hs.id, "external_id": "1000001"})

    def test_loan_and_advance(self):
        adv = self.env["rider.loan"].create({"rider_id": self.r1.id, "type": "advance", "principal": 300})
        adv.action_confirm()
        self.assertEqual(adv.state, "settled")
        self.assertEqual(self.r1.balance_current, -300)
        loan = self.env["rider.loan"].create({
            "rider_id": self.r1.id, "type": "loan", "principal": 1000, "monthly_instalment": 400,
            "first_deduction_period": "2026-10"})
        loan.action_confirm()
        self.r1.invalidate_recordset()
        self.assertEqual(self.r1.balance_loan, -1000)
        due = self.env["rider.loan"].due_instalments(self.r1, "2026-10")
        self.assertEqual([(l.id, a) for l, a in due], [(loan.id, 400)])
        self.assertFalse(self.env["rider.loan"].due_instalments(self.r1, "2026-09"))

    def test_hungerstation_payroll_flow(self):
        # Car assignment for rider 2 for the whole of October: rent comes from the system, not the report.
        self.env["rider.vehicle.assignment"].create({
            "vehicle_id": self.car.id, "rider_id": self.r2.id, "start_date": date(2026, 10, 1)})
        loan = self.env["rider.loan"].create({
            "rider_id": self.r1.id, "type": "loan", "principal": 1000, "monthly_instalment": 400})
        loan.action_confirm()

        Run = self.env["rider.payroll.run"]
        run = Run.import_hungerstation(self.company, build_hs_workbook(), "oct.xlsx")
        self.assertEqual(run.period, "2026-10")
        self.assertTrue(run.reconciled)
        self.assertEqual(run.line_count, 3)
        self.assertEqual(run.unlinked_count, 1)
        with self.assertRaises(UserError):
            Run.import_hungerstation(self.company, build_hs_workbook(), "again.xlsx")
        with self.assertRaises(UserError):
            run.action_post()

        # Link the unknown app ID from the payroll line, then recalculate.
        line3 = run.line_ids.filtered(lambda l: l.external_id == "1000003")
        line3.rider_id = self.r3
        self.assertEqual(self.r3.platform_account_ids.external_id, "1000003")
        run.action_recalculate()
        self.assertEqual(run.unlinked_count, 0)

        line2 = run.line_ids.filtered(lambda l: l.external_id == "1000002")
        self.assertEqual(line2.car_rent_source, "vehicle_assignment")
        self.assertEqual(line2.car_rent, 31 * 30.0)
        line1 = run.line_ids.filtered(lambda l: l.external_id == "1000001")
        self.assertEqual(line1.loan_deduction, 400)

        run.action_post()
        self.assertEqual(run.state, "posted")
        for line in run.line_ids:
            posted = self.env["rider.transaction"].search(
                [("payroll_line_id", "=", line.id), ("account", "=", "current")])
            self.assertAlmostEqual(sum(posted.mapped("amount")), line.net, places=2,
                                   msg=f"posted entries must equal net for {line.external_id}")
        self.r1.invalidate_recordset()
        self.assertEqual(self.r1.balance_loan, -600)

        # Cancelling a posted run reverses everything.
        run.action_cancel()
        self.assertEqual(run.state, "cancelled")
        for rider in (self.r1, self.r2, self.r3):
            rider.invalidate_recordset()
        self.assertEqual(self.r2.balance_current, 0)
        self.assertEqual(self.r3.balance_current, 0)
        self.assertEqual(self.r1.balance_loan, -1000)
        self.assertEqual(self.r1.balance_current, 0)
        self.assertEqual(loan.state, "active")

        # After cancelling, the month can be imported again.
        run2 = Run.import_hungerstation(self.company, build_hs_workbook(), "oct-v2.xlsx")
        self.assertEqual(run2.unlinked_count, 0)

    def test_document_expiry_state(self):
        from datetime import timedelta
        today = date.today()
        Doc = self.env["rider.document"]
        d1 = Doc.create({"rider_id": self.r1.id, "type": "iqama", "expiry_date": today - timedelta(days=1)})
        d2 = Doc.create({"rider_id": self.r1.id, "type": "tga_driver_card", "expiry_date": today + timedelta(days=10)})
        d3 = Doc.create({"rider_id": self.r1.id, "type": "passport"})
        d4 = Doc.create({"rider_id": self.r1.id, "type": "photo"})
        self.assertEqual([d1.expiry_state, d2.expiry_state, d3.expiry_state, d4.expiry_state],
                         ["expired", "expiring", "missing", "na"])
        self.assertEqual(self.r1.document_alert, "expired")
        Doc._cron_expiry_reminders()
        self.assertEqual(len(self.r1.activity_ids), 2)
        Doc._cron_expiry_reminders()
        self.assertEqual(len(self.r1.activity_ids), 2)
