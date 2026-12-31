import { section } from "./section";

/** Words for the fixed choices stored in the database. */
export const labels = section(
  {
    status: { ONBOARDING: "Joining", ACTIVE: "Active", ON_LEAVE: "On leave", SUSPENDED: "Suspended", ABROAD: "Abroad", EXITED: "Left" },
    nafath: { NOT_STARTED: "Not started", PENDING: "Waiting", DONE: "Done", CANCELLED: "Cancelled" },
    doc: {
      IQAMA: "Iqama", PASSPORT: "Passport", PRIVATE_LICENSE: "Private licence", LIGHT_TRANSPORT_LICENSE: "Light transport licence",
      LICENSE_UNCLASSIFIED: "Driving licence", TGA_DRIVER_CARD: "Driver card (TGA)", MEDICAL: "Medical check", INSURANCE: "Insurance",
      WORK_CONTRACT: "Work contract", PHOTO: "Photo", OTHER: "Other paper",
    },
    tx: {
      EARNING: "Pay earned", SALARY_PAYMENT: "Salary paid", ADVANCE: "Borrowed", LOAN_DISBURSEMENT: "Loan given", LOAN_REPAYMENT: "Loan paid back",
      CAR_RENT: "Car rent", PLATFORM_PENALTY: "App penalty", COMPANY_FINE: "Company fine", TRAFFIC_FINE: "Traffic fine",
      CASH_COLLECTED: "Delivery cash held", CASH_HANDED_IN: "Paid back", LICENSE_FEE: "Licence fee", VEHICLE_DAMAGE: "Car damage",
      BONUS: "Bonus", OPENING_BALANCE: "Starting balance", ADJUSTMENT: "Correction", REVERSAL: "Undone",
    },
    method: { BANK_TRANSFER: "Bank transfer", CASH: "Cash", WPS: "WPS file", DEDUCTION: "Taken from pay", STAFF_PAID: "Paid by staff", PLATFORM: "App" },
    loan: { ADVANCE: "Borrowed", LOAN: "Loan", LICENSE_FEE: "Licence fee", VISA_FEE: "Visa fee", OTHER: "Other", COST: "Driver's part of a cost" },
    loanStatus: { ACTIVE: "Running", SETTLED: "Paid back", WRITTEN_OFF: "Cancelled" },
    carCost: {
      MAINTENANCE: "Service", ACCIDENT: "Accident", BREAKDOWN: "Breakdown", FUEL: "Fuel", TYRES: "Tyres", INSURANCE: "Insurance",
      REGISTRATION: "Registration", TRAFFIC_FINE: "Traffic fine", CLEANING: "Car wash", OTHER: "Other",
    },
    carStatus: { AVAILABLE: "Free", ASSIGNED: "With a driver", IN_WORKSHOP: "Workshop", OUT_OF_SERVICE: "Out of use", SOLD: "Sold" },
    condition: { GOOD: "Good", MINOR: "Small marks", DAMAGED: "Damaged" },
    handover: { GIVEN: "Given", CHECK: "Checked", RETURNED: "Returned" },
    cash: {
      DRIVER_BORROWED: "Driver borrowed", DRIVER_SALARY: "Salary in cash", DRIVER_REPAID: "Driver paid back", OFFICE: "Office", VEHICLE: "Car",
      DIFFERENCE: "Count difference", RETURNED: "Given back to the manager", REVERSAL: "Undone",
    },
    office: {
      SUPPLIES: "Supplies", FOOD: "Food and water", BILLS: "Bills", GOVERNMENT: "Government fees", TRANSPORT: "Transport", REPAIRS: "Repairs", OTHER: "Other",
    },
    group: { drivers: "Borrowed by drivers", salaries: "Salaries in cash", office: "Office", cars: "Cars", left: "Left" },
    payroll: { DRAFT: "Draft", APPROVED: "Approved", POSTED: "Added to drivers", CANCELLED: "Cancelled" },
    role: { OWNER: "Owner", ADMIN: "Manager", MANAGER: "Manager", ACCOUNTANT: "Accountant", SUPERVISOR: "Supervisor", DOCUMENTS: "Documents officer", VIEWER: "View only" },
    body: { SEDAN: "Sedan", HATCHBACK: "Small car", SUV: "SUV", VAN: "Van", PICKUP: "Pickup", MOTORCYCLE: "Motorcycle" },
    paint: {
      White: "White", Silver: "Silver", Grey: "Grey", Black: "Black", Red: "Red", Blue: "Blue", Beige: "Beige", Brown: "Brown", Green: "Green", Yellow: "Yellow", Orange: "Orange",
    },
  },
  {
    status: { ONBOARDING: "قيد الانضمام", ACTIVE: "على رأس العمل", ON_LEAVE: "في إجازة", SUSPENDED: "موقوف", ABROAD: "خارج المملكة", EXITED: "غادر" },
    nafath: { NOT_STARTED: "لم يبدأ", PENDING: "قيد الانتظار", DONE: "مكتمل", CANCELLED: "ملغى" },
    doc: {
      IQAMA: "الإقامة", PASSPORT: "الجواز", PRIVATE_LICENSE: "رخصة خاصة", LIGHT_TRANSPORT_LICENSE: "رخصة نقل خفيف",
      LICENSE_UNCLASSIFIED: "رخصة قيادة", TGA_DRIVER_CARD: "بطاقة سائق (هيئة النقل)", MEDICAL: "الفحص الطبي", INSURANCE: "التأمين",
      WORK_CONTRACT: "عقد العمل", PHOTO: "صورة شخصية", OTHER: "وثيقة أخرى",
    },
    tx: {
      EARNING: "أجر مستحق", SALARY_PAYMENT: "راتب مدفوع", ADVANCE: "سلفة", LOAN_DISBURSEMENT: "قرض", LOAN_REPAYMENT: "سداد قرض",
      CAR_RENT: "إيجار السيارة", PLATFORM_PENALTY: "غرامة التطبيق", COMPANY_FINE: "جزاء الشركة", TRAFFIC_FINE: "مخالفة مرورية",
      CASH_COLLECTED: "نقد الطلبات لدى السائق", CASH_HANDED_IN: "مبلغ مسترد", LICENSE_FEE: "رسوم الرخصة", VEHICLE_DAMAGE: "أضرار السيارة",
      BONUS: "مكافأة", OPENING_BALANCE: "رصيد افتتاحي", ADJUSTMENT: "تسوية", REVERSAL: "ملغى",
    },
    method: { BANK_TRANSFER: "تحويل بنكي", CASH: "نقدًا", WPS: "ملف حماية الأجور", DEDUCTION: "خصم من الراتب", STAFF_PAID: "دفعها موظف", PLATFORM: "التطبيق" },
    loan: { ADVANCE: "سلفة", LOAN: "قرض", LICENSE_FEE: "رسوم الرخصة", VISA_FEE: "رسوم التأشيرة", OTHER: "أخرى", COST: "جزء السائق من تكلفة" },
    loanStatus: { ACTIVE: "قائم", SETTLED: "مسدد", WRITTEN_OFF: "ملغى" },
    carCost: {
      MAINTENANCE: "صيانة", ACCIDENT: "حادث", BREAKDOWN: "عطل", FUEL: "وقود", TYRES: "إطارات", INSURANCE: "تأمين",
      REGISTRATION: "استمارة", TRAFFIC_FINE: "مخالفة مرورية", CLEANING: "غسيل", OTHER: "أخرى",
    },
    carStatus: { AVAILABLE: "متاحة", ASSIGNED: "مع سائق", IN_WORKSHOP: "في الورشة", OUT_OF_SERVICE: "خارج الخدمة", SOLD: "مباعة" },
    condition: { GOOD: "جيدة", MINOR: "علامات بسيطة", DAMAGED: "متضررة" },
    handover: { GIVEN: "تسليم", CHECK: "فحص", RETURNED: "استلام" },
    cash: {
      DRIVER_BORROWED: "سلفة سائق", DRIVER_SALARY: "راتب نقدي", DRIVER_REPAID: "سداد من سائق", OFFICE: "المكتب", VEHICLE: "سيارة",
      DIFFERENCE: "فرق الجرد", RETURNED: "أعيد إلى المدير", REVERSAL: "ملغى",
    },
    office: {
      SUPPLIES: "مستلزمات", FOOD: "طعام وماء", BILLS: "فواتير", GOVERNMENT: "رسوم حكومية", TRANSPORT: "مواصلات", REPAIRS: "إصلاحات", OTHER: "أخرى",
    },
    group: { drivers: "سلف السائقين", salaries: "رواتب نقدية", office: "المكتب", cars: "السيارات", left: "المتبقي" },
    payroll: { DRAFT: "مسودة", APPROVED: "معتمد", POSTED: "أضيف إلى السائقين", CANCELLED: "ملغى" },
    role: { OWNER: "المالك", ADMIN: "مدير", MANAGER: "مدير", ACCOUNTANT: "محاسب", SUPERVISOR: "مشرف", DOCUMENTS: "مسؤول الوثائق", VIEWER: "مشاهدة فقط" },
    body: { SEDAN: "سيدان", HATCHBACK: "سيارة صغيرة", SUV: "دفع رباعي", VAN: "فان", PICKUP: "بيك أب", MOTORCYCLE: "دراجة نارية" },
    paint: {
      White: "أبيض", Silver: "فضي", Grey: "رمادي", Black: "أسود", Red: "أحمر", Blue: "أزرق", Beige: "بيج", Brown: "بني", Green: "أخضر", Yellow: "أصفر", Orange: "برتقالي",
    },
  },
);
