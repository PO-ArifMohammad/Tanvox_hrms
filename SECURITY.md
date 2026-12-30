# Security

## Reporting a problem

Tell the project owner privately. Do not open a public issue, and do not include real employee data.

## What protects the portal

| Risk | Protection | Where |
| --- | --- | --- |
| Forged sign-ins | The API refuses to start without a private signing key of 32+ characters; only HS256 tokens are accepted; tokens last 15 minutes | `shared/config/env.ts`, `shared/shared.module.ts` |
| Stolen sessions | Refresh token in an httpOnly, SameSite=Strict cookie (Secure over https), stored hashed, usable once; a second use ends the session everywhere | `identity/application/token.service.ts` |
| Password guessing | Lock for 15 minutes after 5 wrong tries, limits per address, common passwords refused, bcrypt with 12 rounds | `identity/` |
| Finding out who has an account | "Forgot password" always answers the same; an unknown e-mail takes as long as a wrong password. A locked account does say so | `identity/application/auth.service.ts` |
| Mailbox flooding | At most 3 reset mails per account in 30 minutes | `identity/application/auth.service.ts` |
| One company seeing another | Every query is limited to the signed-in person's company by the database layer | `shared/database/tenant-scope.extension.ts` |
| Staff doing more than their role allows | Permission and plan checks on routes, ownership checks in services | `shared/auth/` |
| Listening in on the database link | Encrypted, and the server's certificate is checked | `shared/database/connection.ts` |
| Harmful uploads | Size, name and real content must agree; stored under a random name; always sent back as a download | `shared/storage/` |
| Spreadsheet formulas in exports | Risky cells are made plain text | `shared/utils/csv.ts` |
| Script injection and framing | React escapes text; the site sends a strict Content-Security-Policy | `frontend/vite.config.js` |
| Reading the database through Supabase's public API | Row level security on every table; the public roles have no rights | `prisma/migrations/*_lock_down_public_access` |
| Unencrypted traffic | In production the API refuses http addresses; browsers are told to use https only | `shared/config/env.ts`, `frontend/vite.config.js` |
| Losing data | Daily copy of every table and upload, kept 30 days | `backend/scripts/backup-db.ts` |
| SQL injection | Prisma, and tagged templates for hand-written SQL | |
| Secrets in the log | Mail text is not logged unless `MAIL_LOG_BODY=true` | `shared/mail/mail.service.ts` |
| Copies of personal data in caches | API answers are marked `no-store` | `main.ts` |
| Wiping real data by mistake | The clean script refuses a database on another computer | `shared/database/connection.ts` |

## Backups

`npm run db:backup` writes to `hrm-portal-backups`, next to the project folder. On the owner's PC a
Windows scheduled task, "HRM Portal daily backup", runs it at 13:00. A backup holds personal data
and password hashes: keep a private copy on another device. To restore into a new, empty database:
`npm run db:deploy`, then `npm run db:restore -- <backup folder>`.

A new table needs `ALTER TABLE "Name" ENABLE ROW LEVEL SECURITY;` in its migration.

## Before putting it on the internet

1. Serve the website and the API over https, and set `NODE_ENV=production`, `APP_URL` and `CORS_ORIGINS` to the https address.
2. Give the server its own `JWT_ACCESS_SECRET`. Never reuse one, and never commit `.env`.
3. Keep the API behind the proxy: `HOST` as private as the hosting allows, `TRUST_PROXY` equal to the number of proxies.
4. Send the headers from `frontend/vite.config.js` from the server that hosts `frontend/dist`. `vite preview` is not a public web server.
5. Set up SMTP, so password resets reach people.
6. Leave `API_DOCS`, `MAIL_LOG_BODY` and `THROTTLE_DISABLED` off.
7. Run `npm audit` in both folders regularly.

## Known limits

- Aadhaar, PAN and bank details are shown only to permitted roles, but are not separately encrypted inside the database. Protect database access and backups.
- There is no second sign-in step (one-time code).
- Uploads are not scanned for viruses.
- Request limits and PIN lockouts live in the API process: with several processes, move them to something shared.
