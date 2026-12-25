from datetime import date

from odoo import fields, models


class RiderStatementWizard(models.TransientModel):
    _name = "rider.statement.wizard"
    _description = "Rider statement"

    rider_id = fields.Many2one("rider.rider", required=True)
    date_from = fields.Date(required=True, default=lambda self: date(fields.Date.context_today(self).year, 1, 1))
    date_to = fields.Date(required=True, default=fields.Date.context_today)
    account = fields.Selection([("current", "Pay account"), ("loan", "Loan account"), ("all", "Both")],
                               default="current", required=True)

    def _lines(self):
        domain = [("rider_id", "=", self.rider_id.id)]
        if self.account != "all":
            domain.append(("account", "=", self.account))
        Tx = self.env["rider.transaction"]
        opening = sum(Tx.search(domain + [("date", "<", self.date_from)]).mapped("amount"))
        lines = Tx.search(domain + [("date", ">=", self.date_from), ("date", "<=", self.date_to)], order="date, id")
        rows, running = [], opening
        for t in lines:
            running += t.amount
            rows.append({"t": t, "balance": running})
        return {"opening": opening, "rows": rows, "closing": running}

    def action_print(self):
        return self.env.ref("rider_erp.action_report_rider_statement").report_action(self)
