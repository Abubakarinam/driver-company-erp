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
    performance_file = fields.Binary("On-time and cancellations report",
                                     help="Optional: Keeta's courier performance export for the same month.")
    performance_file_name = fields.Char()

    def action_import(self):
        self.ensure_one()
        Run = self.env["rider.payroll.run"]
        data, name = binary_bytes(self.file), self.file_name or "report.xlsx"
        if self.platform_id.report_format == "hungerstation":
            run = Run.import_hungerstation(self.company_id, data, name, self.period or None)
        elif self.platform_id.report_format == "keeta_salary":
            perf = binary_bytes(self.performance_file) if self.performance_file else None
            run = Run.import_keeta_salary(self.company_id, data, name, self.period, perf, self.performance_file_name)
        else:
            raise UserError(self.env._("There is no importer for %s yet.", self.platform_id.name))
        return {
            "type": "ir.actions.act_window",
            "res_model": "rider.payroll.run",
            "res_id": run.id,
            "view_mode": "form",
        }


class RiderPayrollPerformanceWizard(models.TransientModel):
    _name = "rider.payroll.performance.wizard"
    _description = "Add Keeta's on-time and cancellations report to a payroll"

    run_id = fields.Many2one("rider.payroll.run", required=True, readonly=True, ondelete="cascade")
    file = fields.Binary("Performance report (.xlsx)", required=True)
    file_name = fields.Char()

    def action_attach(self):
        self.ensure_one()
        self.run_id.action_attach_performance(binary_bytes(self.file), self.file_name or "performance.xlsx")
        return {"type": "ir.actions.act_window_close"}
