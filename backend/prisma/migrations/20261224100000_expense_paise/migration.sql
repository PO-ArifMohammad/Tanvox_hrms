-- Expense claims keep paise (e.g. 249.50). Existing whole-rupee amounts keep their value.
ALTER TABLE "ExpenseClaim" ALTER COLUMN "amount" SET DATA TYPE DECIMAL(10,2);
