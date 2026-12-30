-- Indexes for the look-ups the portal makes most often. Nothing is changed or removed.
CREATE INDEX "PasswordResetToken_userId_idx" ON "PasswordResetToken"("userId");
CREATE INDEX "Notification_userId_createdAt_idx" ON "Notification"("userId", "createdAt");
CREATE INDEX "Employee_departmentId_idx" ON "Employee"("departmentId");
CREATE INDEX "RegularizationRequest_employeeId_idx" ON "RegularizationRequest"("employeeId");
CREATE INDEX "LeaveRequest_managerId_idx" ON "LeaveRequest"("managerId");
CREATE INDEX "ExpenseClaim_employeeId_idx" ON "ExpenseClaim"("employeeId");
CREATE INDEX "ExpenseClaim_payslipId_idx" ON "ExpenseClaim"("payslipId");
CREATE INDEX "Project_leadId_idx" ON "Project"("leadId");
CREATE INDEX "ProjectMember_employeeId_idx" ON "ProjectMember"("employeeId");
CREATE INDEX "Task_projectId_idx" ON "Task"("projectId");
CREATE INDEX "TaskComment_taskId_idx" ON "TaskComment"("taskId");
CREATE INDEX "Ticket_raisedById_idx" ON "Ticket"("raisedById");
CREATE INDEX "Ticket_assigneeId_idx" ON "Ticket"("assigneeId");
CREATE INDEX "Ticket_testerId_idx" ON "Ticket"("testerId");
CREATE INDEX "TicketActivity_ticketId_idx" ON "TicketActivity"("ticketId");
CREATE INDEX "Meeting_hostId_idx" ON "Meeting"("hostId");
CREATE INDEX "MeetingParticipant_employeeId_idx" ON "MeetingParticipant"("employeeId");
