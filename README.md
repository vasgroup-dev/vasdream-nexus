# VasDream website

Public marketing site for [vasdream.com](https://www.vasdream.com), the VasDream B2B travel platform. Built with Vite, React, TypeScript, Tailwind and shadcn/ui.

## Commands

    npm install
    npm run dev          # local dev server
    npm run build        # production build into dist/
    npm run preview:cf   # serve dist/ with the Cloudflare Pages Functions (needs a build first)

## Hosting

Cloudflare Pages: the static `dist/` folder plus the `functions/` folder (Pages Functions). Build command `npm run build`, output directory `dist`.

## Forms

The partner and hotel forms post to `/api/send-form` (`functions/api/send-form.ts`), which emails `project@vasgroup.net` from `forms@vasgroup.al` through Resend.

The only secret is `RESEND_API_KEY`. Set it in the Cloudflare Pages project settings. For local preview, put it in a `.dev.vars` file (gitignored).
