# VasDream website

Public marketing site for [vasdream.com](https://www.vasdream.com), the VasDream B2B travel platform. Built with Vite, React, TypeScript, Tailwind and shadcn/ui.

## Commands

    npm install
    npm run dev          # local dev server
    npm run build        # production build into dist/
    npm run preview      # serve dist/ locally

## Hosting

AWS Amplify Hosting builds the `main` branch automatically on every push, using `amplify.yml` (`npm ci`, `npm run build`, output `dist/`).

The build writes `dist/version.txt` with the deployed commit and build time. Open `/version.txt` on the live site to see which commit is running.

## Forms

The partner and hotel forms POST JSON (`{ formType, data }`) to the URL in `src/config.ts` (`FORMS_URL`). It points to the external CRM API. While it is empty, a submit logs a console error and the thank-you screen still shows.
