# vasdream-site-api

Small Node service for the vasdream.com website forms. The site posts a form here; the service checks it, saves it in PostgreSQL, and emails a notification through Resend. If the email fails the request is still saved and the visitor still sees success; a retry job resends failed emails a few minutes later.

- `POST /api/forms` with JSON `{ "formType": "partner-agency" | "partner-api" | "hotel", "data": { ... } }`
- `GET /api/health` returns `{ "ok": true, "db": true, "build": "<commit sha>" }`, or status 503 with `ok:false, db:false` when the database does not answer (the Docker healthcheck fails then)
- Port **3980**, one dependency (`pg`), Node 22.

Order of work per submission: origin check, loose flood cap, size limit (20 KB, 413), JSON and field checks (400), honeypot, rate limit (only valid submissions use the budget, so typos do not), INSERT (500 if it fails), email, UPDATE of `email_sent` / `email_error` / `attempts`. Text fields are stripped of control characters and cut at 5000 characters without splitting an emoji.

Email retry: every `MAIL_RETRY_INTERVAL_MINUTES` (5) the service resends rows with `email_sent=false`, older than 1 minute, with fewer than `MAIL_RETRY_MAX_ATTEMPTS` (5) tries in total. In production the service refuses to start without `RESEND_API_KEY`.

Honeypot: the forms send a hidden `data.hp`. If it holds anything the service answers 200 `{success:true}` and stores and sends nothing.

`CF-Connecting-IP` is trusted only when it is a valid IP address, otherwise the socket address is used. Visitor IPs are used only for the in-memory rate limit (header `CF-Connecting-IP` if present, else the socket address). They are never written to the database or the logs. The database keeps the cleaned form fields, a truncated user agent (300 characters) and the email result.

## Environment variables

See `.env.example`.

| Variable | Default | Meaning |
|---|---|---|
| `DATABASE_URL` | required | Service connection, as the limited app role |
| `MIGRATION_DATABASE_URL` | only for the migrate job | Owner role connection. Give it to the one-shot migrate job only, never to the running service |
| `DB_APP_ROLE` | `vasdream_site_app` | Role the migration grants rights to |
| `MIGRATE_ON_START` | off | Local convenience: `1` applies migrations at start, then deletes the owner URL from the process environment. Not used on bigdb |
| `PORT` / `HOST` | `3980` / `0.0.0.0` | Where it listens |
| `RESEND_API_KEY` | required in production | Never logged. Without it (non-production only) rows are saved and `email_error` says so |
| `MAIL_TO` | `project@vasgroup.net` | Notification recipient |
| `MAIL_FROM` | `VasDream Website <forms@vasgroup.al>` | Sender (domain must be verified in Resend) |
| `ALLOWED_ORIGINS` | `https://www.vasdream.com,https://vasdream.com` | Browser origins allowed; any other `Origin` gets 403 |
| `RATE_LIMIT_MAX` / `RATE_LIMIT_WINDOW_MINUTES` | `20` / `10` | Valid submissions per client IP (invalid requests have a separate cap of 10x) |
| `MAIL_RETRY_INTERVAL_MINUTES` / `MAIL_RETRY_MAX_ATTEMPTS` | `5` / `5` | Resend of failed emails |
| `BUILD_ID` | contents of `.build` | Shown in `/api/health`; the deploy writes the commit sha to `.build` |
| `LOG_LEVEL` | `info` | `debug`, `info`, `warn`, `error`, `silent` |

## Run and test locally

```
npm install
npm test        # needs a local PostgreSQL; TEST_PG_ADMIN_URL=postgres://user@127.0.0.1:5432/postgres if not the default
```

The tests create a throwaway database and two roles (`vasdream_site_t_owner`, `vasdream_site_t_app`), migrate as the owner, and run the service as the limited app role, so the grants are tested too. Resend is always a mock; no email is ever sent.

## Infra steps still needed on bigdb (instructions only, nothing has been done)

Naming follows the other apps in `vasdream-infra`: service and container `vasdream-site-api` (plus the one-shot job `vasdream-site-migrate`), database `vasdream_site`, owner role `vasdream_site`, app role `vasdream_site_app`, port 3980 (3500, 3600, 3700, 3720, 3800, 3900, 3950, 3960, 3970 are taken).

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

   The owner creates the table (migrations `0001`, `0002`); the migrations then grant the app role `select, insert` on `form_submissions` and `update` on the three columns `email_sent`, `email_error` and `attempts` only. It cannot delete, change the form data, or create anything.

2. **Add the passwords and key to `/root/vasdream-infra/.env`** on bigdb (never in git): `VASDREAM_SITE_DB_OWNER_PASSWORD`, `VASDREAM_SITE_DB_PASSWORD`. `RESEND_API_KEY` is already there (used by logistics and others); reuse it.

3. **Add the service and the migrate job to the compose file** (`docker-compose.override.yml` is where the newer services live). The running service gets only the limited app URL; the owner URL lives only in the one-shot job, which exists only while it runs:

   ```yaml
     vasdream-site-api:
       build: ./vasdream-site-api
       image: vasdream-site-api:latest
       container_name: vasdream-site-api
       restart: unless-stopped
       environment:
         NODE_ENV: production
         PORT: "3980"
         DATABASE_URL: postgres://vasdream_site_app:${VASDREAM_SITE_DB_PASSWORD}@vasdream-postgres:5432/vasdream_site
         RESEND_API_KEY: ${RESEND_API_KEY}
         MAIL_TO: project@vasgroup.net
         MAIL_FROM: VasDream Website <forms@vasgroup.al>
         ALLOWED_ORIGINS: https://www.vasdream.com,https://vasdream.com
       depends_on: [vasdream-postgres]
       networks: [wbe]
       expose: ["3980"]

     # One-shot: applies migrations with the owner role, then exits. Not started by `up`.
     vasdream-site-migrate:
       image: vasdream-site-api:latest
       profiles: [tools]
       command: ["node", "src/migrate.js"]
       environment:
         MIGRATION_DATABASE_URL: postgres://vasdream_site:${VASDREAM_SITE_DB_OWNER_PASSWORD}@vasdream-postgres:5432/vasdream_site
         DB_APP_ROLE: vasdream_site_app
       depends_on: [vasdream-postgres]
       networks: [wbe]
   ```

   Run the migrations (the deploy script does this between build and start): `docker compose run --rm --no-deps vasdream-site-migrate`. A variant with only the service block is `docker compose run --rm -e MIGRATION_DATABASE_URL=... vasdream-site-api node src/migrate.js`, but then the owner URL is typed on the command line, which is why a separate job block is used.

   Use `expose`, not `ports`: the port must not be published on the host (see the concern about `CF-Connecting-IP` below).

   Recommended (not required, and it touches other containers): a dedicated docker network shared only by `vasdream-site-api`, `cloudflared` and `vasdream-postgres`, instead of the shared `wbe` network. Today any container on `wbe` could call this service directly with a forged `CF-Connecting-IP`; with its own network only the tunnel and the database can reach it. That means attaching `cloudflared` and `vasdream-postgres` to a second network.

4. **Public hostname `site-api.vasgroup.al`**: in the Cloudflare Zero Trust dashboard (the `vasgroup` tunnel is remotely managed, so this step is dashboard-only), add a public hostname `site-api.vasgroup.al` pointing to `http://vasdream-site-api:3980`. Same pattern as `logistics.vasgroup.al -> http://logistics:3960`. Do **not** put a Cloudflare Access application on it: visitors of vasdream.com are anonymous. No Caddy change is needed (Caddy fronts only the :8080/:8082 dashboards; the tunnel reaches the container by name on the `wbe` network).

5. **Deploy**: `./deploy.sh` from this folder after the code is committed and pushed (it rsyncs `server/` to `/root/vasdream-infra/vasdream-site-api`, builds, runs the migrate job, starts the service, and waits until `/api/health` shows `db:true` and this commit's sha as `build`; any failing step stops it). Check `https://site-api.vasgroup.al/api/health` shows `db:true` and the new `build` sha.

6. **Switch the website on**: set `FORMS_URL` in `src/config.ts` of the site to `https://site-api.vasgroup.al/api/forms`, build and publish the site. Send one real test from vasdream.com, then check the row: `select id, form_type, email_sent, email_error from form_submissions order by id desc limit 5;`

Reading the leads: connect as the owner role or a superuser and query `form_submissions`. A backup of `vasdream_site` should be added to the nightly backup list.
