# Changelog

## 2026-12-24

- Home page shortened: one section removed.
- New tab icon that is visible on both light and dark browsers.

## 2026-11-27

- Publishing test: a small change pushed to check that the live site rebuilds from GitHub.

## 2026-11-17

- The site has moved out of Lovable into its own repository; all changes are now made there.
- Forms are saved on our own server. Each form also sends an email notification, and if the email fails it is retried automatically.
- If saving a form fails, the visitor now sees a clear error message instead of a false thank-you screen.
- A hidden spam trap was added to the forms; bots that fill it are ignored.
- A social preview image was added, so links to the site look right when shared.
- The site is set up to build on AWS Amplify from GitHub, and publishes a `version.txt` page showing which version is live.
