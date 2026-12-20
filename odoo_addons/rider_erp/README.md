# Rider Company ERP for Odoo 20

Odoo app for licensed rider companies in Saudi Arabia that supply riders to delivery apps.
It is the Odoo version of the Phase 1 web app in this repository.

## What it does

* **Riders**: profile, iqama, nationality, Nafath status, bank and IBAN, status history in the chatter.
* **Documents**: iqama, passport, licences, TGA driver card, insurance, with expiry status. A daily job puts a
  to-do on the rider when a document expires within 30 days.
* **App accounts**: one verified rider per app ID. There is no "actual user" field on purpose.
* **Cars**: uses Odoo Fleet. Adds daily rent, istimara and insurance expiry, rider assignments and car expenses
  that can be charged to the rider.
* **Rider ledger**: pay account and loan account. Entries cannot be edited or deleted, only reversed.
* **Advances and loans**: advances come off the next pay; loans are repaid by monthly instalments in payroll.
* **HungerStation payroll**: import the monthly Excel report, link unknown app IDs, check every rider against the
  pay rules, reconcile with HungerStation's company totals, then post to the ledger. Cancelling a posted payroll
  reverses every entry.

## Install

1. Copy the `rider_erp` folder into an addons folder of your Odoo 20 (for example the `custom_addons`
   folder listed in `addons_path` in `odoo.conf`) and restart the Odoo service.
2. In Odoo, turn on developer mode, open Apps, press *Update Apps List*, search for "Rider Company ERP" and install.

Needs the Fleet and Discuss apps (installed automatically) and `openpyxl`, which ships with Odoo.

## Tests

```
odoo-bin -d test_db --addons-path=addons,odoo/addons,<repo>/odoo_addons -i rider_erp --test-tags /rider_erp --stop-after-init
```

Tests use a synthetic report only. Never commit real rider data to this repository.
