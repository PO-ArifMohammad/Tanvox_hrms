-- Tanvox Technologies owns the platform and needs no subscription. Every other company does.
ALTER TABLE "Company" ADD COLUMN "noSubscription" BOOLEAN NOT NULL DEFAULT false;

UPDATE "Company"
SET "noSubscription" = true, "status" = 'ACTIVE', "trialEndsAt" = NULL
WHERE "code" = 'CO-0001' AND lower(trim("name")) = 'tanvox technologies';

UPDATE "SubscriptionHistory" SET "endedAt" = now()
WHERE "endedAt" IS NULL AND "companyId" IN (SELECT "id" FROM "Company" WHERE "noSubscription");
