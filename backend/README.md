# HRM Portal — Backend

NestJS 12 · PostgreSQL · Prisma 7 · TypeScript — a **modular monolith** serving a multi-tenant HRM SaaS
(attendance, leave, Indian payroll, expenses, projects, tasks, tickets, announcements, meetings).

## Quick start (no Docker or PostgreSQL install needed)

```bash
cd backend
cp .env.example .env          # then set JWT_ACCESS_SECRET, as the file explains
npm install                   # also generates the Prisma client
npm run db:local              # terminal 1 — portable PostgreSQL on :54329, data in .pgdata/
npm run db:deploy             # apply migrations
npm run db:clean -- --yes     # first time only: the plans and a Super Admin login (prints its password)
npm run start:dev             # terminal 2 — API on http://localhost:4000/api, Swagger at /api/docs
```

Using your own PostgreSQL instead? Point `DATABASE_URL` at it and skip `db:local`.

Each role's permissions are defined in one table, `ROLE_PERMISSIONS` in `src/shared/auth/permissions.ts`.
The Super Admin can see the full matrix under *Roles & permissions*.

## Scripts

| Script | Purpose |
|---|---|
| `start:dev` / `build` / `start:prod` | Run in watch mode / compile / run compiled |
| `db:local` | Embedded PostgreSQL for development |
| `db:migrate` / `db:deploy` | Create a migration (dev) / apply migrations (CI, prod) |
| `typecheck` | Type-check source, scripts and tests |
| `test` | Unit tests (payroll statutory rules, leave policy, LOP…) + architecture rules |

## Architecture

```
src/
  main.ts, app.module.ts        composition root
  shared/                       shared kernel — no feature logic, never imports modules
    auth/                       JWT guard, permission guard, permission catalogue, nav, plan modules
    context/                    request context (actor, tenant) via CLS
    database/                   PrismaService + tenant-scoping extension
    errors/ http/ mail/ metrics/ sequences/ storage/ utils/
  modules/<name>/
    api/                        controllers + DTOs (HTTP only)
    application/                services, facades, event listeners
    domain/                     pure business rules — no NestJS, no database
    events.ts                   events this module publishes
    <name>.module.ts
    index.ts                    the ONLY entry point other modules may import
```

**Modules:** audit · identity · platform · organization · employees · leave · attendance · expenses ·
payroll · projects · tasks · tickets · announcements · meetings · notifications · onboarding · reporting

**Rules** (enforced by `test/architecture.spec.ts`):

1. Cross-module imports go through `index.ts` only.
2. Synchronous needs use another module's exported **facade**; side effects use **domain events**
   (`@nestjs/event-emitter`). Notifications, for example, only listen — no module calls it.
3. A module writes only its own tables. Read-only joins across modules are allowed;
   `reporting` is the designated cross-module read model.
4. `domain/` is framework-free and unit-tested in isolation.

Dependency direction: `identity → platform → organization → employees → leave/attendance → expenses → payroll`;
work and communication modules depend on employees; `onboarding` orchestrates company registration;
`reporting` and `notifications` sit on top.

### Multi-tenancy

Every tenant table carries `companyId`. A Prisma client extension (`shared/database/tenant-scope.extension.ts`)
injects the signed-in user's `companyId` into every query on `PrismaService.db`, so a missed filter cannot leak data.
`PrismaService.unscoped` is reserved for the platform, background jobs and auth.

### Security

- Short-lived JWT access tokens (15 min) + rotating refresh tokens in an httpOnly, `SameSite=Strict` cookie,
  stored hashed, with reuse detection that revokes the whole token family.
- bcrypt password hashing, strong-password policy, forced change of temporary passwords,
  lockout after 5 failed logins, rate limiting, Helmet, strict DTO validation (unknown fields rejected).
- Role permissions + plan-module gating on every route; sensitive employee fields (bank, PAN, salary)
  only returned to permitted roles; payroll maker-checker (the processor cannot approve).
- Audit log for sensitive actions; CSV exports guarded against formula injection; uploads checked by size, name and real content.
- The full list and the checklist before going online are in [`SECURITY.md`](../SECURITY.md).

### Indian payroll

Implemented in `modules/payroll/domain` with unit tests:

- **Income tax:** new regime (FY 2025-26 slabs, ₹75k standard deduction, 87A rebate up to ₹12L with marginal relief)
  and old regime (80C/80D/HRA/home-loan), surcharge, 4% cess. TDS = (projected annual tax − TDS so far) ÷ months left.
- **PF** 12% (optionally on the ₹15,000 ceiling) with the EPS/EPF employer split; **ESI** 0.75% / 3.25% up to ₹21,000 gross;
  **Professional Tax** by state (KA, MH, TN, TS, AP, WB, GJ, MP, OD, AS, KL).
- Loss of pay from joining/exit dates, unpaid leave and unmarked absences.
- HR sets salaries but never their own; the CEO or CFO sets the salary of an HR Manager.
- Expense claims keep paise. Each payslip rounds the reimbursement total to the rupee.

### People and access rules

- Whoever creates a kind of login (HR for staff, COO for HR, CEO for the other leaders) also changes its
  role and email, deactivates it and records its exit.
- An exit keeps the login until the last working day has passed; an hourly job then closes it.
- A temporary password only allows choosing a new one. Every other call returns 403 `PASSWORD_CHANGE_REQUIRED`.
- Tanvox Technologies (`noSubscription`) owns the platform: every module, no employee limit, no trial and no fee.
  Every other company needs a plan. The mark is set by migration only, never from the portal.
- A trial company keeps working for 7 days after its end date, then its users are blocked until it is activated.
- General Shift follows the working hours in Settings; the other shifts have fixed times.
- Someone on half-day leave can check in; the day counts as a half day.
- A department's announcements are read by that department, HR, CEO, CFO and COO.
- Only people on a project (or who oversee all projects) can change it. The PIN only shows its tasks.
- Run lifecycle: Draft → Processed (HR) → Approved (CEO or CFO) → Disbursed; payslip PDFs, bank transfer file,
  salary register and PF ECR exports.

Statutory rates change — review `modules/payroll/domain/statutory/*` against current notifications each financial year.

## Configuration

See `.env.example`. Without `SMTP_HOST`, e-mails (welcome, password reset, approvals) are not sent; the log notes the address and subject.
Set `MAIL_LOG_BODY=true` on your own computer to see their text.
Redis is not required: events are in-process and scheduled jobs use `@nestjs/schedule`.
