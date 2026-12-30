/**
 * Clears every table and leaves a clean platform: the subscription plans and a single
 * Super Admin login. Nothing else: no companies, employees or other data.
 *
 *   npm run db:clean -- --yes
 *
 * Then sign in as the Super Admin, register a company and create its management logins
 * (CEO, CFO, COO, CTO, HR Manager). The HR Manager then creates the employee logins.
 *
 * Super Admin login:
 *   SUPER_ADMIN_EMAIL     defaults to admin@hrmportal.dev
 *   SUPER_ADMIN_PASSWORD  if unset, a temporary password is generated and printed once;
 *                         it must be changed at first sign-in.
 *
 * Refuses to run when NODE_ENV=production, or on a database that is not on this computer
 * unless ALLOW_REMOTE_DB=true.
 */
import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client';
import { assertDisposableDatabase, connectionOptions } from '../src/shared/database/connection';
import { generateTempPassword, hashPassword, isStrongPassword, PASSWORD_RULES } from '../src/modules/identity/domain/passwords';

assertDisposableDatabase(process.env.DATABASE_URL!, 'clear every table');
if (!process.argv.includes('--yes')) {
  console.log('This deletes ALL data (companies, employees, payroll, everything).\nRe-run with:  npm run db:clean -- --yes');
  process.exit(1);
}

const prisma = new PrismaClient({ adapter: new PrismaPg(connectionOptions(process.env.DATABASE_URL!)) });

const PLANS = [
  { code: 'STARTER', name: 'Starter', monthlyPrice: 4999, maxEmployees: 50, modules: ['attendance', 'leave', 'announcements', 'meetings'], features: ['Core HR', 'Attendance', 'Leave', 'Announcements & meetings'] },
  { code: 'GROWTH', name: 'Growth', monthlyPrice: 12999, maxEmployees: 250, modules: ['attendance', 'leave', 'payroll', 'expenses', 'projects', 'tasks', 'tickets', 'announcements', 'meetings'], features: ['Everything in Starter', 'Payroll with Indian statutory compliance', 'Expenses', 'Projects, tasks & tickets'] },
  { code: 'SCALE', name: 'Scale', monthlyPrice: 29999, maxEmployees: 1000, modules: ['attendance', 'leave', 'payroll', 'expenses', 'projects', 'tasks', 'tickets', 'announcements', 'meetings'], features: ['Everything in Growth', 'Up to 1,000 employees', 'Mobile API access', 'Priority support'] },
];

async function main() {
  if (process.env.SUPER_ADMIN_PASSWORD && !isStrongPassword(process.env.SUPER_ADMIN_PASSWORD)) {
    throw new Error(`SUPER_ADMIN_PASSWORD is too weak. ${PASSWORD_RULES}`);
  }
  const tables = await prisma.$queryRaw<Array<{ tablename: string }>>`SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  await prisma.$executeRawUnsafe(`TRUNCATE ${tables.map((t) => `"${t.tablename}"`).join(', ')} RESTART IDENTITY CASCADE`);
  console.log(`Cleared ${tables.length} tables.`);

  for (const plan of PLANS) await prisma.plan.create({ data: plan });
  console.log(`Created plans: ${PLANS.map((p) => p.name).join(', ')}`);

  const email = (process.env.SUPER_ADMIN_EMAIL ?? 'admin@hrmportal.dev').trim().toLowerCase();
  const chosen = process.env.SUPER_ADMIN_PASSWORD;
  const password = chosen ?? generateTempPassword();
  await prisma.user.create({
    data: { email, passwordHash: await hashPassword(password), role: 'SUPER_ADMIN', displayName: 'Platform Administrator', mustChangePassword: !chosen },
  });

  console.log('\nSuper Admin login');
  console.log(`  E-mail:   ${email}`);
  console.log(chosen ? '  Password: (the SUPER_ADMIN_PASSWORD you set)' : `  Password: ${password}   (temporary — you will be asked to change it at first sign-in)`);
}

main()
  .catch((err) => { console.error(err); process.exitCode = 1; })
  .finally(() => prisma.$disconnect());
