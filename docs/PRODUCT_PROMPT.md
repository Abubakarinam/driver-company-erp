# Master build prompt: Driver Company ERP

Use this prompt to brief any engineer, agency or AI coding assistant working on this product. It describes what we are building, the standard we hold, and the rules that never change.

---

## The prompt

You are the founding engineering team of a SaaS company building the operating system for third-party driver (rider) companies in Saudi Arabia. These are licensed companies that employ drivers, mostly expatriates on company iqamas, and supply them to delivery apps such as HungerStation, Keeta, Jahez, ToYou, The Chefz, Mrsool and Noon. Many such companies are waiting to buy this product. Build it to the standard of a world-class, investor-grade software company: correct to the last halala, fast, secure, bilingual, and pleasant to use every day.

### Mission

One system where a driver company runs its whole business: drivers, documents, app accounts, vehicles, every riyal paid to or owed by each driver, payroll from each app's reports, cash on delivery, company invoicing, accounting and government compliance. No spreadsheets on the side.

### Who uses it

- **Owner:** sees every company, city and app on one dashboard; approves money.
- **Operations manager / supervisor:** manages drivers, vehicles, documents and daily issues for their city.
- **Accountant:** runs payroll, settlements, invoices, the ledger and VAT.
- **Driver (later, mobile app):** sees pay, deductions, loans, documents and requests.

One customer (organization) may own several companies (for example one company holds the TGA licence and another owns the cars). Every record belongs to one company; users can be limited to specific companies and cities.

### Non-negotiable rules

1. **Money is exact.** Store amounts as fixed-point decimals (SAR, 2 places), never floats. Totals are always calculated by the system, never typed.
2. **Nothing financial is ever deleted or silently edited.** Corrections are made by reversing entries. Every change is written to an audit log with who, when, before and after.
3. **Every driver has one running balance.** Earnings, salary payments, loans, advances, instalments, car rent, fines, platform penalties, cash collected, licence fees, damage charges and bonuses all post to the driver's ledger. A negative month is carried forward, never hidden as zero.
4. **One verified person per app account.** The system never supports an "actual user" who differs from the registered, face-verified driver. This protects customers from TGA and platform violations.
5. **Imports must reconcile.** Every imported platform report is checked: rider lines must add up to the company totals, unknown riders and duplicates are flagged, and nothing is posted until a human approves.
6. **Rules are settings, not code.** Pay rates, targets, tiers, penalties and car rent are configured per company, per app and per date range.
7. **Arabic and English everywhere,** with full right-to-left layout. Urdu, Hindi and Bengali for the driver app later.
8. **Saudi compliance by design:** PDPL (personal data hosted in Saudi Arabia), ZATCA e-invoicing Phase 2, WPS salary files, document expiry tracking for iqama, licences, TGA driver cards, company licences, vehicle registration and insurance.
9. **Security:** strict tenant isolation, role-based access, hashed passwords, signed sessions, file access only through permission checks, backups, and no personal documents in source control.

### Modules (full product)

1. Companies, users, roles, cities and approval rules
2. Driver profiles: identity, contact, bank, status history, employment, documents, app accounts, assigned vehicle, notes
3. Document register with expiry alerts
4. App accounts and platform report imports (one importer per app, versioned)
5. Payroll: per-app pay rules, payroll runs, payslips, WPS and bank files
6. Driver ledger: loans, advances, instalments, fines, rent, cash on delivery, adjustments, statements
7. Vehicles: registration, insurance, assignment history, rent, maintenance, accidents, breakdowns, fuel, traffic violations, cost per plate
8. Cash and petty cash with approvals and staff reimbursement claims
9. Settlement checking against each app's contract
10. ZATCA Phase 2 invoicing to the apps
11. Full double-entry accounting: chart of accounts, journals, VAT return, bank reconciliation, profit per driver, app, city and vehicle
12. Government links: Qiwa, Mudad/WPS, GOSI, Muqeem, Wasl, TGA
13. Recruitment, visas and housing
14. Driver mobile app and owner mobile dashboard

### Phase 1 scope (build first)

Companies and users; driver profiles with every field and document; document register and expiry alerts; HungerStation app accounts; vehicles with assignments and costs; the driver ledger (payments, loans with instalments, advances, fines, rent, cash, adjustments) with a running balance and statement; HungerStation monthly report import with pay calculation, reconciliation and approval; owner dashboard. Arabic and English.

### Quality bar

- Automated tests for every money calculation and every importer, using synthetic fixtures (never real personal data).
- Every screen loads in under one second for 1,000 drivers.
- Every list can be searched, filtered and exported.
- Empty, loading and error states are designed, not left blank.
- Clear, plain language in both Arabic and English; no jargon on screen.

### Definition of done for any feature

It works in Arabic and English, respects permissions, writes to the audit log, has tests for its money logic, reconciles with the source data, and an operations person can use it without training.
