# Driver Company ERP

Operating system for Saudi rider/driver supply companies: driver profiles and documents, app accounts,
vehicles and their costs, loans and advances, one running balance per driver, and app payroll
(HungerStation first) that is checked against the app's own totals before anything is posted.

See [docs/PRODUCT_PROMPT.md](docs/PRODUCT_PROMPT.md) for the product brief and the rules every feature follows.

## What Phase 1 includes

- **Drivers**: full profile (identity, contact, bank, status with history, Nafath, emergency contact),
  documents with files and expiry dates, app accounts (one verified driver per account), vehicle history,
  money statement, payroll lines and an audit trail.
- **Money**: salary payments, advances, loans with monthly instalments, charges and credits (car rent, fines,
  damage, licence fees, cash held or handed in, bonus, adjustments, opening balance). Nothing is edited or
  deleted; mistakes are reversed. Statement download as CSV.
- **Vehicles**: register, assignments with daily rent, expenses (maintenance, accident, fuel, tyres...) with
  receipts, and the part charged to the driver goes straight to the driver's balance.
- **Payroll**: upload the HungerStation monthly Excel, see every company total checked against ours, link
  unknown app IDs, recalculate, then approve and post. Cancelling a posted run writes reversals.
- **Documents register and dashboard**: expired and expiring documents, missing iqama or driver card,
  company TGA licence countdown, money owed by and to drivers, open loans, vehicle costs this month.
- Arabic and English with right-to-left layout.

## Run it on Windows (one click)

1. Install **Node.js LTS** from nodejs.org (default options).
2. Download this project (green **Code** button, then **Download ZIP**) and unzip it.
3. Double-click **start-windows.bat**. The first time it installs everything, creates a private database inside
   the project folder (no PostgreSQL install needed), and asks you to drag in your rider documents folder.
   Then it opens http://localhost:3000 and shows the sign-in email and password.

Keep the black window open while you use the system. Next time, just double-click the file again.
On Mac or Linux, run `npm install` then `npm run local`.

## Run it on Windows with your own PostgreSQL

1. Install **Node.js 22 LTS** (nodejs.org) and **PostgreSQL 16** (postgresql.org/download/windows).
   Remember the password you give the `postgres` user.
2. Open **SQL Shell (psql)** from the Start menu, log in as `postgres`, and run:
   ```sql
   CREATE USER erp WITH PASSWORD 'choose-a-password' CREATEDB;
   CREATE DATABASE erp OWNER erp;
   ```
3. In the project folder, copy `.env.example` to `.env` and fill it in:
   ```
   DATABASE_URL="postgresql://erp:choose-a-password@localhost:5432/erp?schema=public"
   SESSION_SECRET="<output of: node -e "console.log(require('crypto').randomBytes(32).toString('hex'))">"
   STORAGE_DIR="./storage"
   SEED_OWNER_EMAIL="you@yourcompany.com"
   SEED_OWNER_PASSWORD="a-strong-password"
   ```
4. Put your companies in `private-data\companies.json` (this folder is never committed):
   ```json
   [{ "code": "HPS", "nameEn": "Your company name", "nameAr": "اسم الشركة" }]
   ```
5. In PowerShell, inside the project folder:
   ```powershell
   npm install
   npx prisma migrate deploy
   npm run db:seed
   npm run import:hps-folder -- "C:\Users\MA\Downloads\full data\Hps Documents" --hs-report "C:\path\to\Hungerstation_Oct-2026_Salary_file.xlsx"
   npm run build
   npm start
   ```
6. Open http://localhost:3000 and sign in with the owner email and password from step 3.

The folder import reads each rider folder named `Name-1234` (last 4 iqama digits), stores every file,
sorts it by type (iqama, licence, driver card, photo), reads TGA driver-card PDFs, links riders to their
HungerStation IDs from the report roster, and flags anything that needs a person to check.

## Develop

```bash
npm run dev         # http://localhost:3000
npm test            # unit tests (synthetic data only)
npm run typecheck
npm run db:migrate  # after changing prisma/schema.prisma
```

## Data rules

- Real rider documents, iqama numbers, IBANs and company files never go into git. `storage/` and
  `private-data/` are ignored; tests use made-up data.
- Money is stored as exact decimals (`Decimal(14,2)`), never floating point.
- Every change is written to the audit log.

## Odoo version

`odoo_addons/rider_erp` is the same system rebuilt as an Odoo 20 app (riders, documents, cars, rider ledger,
loans and HungerStation payroll). See `odoo_addons/rider_erp/README.md` to install it.
