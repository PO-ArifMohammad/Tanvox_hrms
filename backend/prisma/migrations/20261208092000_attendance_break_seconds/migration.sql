-- Breaks are tracked to the second so the live work timer doesn't jump when a break ends.
ALTER TABLE "AttendanceRecord" RENAME COLUMN "breakMinutes" TO "breakSeconds";
UPDATE "AttendanceRecord" SET "breakSeconds" = "breakSeconds" * 60;
