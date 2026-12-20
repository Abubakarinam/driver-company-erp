import base64
import calendar
import json
import re
from datetime import date

from odoo import api, fields, models
from odoo.exceptions import UserError, ValidationError

from . import hungerstation as hs

PENALTY_LABELS = {k: k.replace("_", " ").capitalize() for k in hs.PENALTY_COLUMNS}


def binary_bytes(value):
    """Raw bytes of a Binary field value (a BinaryValue in Odoo 20, base64 in older versions)."""
    if not value:
        return b""
    if hasattr(value, "content"):
        return value.content
    return base64.b64decode(value)


def period_range(period):
    y, m = (int(x) for x in period.split("-"))
    return date(y, m, 1), date(y, m, calendar.monthrange(y, m)[1])


class RiderPayRule(models.Model):
    """Pay rates per company, app and date range."""
    _name = "rider.pay.rule"
    _description = "Rider pay rule"
    _order = "date_from desc"
    _check_company_auto = True

    name = fields.Char(required=True)
    company_id = fields.Many2one("res.company", required=True, default=lambda self: self.env.company)
    currency_id = fields.Many2one(related="company_id.currency_id")
    platform_id = fields.Many2one("rider.platform", string="App", required=True)
    date_from = fields.Date("Effective from", required=True)
    date_to = fields.Date("Effective to")
    active_order_rate = fields.Float("Active rider: per order", default=8.0, digits=(12, 3))
    inactive_order_rate = fields.Float("Inactive rider: per order", default=6.0, digits=(12, 3))
    active_km_rate = fields.Float("Active rider: per km", default=1.15, digits=(12, 3))
    inactive_km_rate = fields.Float("Inactive rider: per km", default=0.90, digits=(12, 3))
    car_rent_per_day = fields.Float("Car rent per day", default=26.67, digits=(12, 2),
                                    help="Used only when the rider has no car assignment in the system.")
    include_bonus_wallet = fields.Boolean("Pay the app's bonus wallet to riders", default=True)

    def to_config(self):
        self.ensure_one()
        return {k: self[k] for k in hs.DEFAULT_CONFIG}

    @api.model
    def config_for(self, company, platform, period):
        start, _end = period_range(period)
        rule = self.search([
            ("company_id", "=", company.id), ("platform_id", "=", platform.id), ("date_from", "<=", start),
            "|", ("date_to", "=", False), ("date_to", ">=", start),
        ], order="date_from desc", limit=1)
        return rule.to_config() if rule else dict(hs.DEFAULT_CONFIG)


class RiderPayrollRun(models.Model):
    _name = "rider.payroll.run"
    _description = "Rider payroll run"
    _inherit = ["mail.thread"]
    _order = "period desc, id desc"
    _check_company_auto = True

    name = fields.Char(compute="_compute_name", store=True)
    company_id = fields.Many2one("res.company", required=True, default=lambda self: self.env.company, readonly=True)
    currency_id = fields.Many2one(related="company_id.currency_id")
    platform_id = fields.Many2one("rider.platform", string="App", required=True, readonly=True)
    period = fields.Char("Month", required=True, readonly=True, help="YYYY-MM")
    state = fields.Selection(
        [("draft", "Draft"), ("posted", "Posted"), ("cancelled", "Cancelled")],
        default="draft", required=True, tracking=True, readonly=True,
    )
    report_file = fields.Binary(attachment=True, readonly=True)
    report_file_name = fields.Char(readonly=True)
    contract_name = fields.Char(readonly=True)
    problems = fields.Text(readonly=True)
    reconciled = fields.Boolean(readonly=True)
    company_totals = fields.Text(readonly=True, help="Company totals from the report, as JSON.")
    line_ids = fields.One2many("rider.payroll.line", "run_id", string="Riders")
    check_ids = fields.One2many("rider.payroll.check", "run_id", string="Reconciliation", readonly=True)
    posted_date = fields.Datetime(readonly=True)
    posted_by_id = fields.Many2one("res.users", readonly=True)

    line_count = fields.Integer(compute="_compute_totals")
    unlinked_count = fields.Integer(compute="_compute_totals")
    warning_count = fields.Integer(compute="_compute_totals")
    total_gross = fields.Monetary(compute="_compute_totals")
    total_deductions = fields.Monetary(compute="_compute_totals")
    total_net = fields.Monetary(compute="_compute_totals")

    @api.depends("platform_id", "period", "company_id")
    def _compute_name(self):
        for run in self:
            run.name = f"{run.platform_id.name or ''} {run.period or ''} {run.company_id.name or ''}".strip()

    @api.depends("line_ids.net", "line_ids.rider_id", "line_ids.warnings")
    def _compute_totals(self):
        for run in self:
            lines = run.line_ids
            run.line_count = len(lines)
            run.unlinked_count = len(lines.filtered(lambda l: not l.rider_id))
            run.warning_count = len(lines.filtered("warnings"))
            run.total_gross = sum(lines.mapped("gross"))
            run.total_deductions = sum(lines.mapped("total_deductions"))
            run.total_net = sum(lines.mapped("net"))

    @api.constrains("period")
    def _check_period(self):
        for run in self:
            if not re.fullmatch(r"\d{4}-(0[1-9]|1[0-2])", run.period or ""):
                raise ValidationError(self.env._("The month must look like 2026-10."))

    @api.ondelete(at_uninstall=False)
    def _unlink_only_draft(self):
        if any(run.state == "posted" for run in self):
            raise UserError(self.env._("A posted payroll cannot be deleted. Cancel it instead."))

    # ─── Import ────────────────────────────────────────────────────────────

    @api.model
    def import_hungerstation(self, company, file_bytes, file_name, period=None):
        """Imports a HungerStation monthly report as a DRAFT run. Nothing touches rider balances until posted."""
        platform = self.env.ref("rider_erp.platform_hungerstation")
        try:
            report = hs.parse_report(file_bytes)
        except ValueError as e:
            raise UserError(str(e)) from e
        except Exception as e:  # noqa: BLE001 - unreadable file
            raise UserError(self.env._("This file could not be read as an Excel report: %s", e)) from e
        period = period or report.period
        if not period:
            raise UserError(self.env._("Could not read the report month. Please choose the month."))
        existing = self.search_count([
            ("company_id", "=", company.id), ("platform_id", "=", platform.id),
            ("period", "=", period), ("state", "!=", "cancelled"),
        ])
        if existing:
            raise UserError(self.env._(
                "A %(period)s HungerStation payroll already exists for %(company)s. Cancel it first to re-import.",
                period=period, company=company.name))
        run = self.create({
            "company_id": company.id,
            "platform_id": platform.id,
            "period": period,
            "report_file": base64.b64encode(file_bytes).decode(),
            "report_file_name": file_name,
        })
        run._apply_report(report)
        return run

    def _apply_report(self, report):
        self.ensure_one()
        ok, checks = hs.reconcile(report)
        config = self.env["rider.pay.rule"].config_for(self.company_id, self.platform_id, self.period)
        date_from, date_to = period_range(self.period)
        accounts = self.env["rider.platform.account"].search([
            ("platform_id", "=", self.platform_id.id),
            ("external_id", "in", [r.external_id for r in report.riders]),
        ])
        by_ext = {a.external_id: a for a in accounts}
        Assignment = self.env["rider.vehicle.assignment"]
        Loan = self.env["rider.loan"]

        line_vals = []
        for rider in report.riders:
            acc = by_ext.get(rider.external_id)
            b = report.breakdown.get(rider.external_id)
            rent = Assignment.rent_for_period(acc.rider_id, date_from, date_to) if acc else None
            due = Loan.due_instalments(acc.rider_id, self.period) if acc else []
            res = hs.calculate_line(rider, b, report.bonuses.get(rider.external_id, 0.0), rent,
                                    [(loan.id, amt) for loan, amt in due], config)
            warnings = res["warnings"]
            if not acc:
                warnings.insert(0, self.env._("This app ID is not linked to any rider. Link it before posting."))
            elif acc.company_id != self.company_id:
                warnings.insert(0, self.env._("This app account belongs to a different company."))
            e = res["earnings"]
            line_vals.append({
                "run_id": self.id,
                "external_id": rider.external_id,
                "platform_account_id": acc.id if acc else False,
                "rider_id": acc.rider_id.id if acc else False,
                "completed_orders": round(rider.completed_orders),
                "is_active": {True: "active", False: "inactive"}.get(b.is_active if b else None, "unknown"),
                "basic_rate": b.basic_rate if b and b.basic_rate is not None else 0.0,
                "working_days": b.working_days if b else 0.0,
                "working_hours": b.working_hours if b else 0.0,
                "distance_km": b.distance_payable_km if b else 0.0,
                "city": b.city if b else False,
                "basic_payment": e["basic_payment"],
                "distance_payment": e["distance_payment"],
                "segment_payment": e["segment_payment"],
                "courier_basic_payment": e["courier_basic_payment"],
                "bonus_wallet": e["bonus_wallet"],
                "penalty_total": res["penalty_total"],
                "penalty_detail": ", ".join(f"{PENALTY_LABELS.get(k, k)} {v:.2f}" for k, v in res["penalties"].items()),
                "cash_held": res["cash_held"],
                "car_rent": res["car_rent"],
                "car_rent_days": res["car_rent_days"],
                "car_rent_source": res["car_rent_source"],
                "supervisor_deduction": res["supervisor"],
                "loan_deduction": res["loan_total"],
                "loan_detail": json.dumps(res["loans"]),
                "gross": res["gross"],
                "total_deductions": res["total_deductions"],
                "net": res["net"],
                "warnings": "\n".join(warnings) or False,
            })
        self.line_ids.unlink()
        self.check_ids.unlink()
        self.env["rider.payroll.line"].create(line_vals)
        self.env["rider.payroll.check"].create([{"run_id": self.id, **c} for c in checks])
        self.write({
            "reconciled": ok,
            "contract_name": report.contract_name,
            "problems": "\n".join(report.problems) or False,
            "company_totals": json.dumps(report.company) if report.company else False,
        })

    def action_recalculate(self):
        """Rebuilds a draft run from its stored file, after riders were linked or cars assigned."""
        for run in self:
            if run.state != "draft":
                raise UserError(self.env._("Only a draft payroll can be recalculated."))
            if not run.report_file:
                raise UserError(self.env._("The original report file is missing."))
            run._apply_report(hs.parse_report(binary_bytes(run.report_file)))

    # ─── Posting ───────────────────────────────────────────────────────────

    def action_post(self):
        """Posts a draft run to rider balances. Every line becomes itemised ledger entries."""
        Tx = self.env["rider.transaction"]
        Loan = self.env["rider.loan"]
        for run in self:
            if run.state != "draft":
                raise UserError(self.env._("This payroll is already posted or cancelled."))
            unlinked = run.line_ids.filtered(lambda l: not l.rider_id)
            if unlinked:
                raise UserError(self.env._("%s app IDs are not linked to riders. Link them first.", len(unlinked)))
            _start, end = period_range(run.period)
            app = run.platform_id.name
            for line in run.line_ids:
                base = {"rider_id": line.rider_id.id, "date": end, "period": run.period, "payroll_line_id": line.id}
                vals = [{**base, "type": "earning", "amount": line.gross,
                         "description": self.env._("%s earnings", app)}]
                if line.penalty_total:
                    vals.append({**base, "type": "platform_penalty", "amount": line.penalty_total,
                                 "description": line.penalty_detail})
                if line.cash_held:
                    vals.append({**base, "type": "cash_collected", "amount": -line.cash_held,
                                 "description": self.env._("Rider balance deducted by %s", app)})
                if line.car_rent:
                    vals.append({**base, "type": "car_rent", "amount": -line.car_rent,
                                 "description": self.env._("%s days", f"{line.car_rent_days:g}")})
                if line.supervisor_deduction:
                    vals.append({**base, "type": "company_fine", "amount": line.supervisor_deduction,
                                 "description": self.env._("Supervisor deduction")})
                Tx.create(vals)
                for loan_id, amount in json.loads(line.loan_detail or "[]"):
                    Loan.browse(loan_id).repay(amount, end, "deduction", run.period, line)
            run.write({"state": "posted", "posted_date": fields.Datetime.now(), "posted_by_id": self.env.uid})

    def action_cancel(self):
        """Cancels a run. A posted run is undone with reversal entries, never by deleting."""
        for run in self:
            if run.state == "cancelled":
                continue
            if run.state == "posted":
                posted = self.env["rider.transaction"].search([
                    ("payroll_line_id.run_id", "=", run.id), ("type", "!=", "reversal"), ("reversed_by_ids", "=", False),
                ])
                posted.with_context(rider_payroll_cancel=True).action_reverse(
                    self.env._("Payroll %s cancelled", run.period))
            run.state = "cancelled"

    def action_open_ledger(self):
        self.ensure_one()
        return {
            "type": "ir.actions.act_window",
            "name": self.env._("Ledger entries"),
            "res_model": "rider.transaction",
            "view_mode": "list,form",
            "domain": [("payroll_line_id.run_id", "=", self.id)],
        }


class RiderPayrollLine(models.Model):
    _name = "rider.payroll.line"
    _description = "Rider payroll line"
    _order = "rider_id, external_id"

    run_id = fields.Many2one("rider.payroll.run", required=True, ondelete="cascade", index=True)
    company_id = fields.Many2one(related="run_id.company_id", store=True)
    currency_id = fields.Many2one(related="run_id.currency_id")
    state = fields.Selection(related="run_id.state")
    external_id = fields.Char("App rider ID", required=True, readonly=True)
    rider_id = fields.Many2one("rider.rider", index=True)
    platform_account_id = fields.Many2one("rider.platform.account", readonly=True)

    completed_orders = fields.Integer("Orders", readonly=True)
    is_active = fields.Selection([("active", "Active"), ("inactive", "Inactive"), ("unknown", "Unknown")],
                                 string="Active", readonly=True)
    basic_rate = fields.Float("Rate per order", readonly=True)
    working_days = fields.Float(readonly=True)
    working_hours = fields.Float(readonly=True)
    distance_km = fields.Float("Distance (km)", readonly=True)
    city = fields.Char(readonly=True)

    basic_payment = fields.Monetary(readonly=True)
    distance_payment = fields.Monetary(readonly=True)
    segment_payment = fields.Monetary(readonly=True)
    courier_basic_payment = fields.Monetary(readonly=True)
    bonus_wallet = fields.Monetary(readonly=True)
    penalty_total = fields.Monetary("App penalties", readonly=True)
    penalty_detail = fields.Char(readonly=True)
    cash_held = fields.Monetary("Cash held (Rider Balance)", readonly=True)
    car_rent = fields.Monetary(readonly=True)
    car_rent_days = fields.Float(readonly=True)
    car_rent_source = fields.Selection(
        [("none", "None"), ("vehicle_assignment", "Car assignment"), ("report_rent_days", "Report rent days")],
        readonly=True)
    supervisor_deduction = fields.Monetary(readonly=True)
    loan_deduction = fields.Monetary("Loan instalments", readonly=True)
    loan_detail = fields.Char(readonly=True)
    gross = fields.Monetary("Gross", readonly=True)
    total_deductions = fields.Monetary("Deductions", readonly=True)
    net = fields.Monetary("Net", readonly=True)
    warnings = fields.Text(readonly=True)

    _run_external_unique = models.Constraint("UNIQUE(run_id, external_id)", "A rider appears twice in this payroll.")

    def write(self, vals):
        """Choosing a rider on an unlinked line creates the app account (one rider per app ID)."""
        if "rider_id" in vals:
            for line in self:
                if line.state != "draft":
                    raise UserError(self.env._("Riders can only be linked on a draft payroll."))
                if line.platform_account_id and line.platform_account_id.rider_id.id != vals["rider_id"]:
                    raise UserError(self.env._(
                        "App ID %s is already linked to %s. Change it on the rider's app accounts.",
                        line.external_id, line.platform_account_id.rider_id.name))
        res = super().write(vals)
        if vals.get("rider_id"):
            for line in self.filtered(lambda l: not l.platform_account_id):
                line.platform_account_id = self.env["rider.platform.account"].create({
                    "rider_id": line.rider_id.id,
                    "platform_id": line.run_id.platform_id.id,
                    "external_id": line.external_id,
                    "contract_name": line.run_id.contract_name,
                    "city": line.city,
                })
        return res


class RiderPayrollCheck(models.Model):
    _name = "rider.payroll.check"
    _description = "Payroll reconciliation check"
    _order = "id"

    run_id = fields.Many2one("rider.payroll.run", required=True, ondelete="cascade", index=True)
    name = fields.Char(required=True)
    report = fields.Float("In the app's report", digits=(16, 2))
    ours = fields.Float("Sum of rider lines", digits=(16, 2))
    ok = fields.Boolean("Matches")
