# vasdream-site-api

Small Node service for the vasdream.com website forms. The site posts a form here; the service checks it, saves it in PostgreSQL, and emails a notification through Resend. If the email fails the request is still saved and the visitor still sees success.

- `POST /api/forms` with JSON `{ "formType": "partner-agency" | "partner-api" | "hotel", "data": { ... } }`
- `GET /api/health` returns `{ "ok": true, "db": true|false }`
- Port **3980**, one dependency (`pg`), Node 22.

Order of work per submission: origin check, rate limit, size limit (20 KB, 413), JSON and field checks (400), honeypot, INSERT (500 if it fails), email, UPDATE of `email_sent` / `email_error`.

Honeypot: the forms send a hidden `data.hp`. If it holds anything the service answers 200 `{success:true}` and stores and sends nothing.

Visitor IPs are used only for the in-memory rate limit (header `CF-Connecting-IP` if present, else the socket address). They are never written to the database or the logs. The database keeps the cleaned form fields, a truncated user agent (300 characters) and the email result.

## Environment variables

See `.env.example`.

| Variable | Default | Meaning |
|---|---|---|
| `DATABASE_URL` | required | Service connection, as the limited app role |
| `MIGRATION_DATABASE_URL` | needed when `MIGRATE_ON_START=1` | Owner role connection, used only for migrations |
| `DB_APP_ROLE` | `vasdream_site_app` | Role the migration grants rights to |
| `MIGRATE_ON_START` | off | `1` applies pending migrations at every start |
| `PORT` / `HOST` | `3980` / `0.0.0.0` | Where it listens |
| `RESEND_API_KEY` | empty | Without it, rows are saved and `email_error` says so. Never logged |
| `MAIL_TO` | `project@vasgroup.net` | Notification recipient |
| `MAIL_FROM` | `VasDream Website <forms@vasgroup.al>` | Sender (domain must be verified in Resend) |
| `ALLOWED_ORIGINS` | `https://www.vasdream.com,https://vasdream.com` | Browser origins allowed; any other `Origin` gets 403 |
| `RATE_LIMIT_MAX` / `RATE_LIMIT_WINDOW_MINUTES` | `5` / `10` | Per client IP |
| `LOG_LEVEL` | `info` | `debug`, `info`, `warn`, `error`, `silent` |

## Run and test locally

```
npm install
npm test        # needs a local PostgreSQL; TEST_PG_ADMIN_URL=postgres://user@127.0.0.1:5432/postgres if not the default
```

The tests create a throwaway database and two roles (`vasdream_site_t_owner`, `vasdream_site_t_app`), migrate as the owner, and run the service as the limited app role, so the grants are tested too. Resend is always a mock; no email is ever sent.

## Infra steps still needed on bigdb (instructions only, nothing has been done)

Naming follows the other apps in `vasdream-infra`: service and container `vasdream-site-api`, database `vasdream_site`, owner role `vasdream_site`, app role `vasdream_site_app`, port 3980 (3500, 3600, 3700, 3720, 3800, 3900, 3950, 3960, 3970 are taken).

1. **Create the database and roles** (once, as the Postgres superuser, on `vasdream-postgres`; the init script only runs on a fresh volume, so do this by hand). Pick two strong passwords.

   ```sql
   create role vasdream_site     login password '<OWNER_PASSWORD>';
   create role vasdream_site_app login password '<APP_PASSWORD>';
   create database vasdream_site owner vasdream_site;
   revoke all on database vasdream_site from public;
   grant connect on database vasdream_site to vasdream_site_app;
   \c vasdream_site
   grant usage on schema public to vasdream_site_app;
   ```

   The owner creates the table (migration `0001`); the migration then grants the app role `select, insert` on `form_submissions` and `update` on the two columns `email_sent` and `email_error` only. It cannot delete, change the form data, or create anything.

2. **Add the passwords and key to `/root/vasdream-infra/.env`** on bigdb (never in git): `VASDREAM_SITE_DB_OWNER_PASSWORD`, `VASDREAM_SITE_DB_PASSWORD`. `RESEND_API_KEY` is already there (used by logistics and others); reuse it.

3. **Add the service to the compose file** (`docker-compose.override.yml` is where the newer services live):

   ```yaml
     vasdream-site-api:
       build: ./vasdream-site-api
       container_name: vasdream-site-api
       restart: unless-stopped
       environment:
         NODE_ENV: production
         PORT: "3980"
         DATABASE_URL: postgres://vasdream_site_app:${VASDREAM_SITE_DB_PASSWORD}@vasdream-postgres:5432/vasdream_site
         MIGRATION_DATABASE_URL: postgres://vasdream_site:${VASDREAM_SITE_DB_OWNER_PASSWORD}@vasdream-postgres:5432/vasdream_site
         DB_APP_ROLE: vasdream_site_app
         MIGRATE_ON_START: "1"
         RESEND_API_KEY: ${RESEND_API_KEY}
         MAIL_TO: project@vasgroup.net
         MAIL_FROM: VasDream Website <forms@vasgroup.al>
         ALLOWED_ORIGINS: https://www.vasdream.com,https://vasdream.com
       depends_on: [vasdream-postgres]
       networks: [wbe]
       expose: ["3980"]
   ```

   Use `expose`, not `ports`: the port must not be published on the host (see the concern about `CF-Connecting-IP` below).

4. **Public hostname `site-api.vasgroup.al`**: in the Cloudflare Zero Trust dashboard (the `vasgroup` tunnel is remotely managed, so this step is dashboard-only), add a public hostname `site-api.vasgroup.al` pointing to `http://vasdream-site-api:3980`. Same pattern as `logistics.vasgroup.al -> http://logistics:3960`. Do **not** put a Cloudflare Access application on it: visitors of vasdream.com are anonymous. No Caddy change is needed (Caddy fronts only the :8080/:8082 dashboards; the tunnel reaches the container by name on the `wbe` network).

5. **Deploy**: `./deploy.sh` from this folder after the code is committed and pushed (it rsyncs `server/` to `/root/vasdream-infra/vasdream-site-api`, builds, starts, and waits for `/api/health`). Check `https://site-api.vasgroup.al/api/health` shows `{"ok":true,"db":true}`.

6. **Switch the website on**: set `FORMS_URL` in `src/config.ts` of the site to `https://site-api.vasgroup.al/api/forms`, build and publish the site. Send one real test from vasdream.com, then check the row: `select id, form_type, email_sent, email_error from form_submissions order by id desc limit 5;`

Reading the leads: connect as the owner role or a superuser and query `form_submissions`. A backup of `vasdream_site` should be added to the nightly backup list.
