from odoo import api, fields, models
from odoo.exceptions import ValidationError


class RiderPlatform(models.Model):
    """A delivery app the company supplies riders to (HungerStation, Keeta, ...)."""
    _name = "rider.platform"
    _description = "Delivery app"
    _order = "sequence, name"

    name = fields.Char(required=True, translate=True)
    code = fields.Char(required=True, help="Short code, e.g. HUNGERSTATION")
    sequence = fields.Integer(default=10)
    active = fields.Boolean(default=True)
    report_format = fields.Selection(
        [("hungerstation", "HungerStation monthly report"),
         ("keeta_salary", "Keeta salary sheet (salary with conditions)"),
         ("none", "No importer yet")],
        default="none", required=True,
    )

    _code_unique = models.Constraint("UNIQUE(code)", "The app code must be unique.")


class RiderPlatformAccount(models.Model):
    """One verified rider per app account. There is deliberately no "actual user" field."""
    _name = "rider.platform.account"
    _description = "Rider app account"
    _order = "platform_id, external_id"
    _rec_name = "external_id"
    _check_company_auto = True

    rider_id = fields.Many2one("rider.rider", required=True, ondelete="restrict", index=True, check_company=True)
    company_id = fields.Many2one(related="rider_id.company_id", store=True, index=True)
    platform_id = fields.Many2one("rider.platform", string="App", required=True, ondelete="restrict")
    external_id = fields.Char("App rider ID", required=True, help="The app's rider/courier ID, stored as text.")
    contract_name = fields.Char()
    city = fields.Char()
    vehicle_type = fields.Char()
    state = fields.Selection(
        [("active", "Active"), ("inactive", "Inactive"), ("closed", "Closed")],
        default="active", required=True,
    )
    start_date = fields.Date()
    end_date = fields.Date()

    _external_unique = models.Constraint(
        "UNIQUE(platform_id, external_id)",
        "This app ID is already linked to a rider. One app account belongs to exactly one rider.",
    )

    @api.depends("platform_id", "external_id")
    def _compute_display_name(self):
        for acc in self:
            acc.display_name = f"{acc.platform_id.name or ''} {acc.external_id or ''}".strip()

    @api.constrains("external_id")
    def _check_external_id(self):
        for acc in self:
            if acc.external_id and acc.external_id != acc.external_id.strip():
                raise ValidationError(self.env._("The app rider ID must not start or end with spaces."))
