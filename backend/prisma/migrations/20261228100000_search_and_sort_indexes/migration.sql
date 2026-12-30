-- Indexes for the columns lists are searched and sorted by. Nothing is changed or removed.
-- pg_trgm lets "contains" searches use an index; it ships with PostgreSQL and Supabase.
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- CreateIndex
CREATE INDEX "AuditLog_createdAt_idx" ON "AuditLog"("createdAt");

-- CreateIndex
CREATE INDEX "AuditLog_action_idx" ON "AuditLog" USING GIN ("action" gin_trgm_ops);

-- CreateIndex
CREATE INDEX "AuditLog_summary_idx" ON "AuditLog" USING GIN ("summary" gin_trgm_ops);

-- CreateIndex
CREATE INDEX "AuditLog_actorName_idx" ON "AuditLog" USING GIN ("actorName" gin_trgm_ops);

-- CreateIndex
CREATE INDEX "Company_createdAt_idx" ON "Company"("createdAt");

-- CreateIndex
CREATE INDEX "Company_name_idx" ON "Company" USING GIN ("name" gin_trgm_ops);

-- CreateIndex
CREATE INDEX "Company_code_idx" ON "Company" USING GIN ("code" gin_trgm_ops);

-- CreateIndex
CREATE INDEX "Employee_companyId_firstName_lastName_idx" ON "Employee"("companyId", "firstName", "lastName");

-- CreateIndex
CREATE INDEX "Employee_companyId_joinedOn_idx" ON "Employee"("companyId", "joinedOn");

-- CreateIndex
CREATE INDEX "Employee_firstName_idx" ON "Employee" USING GIN ("firstName" gin_trgm_ops);

-- CreateIndex
CREATE INDEX "Employee_lastName_idx" ON "Employee" USING GIN ("lastName" gin_trgm_ops);

-- CreateIndex
CREATE INDEX "Employee_code_idx" ON "Employee" USING GIN ("code" gin_trgm_ops);

-- CreateIndex
CREATE INDEX "Employee_email_idx" ON "Employee" USING GIN ("email" gin_trgm_ops);

-- CreateIndex
CREATE INDEX "ExpenseClaim_companyId_createdAt_idx" ON "ExpenseClaim"("companyId", "createdAt");

-- CreateIndex
CREATE INDEX "ExpenseClaim_code_idx" ON "ExpenseClaim" USING GIN ("code" gin_trgm_ops);

-- CreateIndex
CREATE INDEX "ExpenseClaim_description_idx" ON "ExpenseClaim" USING GIN ("description" gin_trgm_ops);

-- CreateIndex
CREATE INDEX "LeaveRequest_companyId_createdAt_idx" ON "LeaveRequest"("companyId", "createdAt");

-- CreateIndex
CREATE INDEX "Task_companyId_dueDate_idx" ON "Task"("companyId", "dueDate");

-- CreateIndex
CREATE INDEX "Ticket_companyId_createdAt_idx" ON "Ticket"("companyId", "createdAt");

-- CreateIndex
CREATE INDEX "Ticket_title_idx" ON "Ticket" USING GIN ("title" gin_trgm_ops);

-- CreateIndex
CREATE INDEX "Ticket_code_idx" ON "Ticket" USING GIN ("code" gin_trgm_ops);

