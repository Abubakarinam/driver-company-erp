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
        # earnings 120 + 45 + 35 = 200; penalties -110; cash 250; rent 30 × 26.67 = 800.10; supervisor -50
        self.assertEqual(two["gross"], 200)
        self.assertEqual(two["car_rent"], 800.1)
        self.assertEqual(two["net"], -1010.1)
        self.assertTrue(any("negative" in w for w in two["warnings"]))
        self.assertTrue(any("30 days but the rider worked 4" in w for w in two["warnings"]))

        three = hs.calculate_line(r.riders[2], r.breakdown["1000003"], 90, (10, 300), [("L1", 200)])
        self.assertEqual(three["gross"], 1530)
        self.assertEqual(three["car_rent_source"], "vehicle_assignment")
        self.assertEqual(three["net"], 1530 - 8 - 300 - 200)
        # Car rent switched off: neither the car assignment nor the report's rent days are cut.
        off = {"deduct_car_rent": False}
        self.assertEqual(hs.calculate_line(r.riders[1], r.breakdown["1000002"], config=off)["car_rent"], 0)
        no_rent = hs.calculate_line(r.riders[2], r.breakdown["1000003"], 90, (10, 300), [("L1", 200)], off)
        self.assertEqual(no_rent["net"], 1530 - 8 - 200)

    def test_rate_warning(self):
        r = hs.parse_report(build_hs_workbook())
        b = dataclasses.replace(r.breakdown["1000001"], basic_rate=6)
        rider = dataclasses.replace(r.riders[0], basic_payment=2400)
        line = hs.calculate_line(rider, b)
        self.assertTrue(any("configured rate for active riders is 8" in w for w in line["warnings"]))
