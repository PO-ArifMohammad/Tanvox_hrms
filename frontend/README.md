# HRM Portal — Frontend

React 19 + Vite single-page app for the multi-company HRM portal. All data comes from the
NestJS API in [`../backend`](../backend/README.md).

## Running it

```bash
# 1. start the API first (see backend/README.md) — it listens on :4000
npm install
npm run dev       # http://localhost:5173, /api is proxied to http://localhost:4000
npm run build     # production build into dist/
npm run lint
```

Set `VITE_API_PROXY` to point the dev proxy somewhere else. In production, serve `dist/`
and the API from the same origin (or reverse-proxy `/api`), because the refresh-token
cookie is `SameSite=Strict` and scoped to `/api/auth`.

## Structure

```
src/
  app/          App routes (lazy-loaded) and NAV_ITEMS
  auth/         AuthProvider (session, nav, can()), permission constants mirrored from the API
  lib/          api client (token refresh, downloads), formatters, enum labels, shared queries
  components/   layout (Sidebar, Topbar, AppLayout), DataTable, Charts, StatusStamp
    ui/         Modal, Tabs, Field, Button, Select, Pagination, ConfirmDialog, toasts, states
  features/     one folder per area — pages plus their own modals and CSS
    auth  account  dashboard  attendance  leave  employees  payroll  expenses
    projects  tasks  tickets  announcements  meetings  settings  platform
```

### Conventions

- **Server state** uses TanStack Query. Query keys start with the feature name
  (`['leave', …]`, `['payroll', …]`), so a mutation invalidates its whole area.
- **Access**: the API returns the screens each user may see (`nav`) and their permissions.
  Routes are guarded by `nav`, and buttons by `can(P.…)`. The API enforces every rule
  again, so the UI checks only control what is shown.
- **Access token** is held in memory only. A 401 triggers one silent refresh (shared
  across concurrent requests) and then a retry.
- **Money** is in integer rupees. **Calendar dates** come back as `YYYY-MM-DD` (UTC midnight)
  and are formatted in UTC so they never shift a day.
- Deep links open records directly: `/tasks?task=…`, `/tickets?ticket=…`,
  `/employees?open=…`, `/projects?open=…`, `/companies?open=…`, `/leave?tab=approvals`.
  Notifications and global search use these links.
