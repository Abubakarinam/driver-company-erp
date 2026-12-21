import re

from odoo import api, fields, models
from odoo.exceptions import ValidationError

from .eos import EXIT_REASONS

RIDER_STATES = [
    ("onboarding", "Onboarding"),
    ("active", "Active"),
    ("on_leave", "On leave"),
    ("suspended", "Suspended"),
    ("abroad", "Abroad"),
    ("exited", "Exited"),
]


class RiderRider(models.Model):
    _name = "rider.rider"
    _description = "Rider"
    _inherit = ["mail.thread", "mail.activity.mixin"]
    _order = "name"
    _rec_names_search = ["name", "name_ar", "iqama_number", "iqama_last4", "employee_code", "phone"]
    _check_company_auto = True

    name = fields.Char("Full name (English)", required=True, tracking=True)
    name_ar = fields.Char("Full name (Arabic)")
    employee_code = fields.Char("Staff number")
    company_id = fields.Many2one("res.company", required=True, default=lambda self: self.env.company, index=True)
    currency_id = fields.Many2one(related="company_id.currency_id")
    active = fields.Boolean(default=True)
    image_128 = fields.Image("Photo", max_width=128, max_height=128)

    iqama_number = fields.Char("Iqama number", tracking=True, help="Full 10-digit iqama number.")
    iqama_last4 = fields.Char("Iqama last 4", compute="_compute_iqama_last4", store=True, readonly=False,
                              help="Kept when only the last four digits are known (for example from folder names).")
    nationality_id = fields.Many2one("res.country", string="Nationality")
    date_of_birth = fields.Date()
    gender = fields.Selection([("male", "Male"), ("female", "Female")])
    phone = fields.Char()
    whatsapp = fields.Char("WhatsApp")
    email = fields.Char()
    city = fields.Char()
    occupation_on_iqama = fields.Char()
    passport_number = fields.Char()
    bank_name = fields.Char()
    iban = fields.Char("IBAN")
    home_address = fields.Text()
    emergency_contact_name = fields.Char()
    emergency_contact_phone = fields.Char()

    state = fields.Selection(RIDER_STATES, default="onboarding", required=True, tracking=True, index=True)
    status_note = fields.Char()
    nafath_status = fields.Selection(
        [("not_started", "Not started"), ("pending", "Pending"), ("done", "Done"), ("cancelled", "Cancelled")],
        default="not_started", required=True, tracking=True,
    )
    supervisor_id = fields.Many2one("res.users", string="Supervisor", tracking=True, index=True,
                                    domain=lambda self: [("all_group_ids", "in", self.env.ref("rider_erp.group_rider_supervisor").id)])
    monthly_wage = fields.Monetary("Monthly wage (basic + housing)", tracking=True,
                                   help="Fixed monthly wage on the contract, used for end of service.")
    join_date = fields.Date(tracking=True)
    exit_date = fields.Date(tracking=True)
    exit_reason = fields.Selection(EXIT_REASONS, tracking=True)
    cash_handin_ids = fields.One2many("rider.cash.handin", "rider_id", string="Cash hand-ins")
    needs_review = fields.Boolean(tracking=True)
    review_reason = fields.Char()
    notes = fields.Html()

    document_ids = fields.One2many("rider.document", "rider_id")
    platform_account_ids = fields.One2many("rider.platform.account", "rider_id", string="App accounts")
    assignment_ids = fields.One2many("rider.vehicle.assignment", "rider_id", string="Car assignments")
    transaction_ids = fields.One2many("rider.transaction", "rider_id", string="Ledger")
    loan_ids = fields.One2many("rider.loan", "rider_id", string="Loans")

    current_vehicle_id = fields.Many2one("fleet.vehicle", compute="_compute_current_vehicle", string="Current car")
    balance_current = fields.Monetary("Pay balance", compute="_compute_balances",
                                      help="More than zero: the company owes the rider. Less than zero: the rider owes the company.")
    balance_loan = fields.Monetary("Loans outstanding", compute="_compute_balances",
                                   help="Loans not yet repaid, as a negative number.")
    balance_net = fields.Monetary("Net position", compute="_compute_balances")
    document_alert = fields.Selection(
        [("ok", "OK"), ("expiring", "Expiring soon"), ("expired", "Expired"), ("missing", "Missing expiry")],
        compute="_compute_document_alert", string="Documents",
    )
    document_count = fields.Integer(compute="_compute_counts")
    transaction_count = fields.Integer(compute="_compute_counts")

    _iqama_unique = models.Constraint(
        "UNIQUE(company_id, iqama_number)", "Another rider in this company already has this iqama number.",
    )

    @api.depends("iqama_number")
    def _compute_iqama_last4(self):
        for rider in self:
            if rider.iqama_number:
                rider.iqama_last4 = rider.iqama_number[-4:]
            elif not rider.iqama_last4:
                rider.iqama_last4 = False

    @api.constrains("iqama_number")
    def _check_iqama(self):
        for rider in self:
            if rider.iqama_number and not re.fullmatch(r"[12]\d{9}", rider.iqama_number):
                raise ValidationError(self.env._("An iqama or national ID number has 10 digits and starts with 1 or 2."))

    @api.constrains("iban")
    def _check_iban(self):
        for rider in self:
            if rider.iban and not re.fullmatch(r"SA\d{22}", rider.iban.replace(" ", "").upper()):
                raise ValidationError(self.env._("A Saudi IBAN starts with SA followed by 22 digits."))

    def _compute_balances(self):
        data = self.env["rider.transaction"]._read_group(
            [("rider_id", "in", self.ids)], ["rider_id", "account"], ["amount:sum"],
        )
        sums = {(r.id, acc): amount for r, acc, amount in data}
        for rider in self:
            rider.balance_current = sums.get((rider.id, "current"), 0.0)
            rider.balance_loan = sums.get((rider.id, "loan"), 0.0)
            rider.balance_net = rider.balance_current + rider.balance_loan

    def _compute_current_vehicle(self):
        today = fields.Date.context_today(self)
        for rider in self:
            a = rider.assignment_ids.filtered(
                lambda x: x.start_date <= today and (not x.end_date or x.end_date >= today))
            rider.current_vehicle_id = a[:1].vehicle_id

    @api.depends("document_ids.expiry_state")
    def _compute_document_alert(self):
        for rider in self:
            states = set(rider.document_ids.mapped("expiry_state"))
            for s in ("expired", "expiring", "missing"):
                if s in states:
                    rider.document_alert = s
                    break
            else:
                rider.document_alert = "ok"

    def _compute_counts(self):
        for rider in self:
            rider.document_count = len(rider.document_ids)
            rider.transaction_count = len(rider.transaction_ids)

    def write(self, vals):
        if vals.get("state") == "exited" and "exit_date" not in vals:
            vals = {**vals, "exit_date": fields.Date.context_today(self)}
        return super().write(vals)

    def action_open_ledger(self):
        self.ensure_one()
        return {
            "type": "ir.actions.act_window",
            "name": self.env._("Ledger of %s", self.name),
            "res_model": "rider.transaction",
            "view_mode": "list,form",
            "domain": [("rider_id", "=", self.id)],
            "context": {"default_rider_id": self.id, "search_default_group_account": 1},
        }

    def action_open_documents(self):
        self.ensure_one()
        return {
            "type": "ir.actions.act_window",
            "name": self.env._("Documents of %s", self.name),
            "res_model": "rider.document",
            "view_mode": "list,form",
            "domain": [("rider_id", "=", self.id)],
            "context": {"default_rider_id": self.id},
        }

    def _open_entry_wizard(self, kind):
        self.ensure_one()
        return {
            "type": "ir.actions.act_window",
            "name": self.env._("Record salary payment") if kind == "payment" else self.env._("Add charge or bonus"),
            "res_model": "rider.ledger.entry.wizard",
            "view_mode": "form",
            "target": "new",
            "context": {"default_rider_id": self.id, "default_kind": kind},
        }

    def action_add_charge(self):
        return self._open_entry_wizard("charge")

    def action_pay_salary(self):
        return self._open_entry_wizard("payment")

    def action_end_of_service(self):
        self.ensure_one()
        return {
            "type": "ir.actions.act_window",
            "name": self.env._("End of service"),
            "res_model": "rider.eos.wizard",
            "view_mode": "form",
            "target": "new",
            "context": {"default_rider_id": self.id},
        }

    def action_print_statement(self):
        self.ensure_one()
        return {
            "type": "ir.actions.act_window",
            "name": self.env._("Rider statement"),
            "res_model": "rider.statement.wizard",
            "view_mode": "form",
            "target": "new",
            "context": {"default_rider_id": self.id},
        }

    def action_give_loan(self):
        self.ensure_one()
        return {
            "type": "ir.actions.act_window",
            "name": self.env._("Give advance or loan"),
            "res_model": "rider.loan",
            "view_mode": "form",
            "target": "new",
            "context": {"default_rider_id": self.id},
        }
