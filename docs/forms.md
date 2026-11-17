---
audience: internal
---

# What happens when a visitor sends a form

The vasdream.com site has three forms: partner agency, API partner and hotel listing. They all work the same way.

1. The visitor fills in the form and presses send. The site passes it to our own small forms service, which runs on our server.
2. The service checks the form (size, required fields, and a hidden spam trap that real visitors never fill). Spam is quietly dropped. Too many sends from one visitor in a short time are also refused.
3. The form is saved first, in the `vasdream_site` database. If saving fails, the visitor sees an error message and can try again. The thank-you screen is shown only when the form is really saved.
4. After saving, an email goes to project@vasgroup.net from forms@vasgroup.al with everything the visitor wrote.
5. If the email fails, the form is still safe in the database and the visitor still sees the thank-you screen. The service tries the email again every few minutes, up to five times in total.

## How staff read the leads

The database is the complete record, the email is only a notification. To read leads, ask the vasdream-site chat to list the latest ones, or ask IT to run a query on the `form_submissions` table. Each row shows the form type, what was written, when it arrived, and whether the email went out (`email_sent`, with the reason in `email_error` if not).

A lead with `email_sent` false for a long time means the notification never arrived: check it by hand and tell the chat so the cause can be fixed.
