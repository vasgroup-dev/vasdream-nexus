---
audience: internal
---

# Updating the website

The site is built from this repository and published automatically by AWS Amplify whenever something lands on the `main` branch.

1. Ask for the change in the vasdream-site chat, in plain words.
2. The change is made in the repository and the site is built to check nothing broke.
3. You get a preview or a screenshot to look at. Nothing is published until you say yes.
4. After your yes, the change is pushed to `main`. Amplify then builds and publishes it on its own, usually within a few minutes.
5. Check that it really went live: open https://www.vasdream.com/version.txt. It shows the version and build time of what is online now. If it shows the new version, the change is live.

Changes to the forms service (the part that saves forms and sends the email) are not published by Amplify. They are shipped separately with `server/deploy.sh`, and only after they are committed and pushed.
