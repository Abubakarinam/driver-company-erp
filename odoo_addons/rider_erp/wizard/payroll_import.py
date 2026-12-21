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
    period = fields.Char("Month", help="Format YYYY-MM. The HungerStation report has its own month; "
                                        "the Keeta salary sheet needs it here.")
    report_format = fields.Selection(related="platform_id.report_format")

    def action_import(self):
        self.ensure_one()
        Run = self.env["rider.payroll.run"]
        data, name = binary_bytes(self.file), self.file_name or "report.xlsx"
        if self.platform_id.report_format == "hungerstation":
            run = Run.import_hungerstation(self.company_id, data, name, self.period or None)
        elif self.platform_id.report_format == "keeta_salary":
            run = Run.import_keeta_salary(self.company_id, data, name, self.period)
        else:
            raise UserError(self.env._("There is no importer for %s yet.", self.platform_id.name))
        return {
            "type": "ir.actions.act_window",
            "res_model": "rider.payroll.run",
            "res_id": run.id,
            "view_mode": "form",
        }
