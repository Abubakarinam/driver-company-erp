{
    "name": "Rider Company ERP",
    "version": "20.0.1.6.1",
    "summary": "Riders, documents, cars, rider ledger and delivery-app payroll for Saudi rider companies",
    "description": """
Rider Company ERP
=================
For licensed companies in Saudi Arabia that employ riders and supply them to delivery apps
(HungerStation, Keeta, Jahez, ToYou, The Chefz, Mrsool, Noon).

* Rider profiles with iqama, licence, TGA driver card and other documents, with expiry reminders
* One verified rider per app account (no "actual user" sharing)
* Cars (Fleet) with rider assignments and car expenses
* Rider ledger: pay account and loan account, entries are never edited or deleted, only reversed
* Advances and loans with monthly instalments taken from pay
* HungerStation monthly report import, pay calculation, reconciliation and posting
""",
    "category": "Human Resources/Riders",
    "author": "Driver Company ERP",
    "license": "LGPL-3",
    "depends": ["base", "mail", "fleet"],
    "external_dependencies": {"python": ["openpyxl"]},
    "data": [
        "security/rider_security.xml",
        "security/ir.access.csv",
        "data/rider_data.xml",
        "report/rider_reports.xml",
        "wizard/ledger_entry_views.xml",
        "wizard/payroll_import_views.xml",
        "wizard/payroll_adjust_views.xml",
        "wizard/eos_wizard_views.xml",
        "wizard/statement_wizard_views.xml",
        "views/rider_views.xml",
        "views/document_views.xml",
        "views/platform_views.xml",
        "views/vehicle_views.xml",
        "views/ledger_views.xml",
        "views/payroll_views.xml",
        "views/cash_views.xml",
        "views/menus.xml",
    ],
    "application": True,
    "installable": True,
}
