# Driver Company ERP

Operating system for Saudi rider/driver supply companies: driver profiles and documents, app accounts,
vehicles and their costs, loans and advances, one running balance per driver, and app payroll
(HungerStation first) that is checked against the app's own totals before anything is posted.

See [docs/PRODUCT_PROMPT.md](docs/PRODUCT_PROMPT.md) for the product brief and the rules every feature follows.

## What it does

- **Driver Number**: every driver, sponsored (kafala) or freelancer, gets one permanent number such as `D1047-3`. The last
  digit is a check digit, so a typing mistake is caught. Money is matched by this number only, never by name, iqama or courier ID.
- **Petty cash**: the manager gives money, the receiver confirms it ("I received it"), every riyal lent to a driver or
  spent on the office and cars comes off it, and the month is counted and closed. Money lent also lands on the driver's own account.
- **Salaries**: the company makes the salary in its own Excel. The system reads it without changing it, finds every driver by
  Driver Number (the name is a second check), shows what each driver owes and why, and a person with the right chooses how much
  to take this month. Nothing is added until every row is clear and the totals match the file. The same month can not be added twice.
- **Driver costs**: transfer to the company, transfer to another company, iqama, work permit, licence, medical, visas and
  anything else, split between company, driver and others. The driver's part is taken at once or over months.
- **Many drivers at once**: download a ready-made Excel or use an own list, see every row checked (same iqama, same mobile, wrong
  dates and numbers), then add everybody with one button. Uploading the corrected file again never adds anybody twice.
- **Joining and leaving**: a checklist for each, with the iqama time left, the other company, papers, things given back and what is still owed.
- **Drivers**: a badge for each driver and a full file with iqama, driving licence and every other paper (front and back),
  what the driver borrowed and owes, the car, things given, pay and history.
- **Cars**: who has which car now, who had it before, and a step by step handover: named photo places, a drawing to mark
  damage on, km, fuel, items, terms and signatures, then a side by side comparison of before and now. Service, inspection,
  rented cars, accidents, fines and breakdowns.
- **Documents**: everything that expires, month by month, with a renew button.
- **Own lists**: photo places, items, costs, office spending, checklists and extra fields are edited in Settings.
- **App report**: the HungerStation monthly file can still be checked against the app's own totals.
- **Accounts**: owner, manager, accountant, supervisor, documents officer and view only, or rights chosen by hand.
- **Printed pages** in English and Arabic: driver file, driver account, petty cash month, vouchers, car handover.
- English and Arabic (right to left), light and dark, computer and phone. Amounts are in Saudi riyals.

## Try it with a sample company

Double-click **start-demo-windows.bat** (or `npm run local -- --demo`). It opens a made-up company in its own database.
Sign in as `owner@rimal.example`, `manager@…`, `accountant@…`, `supervisor@…` or `documents@…` with the password `demo1234`.

## Backups

The system copies the whole database and every file once a day into `local-data/backups` (or the folder in `BACKUP_DIR`).
In Settings an owner can choose a second place, for example a USB disk or a OneDrive folder, and press "Make a copy now".
A copy on the same computer does not help if that computer breaks, so please set the second place.
To put a copy back, double-click **restore-windows.bat** and choose the folder. The present data is kept under another name first.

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
