# vasdream.com — public website

The public marketing site for **Vasdream** (B2B travel wholesaler: hotels,
transfers, activities). One page plus Privacy and Cookies pages, in English and
Albanian. Built originally in Lovable; **Lovable is no longer used** (left
2026-11-17). All edits happen here.

Noel (PM, not a developer) asks for changes in plain words: content, visuals,
later a chatbot. Explain in plain words back.

## How a change goes live

1. Edit here, run `npm run build`, check it in a browser.
2. Push to a branch → Cloudflare Pages gives a **preview link**. Send Noel the link.
3. Only after Noel says yes: merge to `main` → production.
4. After a production deploy: `lab-fact <slug> --deploy HEAD` (once the Lab record exists).

Never publish to production without Noel's yes on the preview.

## Where things live

- Code: GitHub `vasgroup-dev/vasdream-nexus-0c0f78a0` (name inherited from Lovable).
- Hosting (target): Cloudflare Pages — static `dist/` + `functions/` (forms backend).
- Forms: `functions/api/send-form.ts` emails project@vasgroup.net from
  forms@vasgroup.al through Resend (secret `RESEND_API_KEY` in Cloudflare, never in the repo).
- Domain: vasdream.com, registered and DNS-managed at **GoDaddy** (IT holds the
  account; Noel is getting Delegate Access).
- Until the DNS switch, the live site is the old February 2026 build on Amazon
  CloudFront/S3, and its forms still use the Lovable Cloud function. **Do not
  delete the Lovable project until www points to Cloudflare and forms are tested.**

## DNS: touch only `www` (and the apex forward)

The vasdream.com zone also carries things that must never be changed from here:
- `booking.vasdream.com` — the live B2B booking platform agencies use.
- `mail.vasdream.com`, MX, and the Mailgun SPF record — company email.
Show Noel the exact record change before making it.

## Rules

- No visible change to content or design unless Noel asked for it.
- Keep text in English as written on the site; Albanian copy is standard
  literary Albanian, never Kosovar dialect.
- No staff names, server details or internal URLs on the public site.
