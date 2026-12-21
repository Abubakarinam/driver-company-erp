"""Rider ledger. Every riyal between the company and a rider is a rider.transaction.

Two accounts per rider:
  current: pay account. > 0 means the company owes the rider; < 0 means the rider owes the company.
  loan:    loans outstanding. A loan given is negative; instalments bring it back towards zero.

Net position = current + loan. Entries are never edited or deleted; mistakes are reversed.
"""
from odoo import api, fields, models
from odoo.exceptions import UserError, ValidationError

TRANSACTION_TYPES = [
    ("earning", "Earning"),
    ("salary_payment", "Salary payment"),
    ("advance", "Advance"),
    ("loan_disbursement", "Loan given"),
    ("loan_repayment", "Loan repayment"),
    ("car_rent", "Car rent"),
    ("platform_penalty", "App penalty"),
    ("performance_deduction", "Target and performance deduction"),
    ("other_deduction", "Other deduction"),
    ("company_fine", "Company fine"),
    ("traffic_fine", "Traffic fine"),
    ("cash_collected", "Cash held by rider"),
    ("cash_handed_in", "Cash handed in"),
    ("license_fee", "Licence fee"),
    ("vehicle_damage", "Car damage"),
    ("bonus", "Bonus"),
    ("end_of_service", "End-of-service award"),
    ("opening_balance", "Opening balance"),
    ("adjustment", "Adjustment"),
    ("reversal", "Reversal"),
]

# Types that always increase what the company owes the rider.
CREDIT_TYPES = {"earning", "bonus", "cash_handed_in", "end_of_service"}
# Types that always reduce it (money paid out or charged to the rider).
DEBIT_TYPES = {"salary_payment", "advance", "car_rent", "platform_penalty", "performance_deduction",
               "other_deduction", "company_fine", "traffic_fine",
               "cash_collected", "license_fee", "vehicle_damage"}
# Types where the user chooses the sign.
SIGNED_TYPES = {"adjustment", "opening_balance"}
# Types a user may add by hand from the "Add charge" wizard.
CHARGE_TYPES = ["car_rent", "company_fine", "traffic_fine", "vehicle_damage", "license_fee", "cash_collected",
                "cash_handed_in", "bonus", "adjustment", "opening_balance"]

PAYMENT_METHODS = [
    ("bank_transfer", "Bank transfer"),
    ("cash", "Cash"),
    ("wps", "WPS"),
    ("deduction", "Deducted from pay"),
    ("staff_paid", "Paid by a staff member"),
    ("platform", "Through the app"),
]


def signed_amount(tx_type, amount, direction=None):
    a = abs(amount)
    if tx_type in CREDIT_TYPES:
        return a
    if tx_type in DEBIT_TYPES:
        return -a
    if tx_type in SIGNED_TYPES:
        if direction not in ("credit", "debit"):
            raise UserError("Choose whether this adds to or takes from the rider's balance.")
        return a if direction == "credit" else -a
    raise UserError("This type is posted by its own workflow, not as a plain charge.")


class RiderTransaction(models.Model):
    _name = "rider.transaction"
    _description = "Rider ledger entry"
    _order = "date desc, id desc"
    _check_company_auto = True

    rider_id = fields.Many2one("rider.rider", required=True, ondelete="restrict", index=True, check_company=True)
    company_id = fields.Many2one("res.company", required=True, index=True,
                                 compute="_compute_company", store=True, precompute=True)
    currency_id = fields.Many2one(related="company_id.currency_id")
    date = fields.Date(required=True, default=fields.Date.context_today, index=True)
    type = fields.Selection(TRANSACTION_TYPES, required=True, index=True)
    account = fields.Selection([("current", "Pay"), ("loan", "Loan")], required=True, default="current")
    amount = fields.Monetary(required=True, help="More than zero: the company owes the rider more.")
    method = fields.Selection(PAYMENT_METHODS)
    paid_by_staff = fields.Char()
    period = fields.Char(help="Month the entry relates to, YYYY-MM.")
    description = fields.Char()
    reference = fields.Char()
    loan_id = fields.Many2one("rider.loan", ondelete="restrict", index=True)
    payroll_line_id = fields.Many2one("rider.payroll.line", ondelete="restrict", index=True)
    reverses_id = fields.Many2one("rider.transaction", string="Reverses", ondelete="restrict", index=True)
    reversed_by_ids = fields.One2many("rider.transaction", "reverses_id")
    is_reversed = fields.Boolean(compute="_compute_is_reversed")

    _reverse_once = models.Constraint("UNIQUE(reverses_id)", "This entry was already reversed.")

    @api.depends("rider_id")
    def _compute_company(self):
        for t in self:
            t.company_id = t.rider_id.company_id

    @api.depends("reversed_by_ids")
    def _compute_is_reversed(self):
        for t in self:
            t.is_reversed = bool(t.reversed_by_ids)

    @api.depends("type", "amount", "date")
    def _compute_display_name(self):
        labels = dict(TRANSACTION_TYPES)
        for t in self:
            t.display_name = f"{t.date} {labels.get(t.type, '')} {t.amount:.2f}"

    @api.constrains("period")
    def _check_period(self):
        import re
        for t in self:
            if t.period and not re.fullmatch(r"\d{4}-(0[1-9]|1[0-2])", t.period):
                raise ValidationError(self.env._("The month must look like 2026-10."))

    def write(self, vals):
        raise UserError(self.env._("Ledger entries cannot be changed. Reverse the entry and add a new one."))

    @api.ondelete(at_uninstall=True)
    def _unlink_never(self):
        raise UserError(self.env._("Ledger entries cannot be deleted. Reverse the entry instead."))

    def action_reverse(self, reason=None):
        reversals = self.browse()
        for t in self:
            if t.type == "reversal":
                raise UserError(self.env._("A reversal cannot be reversed."))
            if t.reversed_by_ids:
                raise UserError(self.env._("This entry was already reversed."))
            if t.payroll_line_id and not self.env.context.get("rider_payroll_cancel"):
                raise UserError(self.env._("Payroll entries are reversed by cancelling the payroll run."))
            reversals |= self.create({
                "rider_id": t.rider_id.id,
                "date": fields.Date.context_today(self),
                "type": "reversal",
                "account": t.account,
                "amount": -t.amount,
                "description": self.env._("Reversal: %s", reason or t.description or t.type),
                "reverses_id": t.id,
                "loan_id": t.loan_id.id,
                "payroll_line_id": t.payroll_line_id.id,
                "period": t.period,
            })
            if t.type == "loan_disbursement" and t.loan_id:
                t.loan_id.state = "written_off"
            elif t.loan_id and t.loan_id.state == "settled":
                t.loan_id.state = "active"
        return reversals


LOAN_TYPES = [
    ("advance", "Advance (taken from next pay)"),
    ("loan", "Loan"),
    ("license_fee", "Licence fee"),
    ("visa_fee", "Visa fee"),
    ("other", "Other"),
]


class RiderLoan(models.Model):
    """Advances and loans. An advance comes straight off the pay account;
    other types are recovered by monthly instalments deducted in payroll."""
    _name = "rider.loan"
    _description = "Rider advance or loan"
    _inherit = ["mail.thread"]
    _order = "issue_date desc, id desc"
    _check_company_auto = True

    rider_id = fields.Many2one("rider.rider", required=True, ondelete="restrict", index=True, check_company=True)
    company_id = fields.Many2one(related="rider_id.company_id", store=True)
    currency_id = fields.Many2one(related="company_id.currency_id")
    type = fields.Selection(LOAN_TYPES, required=True, default="advance")
    principal = fields.Monetary("Amount", required=True)
    issue_date = fields.Date(required=True, default=fields.Date.context_today)
    monthly_instalment = fields.Monetary()
    first_deduction_period = fields.Char("First month to deduct", help="YYYY-MM")
    method = fields.Selection(PAYMENT_METHODS, string="Paid by")
    paid_by_staff = fields.Char()
    reason = fields.Char()
    state = fields.Selection(
        [("draft", "Draft"), ("active", "Being repaid"), ("settled", "Settled"), ("written_off", "Cancelled")],
        default="draft", required=True, tracking=True,
    )
    transaction_ids = fields.One2many("rider.transaction", "loan_id")
    outstanding = fields.Monetary(compute="_compute_outstanding")

    @api.depends("transaction_ids.amount", "transaction_ids.account")
    def _compute_outstanding(self):
        for loan in self:
            loan.outstanding = -sum(loan.transaction_ids.filtered(lambda t: t.account == "loan").mapped("amount"))

    @api.constrains("principal", "monthly_instalment")
    def _check_amounts(self):
        for loan in self:
            if loan.principal <= 0:
                raise ValidationError(self.env._("The amount must be more than zero."))
            if loan.monthly_instalment < 0:
                raise ValidationError(self.env._("The instalment cannot be negative."))

    def write(self, vals):
        locked = {"rider_id", "type", "principal", "issue_date"}
        if locked & set(vals) and any(loan.state != "draft" for loan in self):
            raise UserError(self.env._("A confirmed loan cannot be changed. Cancel it and give a new one."))
        return super().write(vals)

    def action_confirm(self):
        Tx = self.env["rider.transaction"]
        for loan in self.filtered(lambda x: x.state == "draft"):
            is_advance = loan.type == "advance"
            Tx.create({
                "rider_id": loan.rider_id.id,
                "date": loan.issue_date,
                "type": "advance" if is_advance else "loan_disbursement",
                "account": "current" if is_advance else "loan",
                "amount": -loan.principal,
                "method": loan.method,
                "paid_by_staff": loan.paid_by_staff,
                "description": loan.reason,
                "loan_id": loan.id,
            })
            loan.state = "settled" if is_advance else "active"
        return {"type": "ir.actions.act_window_close"}

    def action_cancel(self):
        for loan in self:
            if loan.state == "draft":
                loan.state = "written_off"
                continue
            first = loan.transaction_ids.filtered(lambda t: t.type in ("advance", "loan_disbursement") and not t.is_reversed)
            first.action_reverse(self.env._("Loan cancelled"))
            loan.state = "written_off"

    def repay(self, amount, date, method, period=None, payroll_line=None):
        """Repays up to `amount`. By deduction from pay, money moves from the pay account to the loan account."""
        self.ensure_one()
        amount = min(abs(amount), self.outstanding)
        if amount <= 0:
            return 0.0
        common = {
            "rider_id": self.rider_id.id, "date": date, "type": "loan_repayment", "method": method,
            "period": period, "loan_id": self.id, "payroll_line_id": payroll_line.id if payroll_line else False,
        }
        Tx = self.env["rider.transaction"]
        Tx.create({**common, "account": "loan", "amount": amount})
        if method == "deduction":
            Tx.create({**common, "account": "current", "amount": -amount})
        self.invalidate_recordset(["outstanding"])
        if self.outstanding <= 0.001:
            self.state = "settled"
        return amount

    @api.model
    def due_instalments(self, rider, period):
        """[(loan, amount)] instalments due for a rider in a month."""
        due = []
        loans = self.search([("rider_id", "=", rider.id), ("state", "=", "active"), ("monthly_instalment", ">", 0)],
                            order="issue_date, id")
        for loan in loans:
            if loan.first_deduction_period and loan.first_deduction_period > period:
                continue
            already = loan.transaction_ids.filtered(
                lambda t: t.account == "loan" and t.type == "loan_repayment" and t.period == period and not t.is_reversed)
            if already:
                continue
            amount = round(min(loan.monthly_instalment, loan.outstanding), 2)
            if amount > 0:
                due.append((loan, amount))
        return due
