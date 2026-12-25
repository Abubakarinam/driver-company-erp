import dataclasses

from odoo.tests import BaseCase, tagged

from ..models import hungerstation as hs
from .common import build_hs_workbook


@tagged("post_install", "-at_install")
class TestHungerStation(BaseCase):

    def test_parse_ignores_actual_user(self):
        r = hs.parse_report(build_hs_workbook())
        self.assertEqual(r.period, "2026-10")
        self.assertEqual(len(r.riders), 3)
        self.assertEqual(r.riders[0].external_id, "1000001")
        self.assertEqual(r.riders[1].penalties["declined_penalties_day_logic"], -100)
        self.assertEqual(r.riders[1].supervisor_deduction, -50)
        self.assertEqual(r.roster[0]["iqama_number"], "2000000001")
        self.assertEqual(r.roster[0]["nafath_status"], "Done")
        self.assertNotIn("SOMEONE ELSE", repr(r))
        self.assertEqual(r.bonuses["1000003"], 90)
        self.assertEqual(r.company["other_earnings"], {"driver card support oct 2026": 500})

    def test_reconcile(self):
        ok, _checks = hs.reconcile(hs.parse_report(build_hs_workbook()))
        self.assertTrue(ok)
        ok, checks = hs.reconcile(hs.parse_report(build_hs_workbook(break_company_total=True)))
        self.assertFalse(ok)
        self.assertFalse(next(c for c in checks if c["name"] == "Amount excluding VAT")["ok"])

    def test_calculate(self):
        r = hs.parse_report(build_hs_workbook())
        two = hs.calculate_line(r.riders[1], r.breakdown["1000002"])
        # earnings 120 + 45 + 35 = 200; penalties -110; cash 250; supervisor -50.
        # The report's "Rent days" column is ignored: no car rent is cut.
        self.assertEqual(two["gross"], 200)
        self.assertNotIn("car_rent", two)
        self.assertEqual(two["net"], -210)
        self.assertTrue(any("negative" in w for w in two["warnings"]))

        three = hs.calculate_line(r.riders[2], r.breakdown["1000003"], 90, [("L1", 200)])
        self.assertEqual(three["gross"], 1530)
        self.assertEqual(three["net"], 1530 - 8 - 200)

    def test_rate_warning(self):
        r = hs.parse_report(build_hs_workbook())
        b = dataclasses.replace(r.breakdown["1000001"], basic_rate=6)
        rider = dataclasses.replace(r.riders[0], basic_payment=2400)
        line = hs.calculate_line(rider, b)
        self.assertTrue(any("configured rate for active riders is 8" in w for w in line["warnings"]))
