from odoo import api, fields, models
from odoo.exceptions import UserError


class RiderCashHandin(models.Model):
    """Cash on delivery a rider hands to a supervisor. Confirming it credits the rider's pay account;
    the supervisor then deposits it and the accountant marks it deposited."""
    _name = "rider.cash.handin"
    _description = "Cash hand-in"
    _inherit = ["mail.thread"]
    _order = "date desc, id desc"
    _check_company_auto = True

    name = fields.Char(readonly=True, copy=False, default="/")
    rider_id = fields.Many2one("rider.rider", required=True, ondelete="restrict", index=True, check_company=True)
    company_id = fields.Many2one(related="rider_id.company_id", store=True, index=True)
    currency_id = fields.Many2one(related="company_id.currency_id")
    supervisor_id = fields.Many2one("res.users", string="Received by", required=True,
                                    default=lambda self: self.env.user, index=True)
    date = fields.Date(required=True, default=fields.Date.context_today)
    amount = fields.Monetary(required=True)
    method = fields.Selection([("cash", "Cash"), ("bank_transfer", "Bank transfer by rider")],
                              default="cash", required=True)
    reference = fields.Char()
    note = fields.Char()
    state = fields.Selection(
        [("draft", "Draft"), ("confirmed", "Received"), ("deposited", "Deposited"), ("cancelled", "Cancelled")],
        default="draft", required=True, tracking=True,
    )
    deposit_date = fields.Date(tracking=True)
    deposit_reference = fields.Char(tracking=True)
    transaction_id = fields.Many2one("rider.transaction", readonly=True, copy=False)

    @api.constrains("amount")
    def _check_amount(self):
        for h in self:
            if h.amount <= 0:
                raise UserError(self.env._("The amount must be more than zero."))

    @api.model_create_multi
    def create(self, vals_list):
        records = super().create(vals_list)
        for rec in records:
            rec.name = f"CASH/{rec.id:05d}"
        return records

    def write(self, vals):
        if {"rider_id", "amount", "date"} & set(vals) and any(h.state != "draft" for h in self):
            raise UserError(self.env._("A received hand-in cannot be changed. Cancel it and record a new one."))
        return super().write(vals)

    def action_confirm(self):
        for h in self.filtered(lambda x: x.state == "draft"):
            h.transaction_id = self.env["rider.transaction"].sudo().create({
                "rider_id": h.rider_id.id,
                "date": h.date,
                "type": "cash_handed_in",
                "amount": h.amount,
                "method": h.method,
                "reference": h.name,
                "description": self.env._("Cash received by %s", h.supervisor_id.name),
            })
            h.state = "confirmed"

    def action_mark_deposited(self):
        if not self.env.user.has_group("rider_erp.group_rider_accountant"):
            raise UserError(self.env._("Only an accountant can mark cash as deposited."))
        for h in self.filtered(lambda x: x.state == "confirmed"):
            h.write({"state": "deposited", "deposit_date": h.deposit_date or fields.Date.context_today(self)})

    def action_cancel(self):
        for h in self:
            if h.state == "deposited":
                raise UserError(self.env._("Deposited cash cannot be cancelled."))
            if h.transaction_id:
                if not self.env.user.has_group("rider_erp.group_rider_accountant"):
                    raise UserError(self.env._("Only an accountant can cancel received cash."))
                h.transaction_id.action_reverse(self.env._("Cash hand-in %s cancelled", h.name))
            h.state = "cancelled"
