# HRM Portal

A multi-company HR management system: attendance, leave, Indian-statutory payroll (PF, ESI,
PT, TDS under both tax regimes), expenses, projects, tasks, helpdesk, announcements and
meetings. It has eleven fixed roles: Super Admin, CEO, CFO, COO, CTO, Project Manager, Project Lead, Team Lead,
Production Officer, HR Manager and Employee.

| Folder | Stack |
| --- | --- |
| [`backend/`](backend/README.md) | NestJS 12 · PostgreSQL · Prisma 7 — a modular monolith |
| [`frontend/`](frontend/README.md) | React 19 · Vite · TanStack Query |

## Quick start for testers (Windows)

Install Node.js 24 LTS, double-click `setup.cmd` once, then `start.cmd`. It uses its own database
on your computer. See `TESTING.md` for what to test.

## Run locally

```bash
cd backend
npm install
cp .env.example .env      # then set JWT_ACCESS_SECRET, as the file explains
npm run db:local          # embedded PostgreSQL on :54329 (keep running)
npm run db:deploy
npm run db:clean -- --yes # first time only: creates the plans and a Super Admin login
npm run start:dev         # API on :4000; API_DOCS=true adds Swagger at /api/docs

cd ../frontend
npm install
npm run dev               # http://localhost:5173
```

### Who creates which login

| Signed in as | Creates logins for |
| --- | --- |
| Super Admin | the company and its CEO |
| CEO | CFO, COO, CTO, CIO |
| COO | HR Manager |
| HR Manager | Project Manager, Project Lead, Team Lead, BDM, BDE, Marketing, Digital Marketing, Sales, Production Officer, Employee |

Whoever creates a kind of login can also reset its password and is the only one who can move
people into or out of that role. The Designation list has an "Other" option for adding a new
designation while creating a login.

`npm run db:clean -- --yes` erases everything except the plans and a Super Admin login, and prints the Super Admin's temporary password.
Set `SUPER_ADMIN_EMAIL` / `SUPER_ADMIN_PASSWORD` to choose them yourself.

## Security

Protections, the checklist before going online and how to report a problem: [`SECURITY.md`](SECURITY.md).

## Reusable building blocks

Use these before writing something new.

| Need | Use |
| --- | --- |
| Group, index, add up or count a list | `backend/src/shared/utils/collections.ts` |
| Remember data that is read often | `TtlCache` in `backend/src/shared/utils/ttl-cache.ts`; the company record comes from `CompanyDirectory` |
| "Not found" answer | `orNotFound(record, 'Employee')` |
| Work that must not delay the user (e-mail) | `BackgroundQueue` |
| Something on the dashboard | one row in `DashboardService.widgets()` |
| A save button in the website | `useSave(request, { refresh, message, onDone })` in `frontend/src/lib/use-save.js` |

Rules live in each module's `domain/` folder as plain functions with unit tests. Settings, Leave, Attendance, Companies and the employee window have one file per tab or dialog.

Caches live inside the one API process: company-wide dashboard figures can be up to 20 seconds old, and access rights up to 30. Before running several API processes, move these caches, the request limits and the scheduled jobs to something they share (for example Redis).

Speed depends mostly on the distance to the database. Host the API in the same region as the database.
