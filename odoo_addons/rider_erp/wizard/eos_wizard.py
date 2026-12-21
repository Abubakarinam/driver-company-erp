from odoo import api, fields, models
from odoo.exceptions import UserError

from ..models.eos import EXIT_REASONS, end_of_service


class RiderEosWizard(models.TransientModel):
    _name = "rider.eos.wizard"
    _description = "End-of-service calculation"

    rider_id = fields.Many2one("rider.rider", required=True)
    currency_id = fields.Many2one(related="rider_id.currency_id")
    monthly_wage = fields.Monetary(required=True)
    join_date = fields.Date(required=True)
    exit_date = fields.Date(required=True, default=fields.Date.context_today)
    exit_reason = fields.Selection(EXIT_REASONS, required=True, default="contract_end")
    years = fields.Float("Years of service", compute="_compute_award", digits=(6, 2))
    full_award = fields.Monetary("Full award (art. 84)", compute="_compute_award")
    share = fields.Float("Share due", compute="_compute_award", digits=(4, 3))
    amount = fields.Monetary("Award due", compute="_compute_award")
    balance_net = fields.Monetary(related="rider_id.balance_net", string="Rider's net position now")
    already_paid = fields.Boolean(compute="_compute_already_paid")

    @api.model
    def default_get(self, fields_list):
        res = super().default_get(fields_list)
        rider = self.env["rider.rider"].browse(res.get("rider_id"))
        if rider:
            res.setdefault("monthly_wage", rider.monthly_wage)
            if rider.join_date:
                res.setdefault("join_date", rider.join_date)
            if rider.exit_date:
                res["exit_date"] = rider.exit_date
            if rider.exit_reason:
                res["exit_reason"] = rider.exit_reason
        return res

    @api.depends("monthly_wage", "join_date", "exit_date", "exit_reason")
    def _compute_award(self):
        for w in self:
            r = end_of_service(w.monthly_wage or 0.0, w.join_date, w.exit_date, w.exit_reason)
            w.years, w.full_award, w.share, w.amount = r["years"], r["full_award"], r["share"], r["amount"]

    @api.depends("rider_id")
    def _compute_already_paid(self):
        for w in self:
            w.already_paid = bool(w.rider_id.transaction_ids.filtered(
                lambda t: t.type == "end_of_service" and not t.is_reversed))

    def action_post(self):
        self.ensure_one()
        if self.already_paid:
            raise UserError(self.env._("An end-of-service award is already in this rider's ledger. Reverse it first."))
        if self.exit_date < self.join_date:
            raise UserError(self.env._("The exit date is before the join date."))
        self.rider_id.write({
            "monthly_wage": self.monthly_wage, "join_date": self.join_date,
            "exit_date": self.exit_date, "exit_reason": self.exit_reason, "state": "exited",
        })
        if self.amount > 0:
            self.env["rider.transaction"].create({
                "rider_id": self.rider_id.id,
                "date": self.exit_date,
                "type": "end_of_service",
                "amount": self.amount,
                "description": self.env._("%(years).2f years, %(reason)s",
                                          years=self.years, reason=dict(EXIT_REASONS)[self.exit_reason]),
            })
        return {"type": "ir.actions.act_window_close"}
