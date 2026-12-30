-- HRM Portal change requirements (10 Dec 2026)

-- Shifts and Aadhaar on employees
CREATE TYPE "Shift" AS ENUM ('GENERAL', 'A', 'B', 'NIGHT');
ALTER TABLE "Employee" ADD COLUMN "shift" "Shift" NOT NULL DEFAULT 'GENERAL';
ALTER TABLE "Employee" ADD COLUMN "aadhaar" TEXT;

-- Financial year start month (April by default)
ALTER TABLE "Company" ADD COLUMN "fyStartMonth" INTEGER NOT NULL DEFAULT 4;

-- Per-person granted permissions (e.g. announcement posting)
ALTER TABLE "User" ADD COLUMN "extraPermissions" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- Project PIN and private (self) tasks
ALTER TABLE "Project" ADD COLUMN "pinHash" TEXT;
ALTER TABLE "Task" ADD COLUMN "isPrivate" BOOLEAN NOT NULL DEFAULT false;

-- Ticket tester
ALTER TABLE "Ticket" ADD COLUMN "testerId" TEXT;
ALTER TABLE "Ticket" ADD CONSTRAINT "Ticket_testerId_fkey" FOREIGN KEY ("testerId") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Leave balances move from calendar years to half-year periods (YYYYMM of the period's first month).
-- Existing yearly rows become the first half of that calendar year.
ALTER TABLE "LeaveBalance" RENAME COLUMN "year" TO "period";
UPDATE "LeaveBalance" SET "period" = "period" * 100 + 1;
ALTER INDEX "LeaveBalance_employeeId_leaveTypeId_year_key" RENAME TO "LeaveBalance_employeeId_leaveTypeId_period_key";
ALTER INDEX "LeaveBalance_companyId_year_idx" RENAME TO "LeaveBalance_companyId_period_idx";

CREATE TABLE "LeaveAllocation" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "leaveTypeId" TEXT NOT NULL,
    "period" INTEGER NOT NULL,
    "days" DOUBLE PRECISION NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "LeaveAllocation_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "LeaveAllocation_leaveTypeId_period_key" ON "LeaveAllocation"("leaveTypeId", "period");
CREATE INDEX "LeaveAllocation_companyId_period_idx" ON "LeaveAllocation"("companyId", "period");
ALTER TABLE "LeaveAllocation" ADD CONSTRAINT "LeaveAllocation_leaveTypeId_fkey" FOREIGN KEY ("leaveTypeId") REFERENCES "LeaveType"("id") ON DELETE CASCADE ON UPDATE CASCADE;
