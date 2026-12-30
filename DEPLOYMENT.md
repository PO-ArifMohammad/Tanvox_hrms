# Deploying HRM Portal

Two parts: `backend/` (a long-running Node API) and `frontend/` (static files after building).
Use Node 24 LTS or newer. Run one API process only: caches, request limits and scheduled jobs
live inside it, so it does not suit serverless hosting.

## 1. API

Set these as environment variables on the server (all options: `backend/.env.example`).
No `.env` file or secret is included in this package.

| Variable | Value |
| --- | --- |
| `NODE_ENV` | `production` |
| `DATABASE_URL` | PostgreSQL / Supabase connection string (write `@` inside the password as `%40`) |
| `JWT_ACCESS_SECRET` | a new random value of 32+ characters |
| `APP_URL`, `CORS_ORIGINS` | the website's https address |
| `HOST` | `0.0.0.0` in a container or behind a hosted proxy, otherwise `localhost` |
| `TRUST_PROXY` | number of proxies in front of the API |
| `STORAGE_DIR` | a **persistent** folder for uploaded files |
| `SMTP_*`, `MAIL_FROM` | needed for password-reset e-mails |

```bash
cd backend
npm ci
npm run build
npm run db:deploy     # applies pending database changes; back up the database first
npm run start:prod    # listens on PORT (4000); health check: /api/health
```

The database user must be allowed to create the `pg_trgm` extension (Supabase and standard
PostgreSQL allow it).

Never run `db:clean` on a database that holds real records: it erases them. A brand-new, empty
database needs it once, to create the plans and the first Super Admin login.

## 2. Website

```bash
cd frontend
npm ci
npm run build         # output: frontend/dist
```

Serve `dist/` over https and forward `/api` to the API **on the same address** (the sign-in
cookie requires it). Also send the security headers listed in `frontend/vite.config.js`.
An nginx outline:

```nginx
root /srv/hrm/frontend/dist;
location /api/    { proxy_pass http://127.0.0.1:4000; proxy_set_header Host $host; proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for; proxy_set_header X-Forwarded-Proto $scheme; }
location /assets/ { expires 1y; }                      # file names change on every build
location /        { try_files $uri /index.html; add_header Cache-Control "no-cache"; }
# add_header lines for the security headers go in every location that sets a header of its own
```

Then work through the checklist in [`SECURITY.md`](SECURITY.md).
