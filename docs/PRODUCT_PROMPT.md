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
4. **One permanent Driver Number per person.** Money, salary rows and papers are matched by this number (it carries a check digit), never by name, iqama or courier ID. Freelancers have no iqama with the company, and a courier ID can be used by more than one person, so the system records who used each courier ID from when to when and warns when it is not the registered person.
5. **Imports must reconcile.** The company makes salaries in its own Excel; the system reads that file and never changes an amount in it. Every row must belong to exactly one driver, the rows must add up to the total in the file, the same month can not be added twice, and nothing is posted until a person with the right approves. The original file is kept.
6. **People decide deductions.** The system shows what a driver owes and why; a person with the right chooses how much to take this month. It is never automatic.
7. **Rules are settings, not code.** Pay rates, targets, tiers, penalties and car rent are configured per company, per app and per date range.
8. **Arabic and English everywhere,** with full right-to-left layout. Urdu, Hindi and Bengali for the driver app later.
9. **Saudi compliance by design:** PDPL (personal data hosted in Saudi Arabia), ZATCA e-invoicing Phase 2, WPS salary files, document expiry tracking for iqama, licences, TGA driver cards, company licences, vehicle registration and insurance.
10. **Security:** strict tenant isolation, role-based access, hashed passwords, signed sessions, file access only through permission checks, backups, and no personal documents in source control.

### Decisions of the company (31 December 2026)

- No reporting section and no daily reports.
- Costs paid for a driver (transfer in, transfer out, iqama, licence and others) are split between company, driver and others; the driver's part is taken at once or over months. New costs start as "company pays all", because Saudi Labour Law Article 40 puts iqama, work permit and transfer-in fees on the employer.
- A joining driver should have three to four months of iqama left; the system warns when there is less.
- Car handovers are detailed: named photo places, damage marks, km, fuel, items, terms and signatures.
- Lists the company may want to change (photo places, items, costs, checklists, extra fields) are settings.
- Records are kept for years: nothing financial is deleted, and the data is copied every day.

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
