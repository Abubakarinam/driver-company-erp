from datetime import timedelta

from odoo import api, fields, models

DOCUMENT_TYPES = [
    ("iqama", "Iqama"),
    ("passport", "Passport"),
    ("private_license", "Private driving licence"),
    ("light_transport_license", "Light transport licence"),
    ("license_unclassified", "Driving licence (type unknown)"),
    ("tga_driver_card", "TGA driver card"),
    ("medical", "Medical"),
    ("insurance", "Insurance"),
    ("work_contract", "Work contract"),
    ("photo", "Photo"),
    ("other", "Other"),
]

# Types where an expiry date matters; others (photo, contract) never raise alerts.
EXPIRING_TYPES = {"iqama", "passport", "private_license", "light_transport_license",
                  "license_unclassified", "tga_driver_card", "medical", "insurance"}

ALERT_DAYS = 30


class RiderDocument(models.Model):
    _name = "rider.document"
    _description = "Rider document"
    _inherit = ["mail.thread"]
    _order = "expiry_date asc, id desc"
    _check_company_auto = True

    rider_id = fields.Many2one("rider.rider", required=True, ondelete="cascade", index=True, check_company=True)
    company_id = fields.Many2one(related="rider_id.company_id", store=True, index=True)
    type = fields.Selection(DOCUMENT_TYPES, required=True, default="other", tracking=True)
    number = fields.Char(tracking=True)
    issue_date = fields.Date()
    expiry_date = fields.Date(tracking=True, index=True)
    file = fields.Binary(attachment=True)
    file_name = fields.Char()
    verified = fields.Boolean(tracking=True)
    notes = fields.Text()
    expiry_state = fields.Selection(
        [("ok", "Valid"), ("expiring", "Expiring soon"), ("expired", "Expired"),
         ("missing", "Missing expiry"), ("na", "No expiry")],
        compute="_compute_expiry_state", store=True, string="Status",
    )
    days_left = fields.Integer(compute="_compute_days_left")

    @api.depends("type", "expiry_date")
    def _compute_display_name(self):
        labels = dict(DOCUMENT_TYPES)
        for doc in self:
            doc.display_name = f"{labels.get(doc.type, '')} {doc.number or ''}".strip()

    @api.depends("type", "expiry_date")
    def _compute_expiry_state(self):
        # Stored so lists can filter on it; the daily job refreshes it as dates pass.
        today = fields.Date.context_today(self)
        for doc in self:
            if doc.type not in EXPIRING_TYPES:
                doc.expiry_state = "na"
            elif not doc.expiry_date:
                doc.expiry_state = "missing"
            elif doc.expiry_date < today:
                doc.expiry_state = "expired"
            elif doc.expiry_date <= today + timedelta(days=ALERT_DAYS):
                doc.expiry_state = "expiring"
            else:
                doc.expiry_state = "ok"

    def _compute_days_left(self):
        today = fields.Date.context_today(self)
        for doc in self:
            doc.days_left = (doc.expiry_date - today).days if doc.expiry_date else 0

    @api.model
    def _cron_expiry_reminders(self):
        """Daily: refresh expiry status and put a to-do on the rider for documents expiring soon."""
        docs = self.search([("type", "in", list(EXPIRING_TYPES)), ("expiry_date", "!=", False)])
        docs._compute_expiry_state()
        todo = self.env.ref("mail.mail_activity_data_todo", raise_if_not_found=False)
        model_id = self.env["ir.model"]._get_id("rider.rider")
        for doc in docs.filtered(lambda d: d.expiry_state in ("expiring", "expired")):
            summary = self.env._("Renew %s", doc.display_name)
            exists = self.env["mail.activity"].search_count([
                ("res_model_id", "=", model_id), ("res_id", "=", doc.rider_id.id), ("summary", "=", summary),
            ], limit=1)
            if exists or not todo:
                continue
            doc.rider_id.activity_schedule(
                activity_type_id=todo.id,
                summary=summary,
                date_deadline=min(doc.expiry_date, fields.Date.context_today(self) + timedelta(days=7)),
                note=self.env._("Expires on %s.", doc.expiry_date),
                user_id=(self.env.ref("base.user_admin", raise_if_not_found=False) or self.env.user).id,
            )
