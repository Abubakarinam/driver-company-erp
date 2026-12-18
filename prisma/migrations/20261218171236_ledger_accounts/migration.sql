-- CreateEnum
CREATE TYPE "LedgerAccount" AS ENUM ('CURRENT', 'LOAN');

-- AlterTable
ALTER TABLE "DriverTransaction" ADD COLUMN     "account" "LedgerAccount" NOT NULL DEFAULT 'CURRENT';
