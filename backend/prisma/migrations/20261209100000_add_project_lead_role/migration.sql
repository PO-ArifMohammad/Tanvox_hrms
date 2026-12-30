-- Add the Project Lead role, ranked between Project Manager and Team Lead.
ALTER TYPE "Role" ADD VALUE 'PROJECT_LEAD' AFTER 'PROJECT_MANAGER';
