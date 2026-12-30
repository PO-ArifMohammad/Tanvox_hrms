-- AlterTable
ALTER TABLE "AttendanceRecord" ADD COLUMN     "breakCount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "breakMinutes" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "breakStartedAt" TIMESTAMP(3);
