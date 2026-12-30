-- Split the combined leadership roles into individual ones.
-- Existing CEO/CFO accounts become CEO and CTO/PM/Lead accounts become CTO;
-- reassign individuals from the Employees screen as needed.
CREATE TYPE "Role_new" AS ENUM (
  'SUPER_ADMIN', 'CEO', 'CFO', 'COO', 'CTO', 'PROJECT_MANAGER', 'TEAM_LEAD', 'PRODUCTION_OFFICER', 'HR_MANAGER', 'EMPLOYEE'
);

ALTER TABLE "User" ALTER COLUMN "role" TYPE "Role_new" USING (
  CASE "role"::text
    WHEN 'CEO_CFO' THEN 'CEO'
    WHEN 'CTO_PM' THEN 'CTO'
    ELSE "role"::text
  END
)::"Role_new";

DROP TYPE "Role";
ALTER TYPE "Role_new" RENAME TO "Role";
