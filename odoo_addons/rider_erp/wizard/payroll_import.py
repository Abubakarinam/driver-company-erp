from odoo import fields, models
from odoo.exceptions import UserError

from ..models.payroll import binary_bytes


class RiderPayrollImportWizard(models.TransientModel):
    _name = "rider.payroll.import.wizard"
    _description = "Import an app's monthly report"

    company_id = fields.Many2one("res.company", required=True, default=lambda self: self.env.company)
    platform_id = fields.Many2one(
        "rider.platform", string="App", required=True,
        default=lambda self: self.env.ref("rider_erp.platform_hungerstation", raise_if_not_found=False),
        domain=[("report_format", "!=", "none")],
    )
    file = fields.Binary("Report file (.xlsx)", required=True)
    file_name = fields.Char()
    period = fields.Char("Month", help="Leave empty to read it from the report. Format YYYY-MM.")

    def action_import(self):
        self.ensure_one()
        if self.platform_id.report_format != "hungerstation":
            raise UserError(self.env._("There is no importer for %s yet.", self.platform_id.name))
        run = self.env["rider.payroll.run"].import_hungerstation(
            self.company_id, binary_bytes(self.file), self.file_name or "report.xlsx", self.period or None)
        return {
            "type": "ir.actions.act_window",
            "res_model": "rider.payroll.run",
            "res_id": run.id,
            "view_mode": "form",
        }
