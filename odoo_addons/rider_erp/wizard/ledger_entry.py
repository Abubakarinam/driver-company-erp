from odoo import api, fields, models
from odoo.exceptions import UserError

from ..models.ledger import CHARGE_TYPES, PAYMENT_METHODS, SIGNED_TYPES, TRANSACTION_TYPES, signed_amount


class RiderLedgerEntryWizard(models.TransientModel):
    """Adds a charge, bonus or salary payment to a rider's pay account with the right sign."""
    _name = "rider.ledger.entry.wizard"
    _description = "Add a rider ledger entry"

    rider_id = fields.Many2one("rider.rider", required=True)
    currency_id = fields.Many2one(related="rider_id.currency_id")
    kind = fields.Selection([("charge", "Charge or bonus"), ("payment", "Salary payment")],
                            required=True, default="charge")
    type = fields.Selection([(k, v) for k, v in TRANSACTION_TYPES if k in CHARGE_TYPES], default="company_fine")
    direction = fields.Selection([("credit", "Add to rider's balance"), ("debit", "Take from rider's balance")])
    needs_direction = fields.Boolean(compute="_compute_needs_direction")
    amount = fields.Monetary(required=True)
    date = fields.Date(required=True, default=fields.Date.context_today)
    period = fields.Char("Month", help="YYYY-MM the entry relates to")
    method = fields.Selection(PAYMENT_METHODS)
    paid_by_staff = fields.Char()
    reference = fields.Char()
    description = fields.Char()
    balance_current = fields.Monetary(related="rider_id.balance_current", string="Pay balance now")

    @api.depends("type", "kind")
    def _compute_needs_direction(self):
        for w in self:
            w.needs_direction = w.kind == "charge" and w.type in SIGNED_TYPES

    def action_save(self):
        self.ensure_one()
        if self.amount <= 0:
            raise UserError(self.env._("The amount must be more than zero."))
        if self.kind == "payment":
            if not self.method:
                raise UserError(self.env._("Choose how the salary was paid."))
            tx_type, amount = "salary_payment", -abs(self.amount)
        else:
            if not self.type:
                raise UserError(self.env._("Choose the type."))
            tx_type, amount = self.type, signed_amount(self.type, self.amount, self.direction)
        self.env["rider.transaction"].create({
            "rider_id": self.rider_id.id,
            "date": self.date,
            "type": tx_type,
            "amount": amount,
            "period": self.period or False,
            "method": self.method or False,
            "paid_by_staff": self.paid_by_staff or False,
            "reference": self.reference or False,
            "description": self.description or False,
        })
        return {"type": "ir.actions.act_window_close"}


class RiderReverseWizard(models.TransientModel):
    _name = "rider.reverse.wizard"
    _description = "Reverse a rider ledger entry"

    transaction_id = fields.Many2one("rider.transaction", required=True)
    reason = fields.Char(required=True)

    def action_reverse(self):
        self.transaction_id.action_reverse(self.reason)
        return {"type": "ir.actions.act_window_close"}
