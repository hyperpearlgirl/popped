# Missing-movie reports: Google Apps Script setup

Popped sends anonymous reports (movie title, date, theater; nothing personal) when a ticket doesn't match a film. They land in a Google Sheet. Once a day, a GitHub Action reads new rows and opens a pull request for the owner to review.

## One-time setup

1. Create a new Google Sheet (any name, e.g. "Popped reports").
2. In the sheet: **Extensions → Apps Script**. Delete the starter code and paste in everything from `Code.gs`. Save.
3. Make a read password for the GitHub Action: in Apps Script, **Project Settings (gear) → Script Properties → Add script property**. Name: `READ_TOKEN`. Value: a long random string (a password generator works). Save.
4. **Deploy → New deployment → Select type: Web app.**
   - Execute as: **Me**
   - Who has access: **Anyone**
   - Deploy, and approve the permissions it asks for.
5. Copy the **Web app URL** (ends in `/exec`).
6. Put the URL in two places:
   - `web/lib/config.js` → `REPORT_URL`
   - GitHub repo → **Settings → Secrets and variables → Actions → New repository secret**: `REPORTS_URL` = the URL, and `REPORTS_TOKEN` = the `READ_TOKEN` value from step 3.

If you change `Code.gs` later, use **Deploy → Manage deployments → Edit → New version** so the URL stays the same.

## What it rejects

- Anything that isn't a movie, user-entered, or theater report
- Missing title or date
- Links, HTML, and other junk
- The same report twice (same kind, title, month, and theater)
- More than 600 reports in an hour
