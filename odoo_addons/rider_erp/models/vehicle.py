from odoo import api, fields, models
from odoo.exceptions import UserError, ValidationError


class FleetVehicle(models.Model):
    _inherit = "fleet.vehicle"

    rider_daily_rent = fields.Monetary("Daily rent charged to rider",
                                       help="Default car rent per day taken from the rider's pay.")
    registration_expiry = fields.Date("Registration (istimara) expiry")
    insurance_company = fields.Char()
    insurance_expiry = fields.Date()
    rider_assignment_ids = fields.One2many("rider.vehicle.assignment", "vehicle_id", string="Rider assignments")
    rider_expense_ids = fields.One2many("rider.vehicle.expense", "vehicle_id", string="Car expenses")
    current_rider_id = fields.Many2one("rider.rider", compute="_compute_current_rider", string="Current rider")

    def _compute_current_rider(self):
        today = fields.Date.context_today(self)
        for vehicle in self:
            a = vehicle.rider_assignment_ids.filtered(
                lambda x: x.start_date <= today and (not x.end_date or x.end_date >= today))
            vehicle.current_rider_id = a[:1].rider_id


class RiderVehicleAssignment(models.Model):
    _name = "rider.vehicle.assignment"
    _description = "Car given to a rider"
    _order = "start_date desc, id desc"
    _check_company_auto = True

    vehicle_id = fields.Many2one("fleet.vehicle", string="Car", required=True, ondelete="restrict", index=True)
    rider_id = fields.Many2one("rider.rider", required=True, ondelete="restrict", index=True, check_company=True)
    company_id = fields.Many2one(related="rider_id.company_id", store=True)
    currency_id = fields.Many2one(related="company_id.currency_id")
    start_date = fields.Date(required=True, default=fields.Date.context_today)
    end_date = fields.Date()
    daily_rent = fields.Monetary(help="Leave empty to use the car's daily rent.")
    notes = fields.Char()

    @api.constrains("start_date", "end_date", "vehicle_id")
    def _check_dates(self):
        for a in self:
            if a.end_date and a.end_date < a.start_date:
                raise ValidationError(self.env._("The end date is before the start date."))
            overlap = self.search_count([
                ("id", "!=", a.id), ("vehicle_id", "=", a.vehicle_id.id),
                ("start_date", "<=", a.end_date or "9999-12-31"),
                "|", ("end_date", "=", False), ("end_date", ">=", a.start_date),
            ], limit=1)
            if overlap:
                raise ValidationError(self.env._("%s is already given to another rider in these dates.",
                                                 a.vehicle_id.display_name))

    @api.model
    def rent_for_period(self, rider, date_from, date_to):
        """(days, amount) of car rent from assignments overlapping the period, or None."""
        assignments = self.search([
            ("rider_id", "=", rider.id), ("start_date", "<=", date_to),
            "|", ("end_date", "=", False), ("end_date", ">=", date_from),
        ])
        days, amount = 0, 0.0
        for a in assignments:
            rate = a.daily_rent or a.vehicle_id.rider_daily_rent
            if not rate:
                continue
            start = max(a.start_date, date_from)
            end = min(a.end_date or date_to, date_to)
            d = (end - start).days + 1
            if d > 0:
                days += d
                amount += rate * d
        return (days, round(amount, 2)) if days else None


EXPENSE_CATEGORIES = [
    ("maintenance", "Maintenance"),
    ("accident", "Accident"),
    ("breakdown", "Breakdown"),
    ("fuel", "Fuel"),
    ("tyres", "Tyres"),
    ("insurance", "Insurance"),
    ("registration", "Registration"),
    ("traffic_fine", "Traffic fine"),
    ("cleaning", "Cleaning"),
    ("other", "Other"),
]


class RiderVehicleExpense(models.Model):
    _name = "rider.vehicle.expense"
    _description = "Car expense"
    _inherit = ["mail.thread"]
    _order = "date desc, id desc"
    _check_company_auto = True

    company_id = fields.Many2one("res.company", required=True, default=lambda self: self.env.company)
    currency_id = fields.Many2one(related="company_id.currency_id")
    vehicle_id = fields.Many2one("fleet.vehicle", string="Car", required=True, ondelete="restrict", index=True)
    rider_id = fields.Many2one("rider.rider", check_company=True)
    date = fields.Date(required=True, default=fields.Date.context_today)
    category = fields.Selection(EXPENSE_CATEGORIES, required=True, default="maintenance")
    amount = fields.Monetary("Amount excl. VAT", required=True)
    vat_amount = fields.Monetary("VAT")
    vendor = fields.Char()
    description = fields.Char()
    charge_to_rider = fields.Monetary(help="Part of this expense recovered from the rider's pay.")
    file = fields.Binary("Receipt", attachment=True)
    file_name = fields.Char()
    transaction_id = fields.Many2one("rider.transaction", readonly=True, copy=False, string="Ledger entry")

    @api.onchange("vehicle_id", "date")
    def _onchange_vehicle(self):
        if self.vehicle_id and not self.rider_id:
            a = self.env["rider.vehicle.assignment"].search([
                ("vehicle_id", "=", self.vehicle_id.id), ("start_date", "<=", self.date),
                "|", ("end_date", "=", False), ("end_date", ">=", self.date),
            ], limit=1)
            self.rider_id = a.rider_id

    def action_charge_rider(self):
        for exp in self:
            if exp.transaction_id:
                raise UserError(self.env._("This expense was already charged to the rider."))
            if not exp.rider_id or exp.charge_to_rider <= 0:
                raise UserError(self.env._("Choose the rider and the amount to charge first."))
            tx_type = "traffic_fine" if exp.category == "traffic_fine" else "vehicle_damage"
            exp.transaction_id = self.env["rider.transaction"].create({
                "rider_id": exp.rider_id.id,
                "date": exp.date,
                "type": tx_type,
                "amount": -abs(exp.charge_to_rider),
                "description": f"{exp.vehicle_id.license_plate or exp.vehicle_id.name}: {exp.description or exp.category}",
            })
