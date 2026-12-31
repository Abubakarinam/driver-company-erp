-- CreateEnum
CREATE TYPE "DriverKind" AS ENUM ('KAFALA', 'FREELANCER');

-- CreateEnum
CREATE TYPE "IncidentKind" AS ENUM ('ACCIDENT', 'FINE', 'BREAKDOWN', 'DAMAGE', 'THEFT');

-- CreateEnum
CREATE TYPE "SalarySheetStatus" AS ENUM ('DRAFT', 'POSTED', 'CANCELLED');

-- AlterEnum
ALTER TYPE "LoanType" ADD VALUE 'COST';

-- AlterTable
ALTER TABLE "Driver" ADD COLUMN     "bloodGroup" TEXT,
ADD COLUMN     "contractEnd" DATE,
ADD COLUMN     "extra" JSONB,
ADD COLUMN     "kind" "DriverKind" NOT NULL DEFAULT 'KAFALA',
ADD COLUMN     "languages" TEXT,
ADD COLUMN     "number" SERIAL NOT NULL,
ADD COLUMN     "payMethod" TEXT,
ADD COLUMN     "referredBy" TEXT,
ADD COLUMN     "sheetNames" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "shift" TEXT,
ADD COLUMN     "supervisorId" TEXT,
ADD COLUMN     "uniformSize" TEXT,
ADD COLUMN     "workArea" TEXT;

-- AlterTable
ALTER TABLE "DriverTransaction" ADD COLUMN     "salaryLineId" TEXT;

-- AlterTable
ALTER TABLE "HandoverPhoto" ADD COLUMN     "label" TEXT,
ADD COLUMN     "labelAr" TEXT,
ADD COLUMN     "slot" TEXT;

-- AlterTable
ALTER TABLE "Organization" ADD COLUMN     "backupPath" TEXT,
ADD COLUMN     "feePrices" JSONB,
ADD COLUMN     "iqamaMonths" INTEGER NOT NULL DEFAULT 3;

-- AlterTable
ALTER TABLE "Vehicle" ADD COLUMN     "boughtFor" DECIMAL(14,2),
ADD COLUMN     "boughtOn" DATE,
ADD COLUMN     "extra" JSONB,
ADD COLUMN     "fuelType" TEXT,
ADD COLUMN     "gearbox" TEXT,
ADD COLUMN     "inspectionExpiry" DATE,
ADD COLUMN     "keys" INTEGER,
ADD COLUMN     "odometerAt" TIMESTAMP(3),
ADD COLUMN     "odometerKm" INTEGER,
ADD COLUMN     "ownership" TEXT NOT NULL DEFAULT 'OWNED',
ADD COLUMN     "parkedAt" TEXT,
ADD COLUMN     "permitExpiry" DATE,
ADD COLUMN     "photoFileId" TEXT,
ADD COLUMN     "rentEnds" DATE,
ADD COLUMN     "rentPerMonth" DECIMAL(14,2),
ADD COLUMN     "rentedFrom" TEXT,
ADD COLUMN     "serviceAtDate" DATE,
ADD COLUMN     "serviceAtKm" INTEGER,
ADD COLUMN     "serviceEveryKm" INTEGER,
ADD COLUMN     "trackerId" TEXT;

-- AlterTable
ALTER TABLE "VehicleAssignment" ADD COLUMN     "kmPerDay" INTEGER,
ADD COLUMN     "purpose" TEXT,
ADD COLUMN     "returnBy" DATE;

-- AlterTable
ALTER TABLE "VehicleExpense" ADD COLUMN     "odometerKm" INTEGER;

-- AlterTable
ALTER TABLE "VehicleHandover" ADD COLUMN     "clean" TEXT,
ADD COLUMN     "driverSignId" TEXT,
ADD COLUMN     "fuel" INTEGER,
ADD COLUMN     "items" JSONB,
ADD COLUMN     "marks" JSONB,
ADD COLUMN     "parts" JSONB,
ADD COLUMN     "place" TEXT,
ADD COLUMN     "staffSignId" TEXT;

-- CreateTable
CREATE TABLE "ListItem" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "list" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "label" TEXT,
    "labelAr" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "must" BOOLEAN NOT NULL DEFAULT false,
    "position" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ListItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DriverGear" (
    "id" TEXT NOT NULL,
    "driverId" TEXT NOT NULL,
    "item" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "serial" TEXT,
    "value" DECIMAL(14,2),
    "givenAt" DATE NOT NULL,
    "givenBy" TEXT,
    "note" TEXT,
    "returnedAt" DATE,
    "returnedBy" TEXT,
    "returnState" TEXT,
    "returnNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DriverGear_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DriverCost" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "driverId" TEXT NOT NULL,
    "moveId" TEXT,
    "type" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "total" DECIMAL(14,2) NOT NULL,
    "companyPart" DECIMAL(14,2) NOT NULL,
    "driverPart" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "otherPart" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "otherName" TEXT,
    "plan" TEXT,
    "months" INTEGER,
    "method" "PaymentMethod",
    "reference" TEXT,
    "coversFrom" DATE,
    "coversTo" DATE,
    "fileId" TEXT,
    "agreementId" TEXT,
    "note" TEXT,
    "loanId" TEXT,
    "cashEntryId" TEXT,
    "voidedAt" TIMESTAMP(3),
    "voidReason" TEXT,
    "voidedBy" TEXT,
    "createdBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DriverCost_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DriverMove" (
    "id" TEXT NOT NULL,
    "driverId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "way" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "otherCompany" TEXT,
    "reference" TEXT,
    "transferNo" INTEGER,
    "iqamaLeft" INTEGER,
    "tasks" JSONB NOT NULL DEFAULT '[]',
    "note" TEXT,
    "closedAt" TIMESTAMP(3),
    "closedBy" TEXT,
    "settlement" JSONB,
    "createdBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DriverMove_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AccountUse" (
    "id" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "driverId" TEXT NOT NULL,
    "startDate" DATE NOT NULL,
    "endDate" DATE,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdBy" TEXT,

    CONSTRAINT "AccountUse_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VehicleIncident" (
    "id" TEXT NOT NULL,
    "vehicleId" TEXT NOT NULL,
    "assignmentId" TEXT,
    "driverId" TEXT,
    "kind" "IncidentKind" NOT NULL,
    "at" TIMESTAMP(3) NOT NULL,
    "place" TEXT,
    "text" TEXT,
    "reportNumber" TEXT,
    "fault" INTEGER,
    "claimNumber" TEXT,
    "cost" DECIMAL(14,2),
    "charged" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "chargeTxId" TEXT,
    "injured" BOOLEAN NOT NULL DEFAULT false,
    "closedAt" TIMESTAMP(3),
    "closedNote" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "VehicleIncident_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "IncidentPhoto" (
    "id" TEXT NOT NULL,
    "incidentId" TEXT NOT NULL,
    "fileId" TEXT NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "IncidentPhoto_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SalarySheet" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "period" TEXT NOT NULL,
    "status" "SalarySheetStatus" NOT NULL DEFAULT 'DRAFT',
    "fileId" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "tabName" TEXT NOT NULL,
    "headerRow" INTEGER NOT NULL,
    "headers" JSONB NOT NULL,
    "columns" JSONB NOT NULL,
    "rowsTotal" DECIMAL(14,2) NOT NULL,
    "fileTotal" DECIMAL(14,2),
    "typedTotal" DECIMAL(14,2),
    "totalReason" TEXT,
    "note" TEXT,
    "createdById" TEXT NOT NULL,
    "createdByName" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "postedById" TEXT,
    "postedByName" TEXT,
    "postedAt" TIMESTAMP(3),
    "cancelledBy" TEXT,
    "cancelledAt" TIMESTAMP(3),
    "cancelReason" TEXT,

    CONSTRAINT "SalarySheet_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SalaryRow" (
    "id" TEXT NOT NULL,
    "sheetId" TEXT NOT NULL,
    "rowNo" INTEGER NOT NULL,
    "numberText" TEXT,
    "name" TEXT,
    "name2" TEXT,
    "courierId" TEXT,
    "net" DECIMAL(14,2),
    "netText" TEXT,
    "advance" DECIMAL(14,2),
    "cells" JSONB NOT NULL,
    "notes" JSONB NOT NULL,
    "driverId" TEXT,
    "matchedHow" TEXT,
    "matchedBy" TEXT,
    "skip" BOOLEAN NOT NULL DEFAULT false,
    "accepted" JSONB NOT NULL DEFAULT '[]',

    CONSTRAINT "SalaryRow_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SalaryLine" (
    "id" TEXT NOT NULL,
    "sheetId" TEXT NOT NULL,
    "driverId" TEXT NOT NULL,
    "net" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "already" DECIMAL(14,2),
    "take" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "pay" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "owedBefore" DECIMAL(14,2),
    "owedAfter" DECIMAL(14,2),
    "parts" JSONB NOT NULL DEFAULT '[]',
    "decided" BOOLEAN NOT NULL DEFAULT false,
    "decidedBy" TEXT,
    "decidedAt" TIMESTAMP(3),
    "note" TEXT,

    CONSTRAINT "SalaryLine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SalaryPaid" (
    "id" TEXT NOT NULL,
    "lineId" TEXT NOT NULL,
    "transactionId" TEXT NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,

    CONSTRAINT "SalaryPaid_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BackupRun" (
    "id" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "folder" TEXT NOT NULL,
    "second" TEXT,
    "secondOk" BOOLEAN,
    "ok" BOOLEAN NOT NULL,
    "rows" INTEGER NOT NULL DEFAULT 0,
    "files" INTEGER NOT NULL DEFAULT 0,
    "sizeBytes" BIGINT NOT NULL DEFAULT 0,
    "message" TEXT,
    "byHand" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "BackupRun_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ListItem_organizationId_list_key_key" ON "ListItem"("organizationId", "list", "key");

-- CreateIndex
CREATE INDEX "DriverGear_driverId_idx" ON "DriverGear"("driverId");

-- CreateIndex
CREATE UNIQUE INDEX "DriverCost_loanId_key" ON "DriverCost"("loanId");

-- CreateIndex
CREATE UNIQUE INDEX "DriverCost_cashEntryId_key" ON "DriverCost"("cashEntryId");

-- CreateIndex
CREATE INDEX "DriverCost_driverId_date_idx" ON "DriverCost"("driverId", "date");

-- CreateIndex
CREATE INDEX "DriverCost_companyId_date_idx" ON "DriverCost"("companyId", "date");

-- CreateIndex
CREATE INDEX "DriverMove_driverId_idx" ON "DriverMove"("driverId");

-- CreateIndex
CREATE INDEX "AccountUse_accountId_idx" ON "AccountUse"("accountId");

-- CreateIndex
CREATE INDEX "AccountUse_driverId_idx" ON "AccountUse"("driverId");

-- CreateIndex
CREATE INDEX "VehicleIncident_vehicleId_at_idx" ON "VehicleIncident"("vehicleId", "at");

-- CreateIndex
CREATE INDEX "IncidentPhoto_incidentId_idx" ON "IncidentPhoto"("incidentId");

-- CreateIndex
CREATE INDEX "SalarySheet_organizationId_period_idx" ON "SalarySheet"("organizationId", "period");

-- CreateIndex
CREATE INDEX "SalarySheet_companyId_period_idx" ON "SalarySheet"("companyId", "period");

-- CreateIndex
CREATE INDEX "SalaryRow_driverId_idx" ON "SalaryRow"("driverId");

-- CreateIndex
CREATE UNIQUE INDEX "SalaryRow_sheetId_rowNo_key" ON "SalaryRow"("sheetId", "rowNo");

-- CreateIndex
CREATE INDEX "SalaryLine_driverId_idx" ON "SalaryLine"("driverId");

-- CreateIndex
CREATE UNIQUE INDEX "SalaryLine_sheetId_driverId_key" ON "SalaryLine"("sheetId", "driverId");

-- CreateIndex
CREATE INDEX "SalaryPaid_lineId_idx" ON "SalaryPaid"("lineId");

-- CreateIndex
CREATE INDEX "SalaryPaid_transactionId_idx" ON "SalaryPaid"("transactionId");

-- CreateIndex
CREATE UNIQUE INDEX "Driver_number_key" ON "Driver"("number");

-- AddForeignKey
ALTER TABLE "ListItem" ADD CONSTRAINT "ListItem_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Driver" ADD CONSTRAINT "Driver_supervisorId_fkey" FOREIGN KEY ("supervisorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DriverGear" ADD CONSTRAINT "DriverGear_driverId_fkey" FOREIGN KEY ("driverId") REFERENCES "Driver"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DriverCost" ADD CONSTRAINT "DriverCost_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DriverCost" ADD CONSTRAINT "DriverCost_driverId_fkey" FOREIGN KEY ("driverId") REFERENCES "Driver"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DriverCost" ADD CONSTRAINT "DriverCost_moveId_fkey" FOREIGN KEY ("moveId") REFERENCES "DriverMove"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DriverCost" ADD CONSTRAINT "DriverCost_fileId_fkey" FOREIGN KEY ("fileId") REFERENCES "FileAsset"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DriverCost" ADD CONSTRAINT "DriverCost_agreementId_fkey" FOREIGN KEY ("agreementId") REFERENCES "FileAsset"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DriverCost" ADD CONSTRAINT "DriverCost_loanId_fkey" FOREIGN KEY ("loanId") REFERENCES "Loan"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DriverCost" ADD CONSTRAINT "DriverCost_cashEntryId_fkey" FOREIGN KEY ("cashEntryId") REFERENCES "CashEntry"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DriverMove" ADD CONSTRAINT "DriverMove_driverId_fkey" FOREIGN KEY ("driverId") REFERENCES "Driver"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AccountUse" ADD CONSTRAINT "AccountUse_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "PlatformAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AccountUse" ADD CONSTRAINT "AccountUse_driverId_fkey" FOREIGN KEY ("driverId") REFERENCES "Driver"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VehicleIncident" ADD CONSTRAINT "VehicleIncident_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VehicleIncident" ADD CONSTRAINT "VehicleIncident_assignmentId_fkey" FOREIGN KEY ("assignmentId") REFERENCES "VehicleAssignment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VehicleIncident" ADD CONSTRAINT "VehicleIncident_driverId_fkey" FOREIGN KEY ("driverId") REFERENCES "Driver"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IncidentPhoto" ADD CONSTRAINT "IncidentPhoto_incidentId_fkey" FOREIGN KEY ("incidentId") REFERENCES "VehicleIncident"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IncidentPhoto" ADD CONSTRAINT "IncidentPhoto_fileId_fkey" FOREIGN KEY ("fileId") REFERENCES "FileAsset"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DriverTransaction" ADD CONSTRAINT "DriverTransaction_salaryLineId_fkey" FOREIGN KEY ("salaryLineId") REFERENCES "SalaryLine"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalarySheet" ADD CONSTRAINT "SalarySheet_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalarySheet" ADD CONSTRAINT "SalarySheet_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalarySheet" ADD CONSTRAINT "SalarySheet_fileId_fkey" FOREIGN KEY ("fileId") REFERENCES "FileAsset"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalaryRow" ADD CONSTRAINT "SalaryRow_sheetId_fkey" FOREIGN KEY ("sheetId") REFERENCES "SalarySheet"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalaryRow" ADD CONSTRAINT "SalaryRow_driverId_fkey" FOREIGN KEY ("driverId") REFERENCES "Driver"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalaryLine" ADD CONSTRAINT "SalaryLine_sheetId_fkey" FOREIGN KEY ("sheetId") REFERENCES "SalarySheet"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalaryLine" ADD CONSTRAINT "SalaryLine_driverId_fkey" FOREIGN KEY ("driverId") REFERENCES "Driver"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalaryPaid" ADD CONSTRAINT "SalaryPaid_lineId_fkey" FOREIGN KEY ("lineId") REFERENCES "SalaryLine"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalaryPaid" ADD CONSTRAINT "SalaryPaid_transactionId_fkey" FOREIGN KEY ("transactionId") REFERENCES "DriverTransaction"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Driver Numbers start at 1001, in the order the drivers were added.
UPDATE "Driver" d SET "number" = -n.rn FROM (SELECT id, row_number() OVER (ORDER BY "createdAt", id) AS rn FROM "Driver") n WHERE n.id = d.id;
UPDATE "Driver" SET "number" = 1000 - "number";
SELECT setval(pg_get_serial_sequence('"Driver"', 'number'), GREATEST(1000, (SELECT COALESCE(MAX("number"), 1000) FROM "Driver")), true);

-- A Driver Number is for life: the database itself refuses to change one.
CREATE FUNCTION keep_driver_number() RETURNS trigger AS $$ BEGIN RAISE EXCEPTION 'A Driver Number can never change'; END $$ LANGUAGE plpgsql;
CREATE TRIGGER driver_number_is_permanent BEFORE UPDATE OF "number" ON "Driver" FOR EACH ROW WHEN (OLD."number" IS DISTINCT FROM NEW."number") EXECUTE FUNCTION keep_driver_number();

-- One salary sheet per company and month. A cancelled one does not count.
CREATE UNIQUE INDEX "SalarySheet_one_per_month" ON "SalarySheet" ("companyId", "period") WHERE "status" <> 'CANCELLED';

-- The newest known kilometres of every car.
UPDATE "Vehicle" v SET "odometerKm" = h.km, "odometerAt" = h.at FROM (
  SELECT DISTINCT ON (a."vehicleId") a."vehicleId" AS id, x."odometerKm" AS km, x."at" FROM "VehicleHandover" x JOIN "VehicleAssignment" a ON a.id = x."assignmentId" WHERE x."odometerKm" IS NOT NULL ORDER BY a."vehicleId", x."at" DESC
) h WHERE h.id = v.id;
