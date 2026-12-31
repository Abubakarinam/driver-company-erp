-- CreateEnum
CREATE TYPE "HandoverKind" AS ENUM ('GIVEN', 'CHECK', 'RETURNED');

-- CreateEnum
CREATE TYPE "VehicleCondition" AS ENUM ('GOOD', 'MINOR', 'DAMAGED');

-- CreateEnum
CREATE TYPE "CashBoxStatus" AS ENUM ('OPEN', 'COUNTED', 'CLOSED');

-- CreateEnum
CREATE TYPE "CashHandoverStatus" AS ENUM ('REQUESTED', 'PENDING', 'CONFIRMED', 'REJECTED', 'DECLINED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "CashEntryKind" AS ENUM ('DRIVER_BORROWED', 'DRIVER_SALARY', 'DRIVER_REPAID', 'OFFICE', 'VEHICLE', 'DIFFERENCE', 'RETURNED', 'REVERSAL');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "UserRole" ADD VALUE 'MANAGER';
ALTER TYPE "UserRole" ADD VALUE 'DOCUMENTS';

-- AlterTable
ALTER TABLE "DriverDocument" ADD COLUMN     "backFileId" TEXT,
ADD COLUMN     "replacedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Organization" ADD COLUMN     "brand" TEXT NOT NULL DEFAULT 'cobalt',
ADD COLUMN     "logoFileId" TEXT;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "customRights" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "failedLogins" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "lastSeenAt" TIMESTAMP(3),
ADD COLUMN     "lockedUntil" TIMESTAMP(3),
ADD COLUMN     "phone" TEXT,
ADD COLUMN     "photoFileId" TEXT,
ADD COLUMN     "rights" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- AlterTable
ALTER TABLE "Vehicle" ADD COLUMN     "bodyType" TEXT NOT NULL DEFAULT 'SEDAN';

-- AlterTable
ALTER TABLE "VehicleExpense" ADD COLUMN     "voidReason" TEXT,
ADD COLUMN     "voidedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "FileContent" (
    "storageKey" TEXT NOT NULL,
    "bytes" BYTEA NOT NULL,

    CONSTRAINT "FileContent_pkey" PRIMARY KEY ("storageKey")
);

-- CreateTable
CREATE TABLE "VehicleHandover" (
    "id" TEXT NOT NULL,
    "assignmentId" TEXT NOT NULL,
    "kind" "HandoverKind" NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "condition" "VehicleCondition" NOT NULL DEFAULT 'GOOD',
    "odometerKm" INTEGER,
    "note" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "VehicleHandover_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HandoverPhoto" (
    "id" TEXT NOT NULL,
    "handoverId" TEXT NOT NULL,
    "fileId" TEXT NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "HandoverPhoto_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CashBox" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "holderId" TEXT NOT NULL,
    "period" TEXT NOT NULL,
    "status" "CashBoxStatus" NOT NULL DEFAULT 'OPEN',
    "countedAmount" DECIMAL(14,2),
    "countNotes" JSONB,
    "countComment" TEXT,
    "countedAt" TIMESTAMP(3),
    "difference" DECIMAL(14,2),
    "leftover" TEXT,
    "closedAt" TIMESTAMP(3),
    "closedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CashBox_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CashHandover" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "boxId" TEXT NOT NULL,
    "fromUserId" TEXT,
    "toUserId" TEXT NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "method" "PaymentMethod" NOT NULL DEFAULT 'CASH',
    "date" DATE NOT NULL,
    "note" TEXT,
    "status" "CashHandoverStatus" NOT NULL DEFAULT 'PENDING',
    "answeredAt" TIMESTAMP(3),
    "answerNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CashHandover_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CashEntry" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "boxId" TEXT NOT NULL,
    "kind" "CashEntryKind" NOT NULL,
    "category" TEXT,
    "amount" DECIMAL(14,2) NOT NULL,
    "date" DATE NOT NULL,
    "description" TEXT,
    "driverId" TEXT,
    "vehicleId" TEXT,
    "fileId" TEXT,
    "transactionId" TEXT,
    "vehicleExpenseId" TEXT,
    "reversesId" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CashEntry_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "VehicleHandover_assignmentId_at_idx" ON "VehicleHandover"("assignmentId", "at");

-- CreateIndex
CREATE INDEX "HandoverPhoto_handoverId_idx" ON "HandoverPhoto"("handoverId");

-- CreateIndex
CREATE INDEX "CashBox_organizationId_period_idx" ON "CashBox"("organizationId", "period");

-- CreateIndex
CREATE UNIQUE INDEX "CashBox_holderId_period_key" ON "CashBox"("holderId", "period");

-- CreateIndex
CREATE INDEX "CashHandover_boxId_status_idx" ON "CashHandover"("boxId", "status");

-- CreateIndex
CREATE INDEX "CashHandover_toUserId_status_idx" ON "CashHandover"("toUserId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "CashEntry_transactionId_key" ON "CashEntry"("transactionId");

-- CreateIndex
CREATE UNIQUE INDEX "CashEntry_vehicleExpenseId_key" ON "CashEntry"("vehicleExpenseId");

-- CreateIndex
CREATE UNIQUE INDEX "CashEntry_reversesId_key" ON "CashEntry"("reversesId");

-- CreateIndex
CREATE INDEX "CashEntry_boxId_date_idx" ON "CashEntry"("boxId", "date");

-- CreateIndex
CREATE INDEX "CashEntry_driverId_idx" ON "CashEntry"("driverId");

-- CreateIndex
CREATE UNIQUE INDEX "User_phone_key" ON "User"("phone");

-- AddForeignKey
ALTER TABLE "DriverDocument" ADD CONSTRAINT "DriverDocument_backFileId_fkey" FOREIGN KEY ("backFileId") REFERENCES "FileAsset"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VehicleHandover" ADD CONSTRAINT "VehicleHandover_assignmentId_fkey" FOREIGN KEY ("assignmentId") REFERENCES "VehicleAssignment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VehicleHandover" ADD CONSTRAINT "VehicleHandover_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HandoverPhoto" ADD CONSTRAINT "HandoverPhoto_handoverId_fkey" FOREIGN KEY ("handoverId") REFERENCES "VehicleHandover"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HandoverPhoto" ADD CONSTRAINT "HandoverPhoto_fileId_fkey" FOREIGN KEY ("fileId") REFERENCES "FileAsset"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CashBox" ADD CONSTRAINT "CashBox_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CashBox" ADD CONSTRAINT "CashBox_holderId_fkey" FOREIGN KEY ("holderId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CashBox" ADD CONSTRAINT "CashBox_closedById_fkey" FOREIGN KEY ("closedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CashHandover" ADD CONSTRAINT "CashHandover_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CashHandover" ADD CONSTRAINT "CashHandover_boxId_fkey" FOREIGN KEY ("boxId") REFERENCES "CashBox"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CashHandover" ADD CONSTRAINT "CashHandover_fromUserId_fkey" FOREIGN KEY ("fromUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CashHandover" ADD CONSTRAINT "CashHandover_toUserId_fkey" FOREIGN KEY ("toUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CashEntry" ADD CONSTRAINT "CashEntry_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CashEntry" ADD CONSTRAINT "CashEntry_boxId_fkey" FOREIGN KEY ("boxId") REFERENCES "CashBox"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CashEntry" ADD CONSTRAINT "CashEntry_driverId_fkey" FOREIGN KEY ("driverId") REFERENCES "Driver"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CashEntry" ADD CONSTRAINT "CashEntry_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "Vehicle"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CashEntry" ADD CONSTRAINT "CashEntry_fileId_fkey" FOREIGN KEY ("fileId") REFERENCES "FileAsset"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CashEntry" ADD CONSTRAINT "CashEntry_transactionId_fkey" FOREIGN KEY ("transactionId") REFERENCES "DriverTransaction"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CashEntry" ADD CONSTRAINT "CashEntry_vehicleExpenseId_fkey" FOREIGN KEY ("vehicleExpenseId") REFERENCES "VehicleExpense"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CashEntry" ADD CONSTRAINT "CashEntry_reversesId_fkey" FOREIGN KEY ("reversesId") REFERENCES "CashEntry"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CashEntry" ADD CONSTRAINT "CashEntry_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

