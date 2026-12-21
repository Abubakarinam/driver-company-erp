import base64
import calendar
import json
import re
from datetime import date

from odoo import api, fields, models
from odoo.exceptions import UserError, ValidationError

from . import hungerstation as hs
from . import keeta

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
    deduct_car_rent = fields.Boolean("Cut car rent from pay", default=True,
                                     help="Off: no car rent is cut, even when the app's file or sheet has rent.")

    pay_model = fields.Selection(
        [("per_order", "Per order and km (HungerStation)"), ("salary", "Monthly salary with conditions (Keeta)")],
        default="per_order", required=True)
    monthly_salary = fields.Float("Full monthly salary", default=5300.0, digits=(12, 2))
    full_month_days = fields.Float("Days for a full month", default=26.0)
    order_target = fields.Float("Order target for a full month", default=450.0)
    extra_order_rate = fields.Float("Paid per order over the target", default=7.0, digits=(12, 2))
    missing_order_rate = fields.Float("Deducted per order under the target", default=10.0, digits=(12, 2))
    experience_cap = fields.Float("Experience incentive for a full month", default=2000.0, digits=(12, 2))
    invalid_order_rate = fields.Float("Invalid rider: paid per order", default=6.0, digits=(12, 2))
    min_on_time_rate = fields.Float("Minimum on-time rate (%)", default=0.0,
                                    help="For example 95. Leave 0 to switch this condition off.")
    on_time_deduction = fields.Float("Deducted when under the on-time minimum", default=0.0, digits=(12, 2))
    max_cancellations = fields.Float("Cancellations allowed per month", default=-1.0,
                                     help="-1 switches this condition off.")
    cancellation_rate = fields.Float("Deducted per cancellation over the limit", default=0.0, digits=(12, 2))
    round_net_up = fields.Boolean("Round net salary up to whole riyals", default=True)

    def to_config(self):
        self.ensure_one()
        return {k: self[k] for k in hs.DEFAULT_CONFIG}

    def to_salary_config(self):
        self.ensure_one()
        cfg = {k: self[k] for k in keeta.DEFAULT_SALARY_CONFIG}
        cfg["min_on_time_rate"] = (self.min_on_time_rate or 0.0) / 100.0
        return cfg

    @api.model
    def salary_config_for(self, company, platform, period):
        start, _end = period_range(period)
        rule = self.search([
            ("company_id", "=", company.id), ("platform_id", "=", platform.id), ("pay_model", "=", "salary"),
            ("date_from", "<=", start), "|", ("date_to", "=", False), ("date_to", ">=", start),
        ], order="date_from desc", limit=1)
        return rule.to_salary_config() if rule else dict(keeta.DEFAULT_SALARY_CONFIG)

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
    performance_file = fields.Binary("On-time and cancellations report", attachment=True, readonly=True,
                                     help="Keeta's courier performance export for the same month.")
    performance_file_name = fields.Char(readonly=True)
    contract_name = fields.Char(readonly=True)
    problems = fields.Text(readonly=True)
    reconciled = fields.Boolean(readonly=True)
    company_totals = fields.Text(readonly=True, help="Company totals from the report, as JSON.")
    line_ids = fields.One2many("rider.payroll.line", "run_id", string="Riders")
    check_ids = fields.One2many("rider.payroll.check", "run_id", string="Reconciliation", readonly=True)
    adjustment_ids = fields.One2many("rider.payroll.adjustment", "run_id", string="Manual adjustments", readonly=True)
    posted_date = fields.Datetime(readonly=True)
    posted_by_id = fields.Many2one("res.users", readonly=True)
    report_format = fields.Selection(related="platform_id.report_format")

    line_count = fields.Integer(compute="_compute_totals")
    unlinked_count = fields.Integer(compute="_compute_totals")
    warning_count = fields.Integer(compute="_compute_totals")
    total_gross = fields.Monetary(compute="_compute_totals")
    total_deductions = fields.Monetary(compute="_compute_totals")
    total_adjustments = fields.Monetary("Total adjustments", compute="_compute_totals")
    total_net = fields.Monetary(compute="_compute_totals")

    @api.depends("platform_id", "period", "company_id")
    def _compute_name(self):
        for run in self:
            run.name = f"{run.platform_id.name or ''} {run.period or ''} {run.company_id.name or ''}".strip()

    @api.depends("line_ids.net", "line_ids.manual_adjustment", "line_ids.rider_id", "line_ids.warnings")
    def _compute_totals(self):
        for run in self:
            lines = run.line_ids
            run.line_count = len(lines)
            run.unlinked_count = len(lines.filtered(lambda l: not l.rider_id))
            run.warning_count = len(lines.filtered("warnings"))
            run.total_gross = sum(lines.mapped("gross"))
            run.total_deductions = sum(lines.mapped("total_deductions"))
            run.total_adjustments = sum(lines.mapped("manual_adjustment"))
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

    def _adjustments_by_ext(self):
        """Manual adjustments of this run, summed per app rider ID: {external_id: (amount, reasons)}."""
        self.ensure_one()
        out = {}
        for adj in self.adjustment_ids:
            amount, reasons = out.get(adj.external_id, (0.0, []))
            out[adj.external_id] = (amount + adj.amount, reasons + [adj.reason])
        return {k: (round(a, 2), "; ".join(r)) for k, (a, r) in out.items()}

    def _unmatched_adjustments(self, external_ids):
        return [self.env._("Manual adjustment for %s is not used: that ID is not in this file.", ext)
                for ext in self._adjustments_by_ext() if ext not in external_ids]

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
        adjustments = self._adjustments_by_ext()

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
            adj, adj_reason = adjustments.get(rider.external_id, (0.0, False))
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
                "manual_adjustment": adj,
                "manual_adjustment_reason": adj_reason,
                "net": round(res["net"] + adj, 2),
                "warnings": "\n".join(warnings) or False,
            })
        self.line_ids.unlink()
        self.check_ids.unlink()
        self.env["rider.payroll.line"].create(line_vals)
        self.env["rider.payroll.check"].create([{"run_id": self.id, **c} for c in checks])
        problems = report.problems + self._unmatched_adjustments({r.external_id for r in report.riders})
        self.write({
            "reconciled": ok,
            "contract_name": report.contract_name,
            "problems": "\n".join(problems) or False,
            "company_totals": json.dumps(report.company) if report.company else False,
        })

    def action_recalculate(self):
        """Rebuilds a draft run from its stored file, after riders were linked or cars assigned."""
        for run in self:
            if run.state != "draft":
                raise UserError(self.env._("Only a draft payroll can be recalculated."))
            if not run.report_file:
                raise UserError(self.env._("The original report file is missing."))
            data = binary_bytes(run.report_file)
            if run.platform_id.report_format == "keeta_salary":
                run._apply_keeta(*run._keeta_sheet_with_performance(data))
            else:
                run._apply_report(hs.parse_report(data))

    # ─── Keeta salary sheet ────────────────────────────────────────────────

    def _keeta_sheet_with_performance(self, data):
        """The salary sheet, with on-time rate and cancellations from the performance report when attached."""
        self.ensure_one()
        sheet = keeta.parse_sheet(data)
        if not self.performance_file:
            return sheet, {}
        try:
            report = keeta.parse_performance(binary_bytes(self.performance_file))
        except ValueError as e:
            raise UserError(str(e)) from e
        missing, extra = keeta.apply_performance(sheet, report)
        if extra:
            sheet.problems.append(self.env._(
                "%(n)s courier IDs in the on-time report are not in the salary sheet: %(ids)s",
                n=len(extra), ids=", ".join(extra)))
        return sheet, missing

    def action_attach_performance(self, file_bytes, file_name):
        """Attaches Keeta's on-time and cancellations report to a draft run and recalculates."""
        self.ensure_one()
        if self.state != "draft":
            raise UserError(self.env._("The report can only be added to a draft payroll."))
        if self.platform_id.report_format != "keeta_salary":
            raise UserError(self.env._("This report is only used for Keeta salary payrolls."))
        try:
            keeta.parse_performance(file_bytes)
        except ValueError as e:
            raise UserError(str(e)) from e
        except Exception as e:  # noqa: BLE001 - unreadable file
            raise UserError(self.env._("This file could not be read as an Excel sheet: %s", e)) from e
        self.write({"performance_file": base64.b64encode(file_bytes).decode(), "performance_file_name": file_name})
        self.message_post(body=self.env._("On-time and cancellations report added: %s", file_name))
        self.action_recalculate()

    def action_open_performance_wizard(self):
        self.ensure_one()
        return {
            "type": "ir.actions.act_window",
            "name": self.env._("Add on-time and cancellations report"),
            "res_model": "rider.payroll.performance.wizard",
            "view_mode": "form",
            "target": "new",
            "context": {"default_run_id": self.id},
        }

    @api.model
    def import_keeta_salary(self, company, file_bytes, file_name, period, performance_bytes=None,
                            performance_name=None):
        """Imports a Keeta monthly salary sheet as a DRAFT run for one company."""
        platform = self.env.ref("rider_erp.platform_keeta")
        if not period:
            raise UserError(self.env._("Choose the month of this salary sheet."))
        try:
            sheet = keeta.parse_sheet(file_bytes)
        except ValueError as e:
            raise UserError(str(e)) from e
        except Exception as e:  # noqa: BLE001 - unreadable file
            raise UserError(self.env._("This file could not be read as an Excel sheet: %s", e)) from e
        if self.search_count([("company_id", "=", company.id), ("platform_id", "=", platform.id),
                              ("period", "=", period), ("state", "!=", "cancelled")]):
            raise UserError(self.env._(
                "A %(period)s Keeta payroll already exists for %(company)s. Cancel it first to re-import.",
                period=period, company=company.name))
        run = self.create({
            "company_id": company.id, "platform_id": platform.id, "period": period,
            "report_file": base64.b64encode(file_bytes).decode(), "report_file_name": file_name,
        })
        if performance_bytes:
            run.action_attach_performance(performance_bytes, performance_name or "performance.xlsx")
        else:
            run._apply_keeta(sheet)
        return run

    def _apply_keeta(self, sheet, performance_missing=None):
        self.ensure_one()
        performance_missing = performance_missing or {}
        config = self.env["rider.pay.rule"].salary_config_for(self.company_id, self.platform_id, self.period)
        accounts = self.env["rider.platform.account"].search([
            ("platform_id", "=", self.platform_id.id), ("external_id", "in", [r.external_id for r in sheet.riders]),
        ])
        by_ext = {a.external_id: a for a in accounts}
        Loan = self.env["rider.loan"]
        adjustments = self._adjustments_by_ext()
        results, line_vals = {}, []
        for r in sheet.riders:
            acc = by_ext.get(r.external_id)
            due = Loan.due_instalments(acc.rider_id, self.period) if acc else []
            adj, adj_reason = adjustments.get(r.external_id, (0.0, False))
            res = keeta.calculate_salary(r, config, [(loan.id, amt) for loan, amt in due], adjustment=adj)
            results[r.external_id] = res
            warnings = res["warnings"]
            if not acc:
                warnings.insert(0, self.env._("This courier ID is not linked to any rider. Link it before posting."))
            elif acc.company_id != self.company_id:
                warnings.insert(0, self.env._("This app account belongs to a different company."))
            if r.external_id in performance_missing:
                warnings.append(self.env._("Not in the on-time and cancellations report: no on-time or "
                                           "cancellation rule applied."))
            line_vals.append({
                "run_id": self.id,
                "external_id": r.external_id,
                "sheet_name": r.name,
                "platform_account_id": acc.id if acc else False,
                "rider_id": acc.rider_id.id if acc else False,
                "is_valid": r.is_valid,
                "is_active": "active" if r.is_valid else "inactive",
                "completed_orders": round(r.orders),
                "working_days": r.online_days,
                "experience_incentive": r.experience_incentive,
                "capacity_incentive": r.capacity_incentive,
                "on_time_rate": (r.on_time_rate or 0.0) * 100,
                "has_on_time": r.on_time_rate is not None,
                "cancellations": round(r.cancellations),
                "base_salary": res["base_salary"],
                "order_target": res["order_target"],
                "extra_order_pay": res["extra_order_pay"],
                "invalid_order_pay": res["invalid_order_pay"],
                "missing_order_deduction": res["missing_order_deduction"],
                "experience_deduction": res["experience_deduction"],
                "on_time_deduction": res["on_time_deduction"],
                "cancellation_deduction": res["cancellation_deduction"],
                "performance_deduction": res["performance_deduction"],
                "car_rent": res["car_rent"],
                "car_rent_source": "report_rent_days" if res["car_rent"] else "none",
                "other_earnings": res["other_earnings"],
                "other_deductions": res["other_deductions"],
                "other_detail": res["other_detail"],
                "loan_deduction": res["loan_total"],
                "loan_detail": json.dumps(res["loans"]),
                "gross": res["gross"],
                "total_deductions": res["total_deductions"],
                "manual_adjustment": res["manual_adjustment"],
                "manual_adjustment_reason": adj_reason,
                "net": res["net"],
                "sheet_net": r.sheet_net or 0.0,
                "warnings": "\n".join(warnings) or False,
            })
        ok, checks = keeta.reconcile(sheet, results)
        self.line_ids.unlink()
        self.check_ids.unlink()
        self.env["rider.payroll.line"].create(line_vals)
        self.env["rider.payroll.check"].create([{"run_id": self.id, **c} for c in checks])
        problems = sheet.problems + self._unmatched_adjustments({r.external_id for r in sheet.riders})
        self.write({"reconciled": ok, "problems": "\n".join(problems) or False, "company_totals": False})

    def action_create_missing_riders(self):
        """Creates a rider and app account for every courier ID in a draft run that is not linked yet."""
        for run in self:
            if run.state != "draft":
                raise UserError(self.env._("Riders can only be created from a draft payroll."))
            for line in run.line_ids.filtered(lambda l: not l.rider_id):
                rider = self.env["rider.rider"].create({
                    "name": line.sheet_name or self.env._("Courier %s", line.external_id),
                    "company_id": run.company_id.id,
                    "state": "active",
                    "needs_review": True,
                    "review_reason": self.env._("Created from the %(app)s %(period)s payroll; add iqama and documents.",
                                                app=run.platform_id.name, period=run.period),
                })
                line.rider_id = rider
            run.action_recalculate()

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
                if line.performance_deduction:
                    vals.append({**base, "type": "performance_deduction", "amount": -line.performance_deduction,
                                 "description": line._performance_text()})
                if line.other_deductions:
                    vals.append({**base, "type": "other_deduction", "amount": -line.other_deductions,
                                 "description": line.other_detail})
                if line.manual_adjustment:
                    vals.append({**base, "type": "adjustment", "amount": line.manual_adjustment,
                                 "description": line.manual_adjustment_reason})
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
    report_format = fields.Selection(related="run_id.platform_id.report_format")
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
        [("none", "None"), ("vehicle_assignment", "Car assignment"), ("report_rent_days", "Report rent days"),
         ("monthly_rule", "Monthly rent in pay rule")],
        readonly=True)
    supervisor_deduction = fields.Monetary(readonly=True)
    # Salary with conditions (Keeta)
    is_valid = fields.Boolean("Valid", readonly=True, default=True)
    sheet_name = fields.Char("Name in sheet", readonly=True)
    experience_incentive = fields.Monetary(readonly=True)
    capacity_incentive = fields.Monetary("DA capacity incentive (not paid)", readonly=True)
    on_time_rate = fields.Float("On-time rate (%)", readonly=True, digits=(5, 1))
    has_on_time = fields.Boolean(readonly=True)
    cancellations = fields.Integer(readonly=True, help="Tasks the rider rejected, from Keeta's performance report.")
    base_salary = fields.Monetary(readonly=True)
    order_target = fields.Float(readonly=True)
    extra_order_pay = fields.Monetary("Pay for orders over target", readonly=True)
    invalid_order_pay = fields.Monetary("Invalid rider order pay", readonly=True)
    missing_order_deduction = fields.Monetary("Orders under target", readonly=True)
    experience_deduction = fields.Monetary("Experience incentive deduction", readonly=True)
    on_time_deduction = fields.Monetary("On-time deduction", readonly=True)
    cancellation_deduction = fields.Monetary(readonly=True)
    performance_deduction = fields.Monetary("Performance deductions", readonly=True)
    other_earnings = fields.Monetary(readonly=True)
    other_deductions = fields.Monetary(readonly=True)
    other_detail = fields.Char("Other items", readonly=True)
    sheet_net = fields.Monetary("Net in sheet", readonly=True)
    loan_deduction = fields.Monetary("Loan instalments", readonly=True)
    loan_detail = fields.Char(readonly=True)
    gross = fields.Monetary("Gross", readonly=True)
    total_deductions = fields.Monetary("Deductions", readonly=True)
    manual_adjustment = fields.Monetary(readonly=True, help="Approved by hand, with a reason. Added after the calculation.")
    manual_adjustment_reason = fields.Char("Adjustment reason", readonly=True)
    net = fields.Monetary("Net", readonly=True)
    warnings = fields.Text(readonly=True)

    _run_external_unique = models.Constraint("UNIQUE(run_id, external_id)", "A rider appears twice in this payroll.")

    def _performance_text(self):
        self.ensure_one()
        parts = []
        if self.missing_order_deduction:
            parts.append(self.env._("%(n)s orders under target: %(a).2f",
                                    n=f"{self.order_target - self.completed_orders:g}", a=self.missing_order_deduction))
        if self.on_time_deduction:
            parts.append(self.env._("on-time %(r).1f%%: %(a).2f", r=self.on_time_rate, a=self.on_time_deduction))
        if self.cancellation_deduction:
            parts.append(self.env._("%(n)s cancellations: %(a).2f", n=self.cancellations, a=self.cancellation_deduction))
        if self.experience_deduction:
            parts.append(self.env._("experience incentive: %(a).2f", a=self.experience_deduction))
        return "; ".join(parts)

    def action_open_adjust(self):
        self.ensure_one()
        if self.state != "draft":
            raise UserError(self.env._("Pay can only be adjusted on a draft payroll."))
        return {
            "type": "ir.actions.act_window",
            "name": self.env._("Adjust pay"),
            "res_model": "rider.payroll.adjust.wizard",
            "view_mode": "form",
            "target": "new",
            "context": {"default_line_id": self.id},
        }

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


class RiderPayrollAdjustment(models.Model):
    """A manual change to one rider's pay in a draft payroll, with the reason. Kept apart from the lines so it
    survives Recalculate, and logged on the payroll's chatter."""
    _name = "rider.payroll.adjustment"
    _description = "Manual payroll adjustment"
    _order = "id"

    run_id = fields.Many2one("rider.payroll.run", required=True, ondelete="cascade", index=True)
    company_id = fields.Many2one(related="run_id.company_id", store=True)
    currency_id = fields.Many2one(related="run_id.currency_id")
    external_id = fields.Char("App rider ID", required=True)
    amount = fields.Monetary(required=True, help="More than zero pays the rider more. Less than zero takes from the pay.")
    reason = fields.Char(required=True)

    @api.constrains("amount", "reason")
    def _check_amount(self):
        for adj in self:
            if not adj.amount:
                raise ValidationError(self.env._("The adjustment cannot be zero."))
            if not (adj.reason or "").strip():
                raise ValidationError(self.env._("Write the reason for the adjustment."))

    def _check_draft(self):
        if any(adj.run_id.state != "draft" for adj in self):
            raise UserError(self.env._("Pay can only be adjusted on a draft payroll."))

    @api.model_create_multi
    def create(self, vals_list):
        records = super().create(vals_list)
        records._check_draft()
        for adj in records:
            adj.run_id.message_post(body=self.env._(
                "Manual adjustment %(amount)s for %(id)s: %(reason)s",
                amount=f"{adj.amount:+,.2f}", id=adj.external_id, reason=adj.reason))
        records.run_id.action_recalculate()
        return records

    def write(self, vals):
        raise UserError(self.env._("An adjustment cannot be changed. Remove it and add a new one."))

    def action_remove(self):
        self.unlink()
        return True

    def unlink(self):
        self._check_draft()
        runs = self.run_id
        for adj in self:
            adj.run_id.message_post(body=self.env._(
                "Removed manual adjustment %(amount)s for %(id)s: %(reason)s",
                amount=f"{adj.amount:+,.2f}", id=adj.external_id, reason=adj.reason))
        res = super().unlink()
        runs.action_recalculate()
        return res
