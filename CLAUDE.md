# vasdream.com — public website

The public marketing site for **Vasdream** (B2B travel wholesaler: hotels,
transfers, activities). One page plus Privacy and Cookies pages, in English and
Albanian. Built originally in Lovable; **Lovable is no longer used** (left
2026-11-17). All edits happen here.

Noel (PM, not a developer) asks for changes in plain words: content, visuals,
later a chatbot. Explain in plain words back.

## Hosting: AWS Amplify (decided by Noel, 2026-11-17 — no Cloudflare)

- Amplify app in Denis's (IT) AWS account, region eu-central-1. It builds
  `main` of this repo with `amplify.yml` and serves www.vasdream.com.
- `https://www.vasdream.com/version.txt` shows the deployed commit and build
  time: the way to check that a change really went live.
- As of 2026-11-17 Amplify is still wired to the OLD repo
  `vasgroup-dev/vasdream-nexus` (live = 27 Feb build). Denis re-points it to this
  repo only on Noel's ok, after the forms work (see below).

## Forms

Three forms (partner agency, API partner, hotel listing) POST JSON
`{ formType, data }` to `FORMS_URL` in `src/config.ts`. Target: a public
website-lead endpoint in the new Vas CRM (`vasgroup-dev/vasgroup-crm`,
Xhana's repo), which does not exist yet. Until it does, `FORMS_URL` is empty
and `main` must not go live. The live site's forms still use the old Lovable
service; **don't delete the Lovable project before the switch.**

Known issue: the UI shows the thank-you screen even when sending fails.

## How a change goes live

1. Edit here, `npm run build`, check it in a browser; show Noel (screenshot or
   preview) before anything is merged.
2. Only after Noel says yes: push to `main` → Amplify builds and publishes.
3. Check `version.txt`, then `lab-fact vasdream-site --deploy HEAD`.

## DNS (GoDaddy, Denis holds the account)

No DNS change is needed for this setup. Never touch `booking.vasdream.com`
(the live B2B platform), `mail.vasdream.com`, MX or the Mailgun SPF record.

## Rules

- No visible change to content or design unless Noel asked for it.
- English copy as on the site; Albanian copy is standard literary Albanian,
  never Kosovar dialect.
- No staff names, server details or internal URLs on the public site.


<!-- factory:where -->

## Where things live

Generated from `vas-app.json` by `factory-render`. Don't edit this block by
hand — edit the JSON and re-run `factory-render` from the vas-factory checkout.

- **App:** vasdream.com website (`vasdream-site`) — The public Vasdream website at vasdream.com: what Vasdream sells, partner and hotel sign-up forms, link to the booking platform.
- **Stage:** live (Vas Lab is canonical; this is a declaration)
- **Owner:** PM
- **Repo:** https://github.com/vasgroup-dev/vasdream-nexus-0c0f78a0 (branch `main`)
- **Checkout:** ~/dev/vasdream-site
- **Host:** bigdb
- **Compose project / service:** vasdream-infra / vasdream-site-api
- **Port:** 3980
- **Domains:** vasdream.com, www.vasdream.com, site-api.vasgroup.al
- **Deploy:** server/deploy.sh
- **Lab slug:** vasdream-site
- **Accounts mode:** none
- **Support:** not embedded (app_id: vasdream-site)
- **Design tokens:** src/index.css — accent: Neon cyan (#00FFFF)
- **Docs folder:** docs/
- **Vault note:** Projects/Vasdream Website.md

<!-- /factory:where -->
