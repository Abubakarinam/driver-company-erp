from odoo import api, fields, models
from odoo.exceptions import UserError


class RiderPayrollAdjustWizard(models.TransientModel):
    _name = "rider.payroll.adjust.wizard"
    _description = "Adjust one rider's pay in a draft payroll"

    line_id = fields.Many2one("rider.payroll.line", required=True, readonly=True, ondelete="cascade")
    currency_id = fields.Many2one(related="line_id.currency_id")
    report_format = fields.Selection(related="line_id.report_format")
    external_id = fields.Char(related="line_id.external_id")
    rider_id = fields.Many2one(related="line_id.rider_id")
    current_net = fields.Monetary(related="line_id.net", string="Net now")
    sheet_net = fields.Monetary(related="line_id.sheet_net", string="Net in sheet")
    amount = fields.Monetary(required=True, help="More than zero pays the rider more. Less than zero takes from the pay.")
    reason = fields.Char(required=True)
    new_net = fields.Monetary("Net after adjustment", compute="_compute_new_net")

    @api.model
    def default_get(self, fields_list):
        vals = super().default_get(fields_list)
        line = self.env["rider.payroll.line"].browse(vals.get("line_id") or self.env.context.get("default_line_id"))
        if line and line.report_format == "keeta_salary" and abs(line.sheet_net - line.net) > 0.009:
            vals.setdefault("amount", round(line.sheet_net - line.net, 2))
        return vals

    @api.depends("current_net", "amount")
    def _compute_new_net(self):
        for wiz in self:
            wiz.new_net = (wiz.current_net or 0.0) + (wiz.amount or 0.0)

    def action_apply(self):
        self.ensure_one()
        if self.line_id.state != "draft":
            raise UserError(self.env._("Pay can only be adjusted on a draft payroll."))
        self.env["rider.payroll.adjustment"].create({
            "run_id": self.line_id.run_id.id,
            "external_id": self.line_id.external_id,
            "amount": self.amount,
            "reason": self.reason,
        })
        return {"type": "ir.actions.act_window_close"}
