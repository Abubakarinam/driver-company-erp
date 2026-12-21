"""Recalculates draft payrolls so that car rent is no longer cut from them."""
import logging

from odoo import SUPERUSER_ID, api

_logger = logging.getLogger(__name__)


def migrate(cr, version):
    env = api.Environment(cr, SUPERUSER_ID, {})
    for run in env["rider.payroll.run"].search([("state", "=", "draft"), ("report_file", "!=", False)]):
        before = run.total_net
        try:
            with env.cr.savepoint():
                run.action_recalculate()
        except Exception:  # noqa: BLE001 - keep upgrading; the run can be recalculated by hand
            _logger.exception("Could not recalculate payroll %s after removing car rent", run.display_name)
            continue
        run.message_post(body=env._(
            "Recalculated after car rent was removed: net %(before)s → %(after)s",
            before=f"{before:,.2f}", after=f"{run.total_net:,.2f}"))
