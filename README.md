# ভর্তি পরীক্ষার সময়সূচি ২০২৬-২৭

Static Bangla website: admission-test dates for Bangladeshi universities, with countdown, search, filters,
calendar view, a personal starred list, clash warnings and `.ics` export.

## Architecture (and why there is no backend)
- Plain HTML/CSS/ES-module JS. No build step, no dependencies. Deploys as static files.
- Exam data: `data/exams.json` (the only file to edit when a date changes).
- Personal data (stars, theme) is in the visitor's `localStorage`. Nothing is sent to a server, so there are
  no accounts, no API keys, no database to secure or back up. A backend was deliberately not added:
  the data is public and identical for everyone. Add one (e.g. Cloudflare D1) only if you later want accounts or sync.
- Design tokens live at the top of `styles.css`. Light/dark theme included.

## Files
`index.html` landing + tracker · `app.js` logic · `styles.css` design system · `data/exams.json` data ·
`privacy.html` · `404.html` · `robots.txt` · `sitemap.xml` · `_headers` (security + cache headers, Cloudflare/Netlify format) ·
`tools/set_domain.py` fills in your real URL.

## Admin panel
`/admin` (password login) edits dates without touching code. Data is stored in Cloudflare KV (`EXAMS_KV`) and served by
`functions/api/[[route]].js` at `/api/exams`; if KV is empty the site falls back to `data/exams.json`.
Setup (Pages project → Settings): bind a KV namespace named `EXAMS_KV`; add secret `ADMIN_PASSWORD`; redeploy.
Change the password by editing the secret and redeploying (this also logs everyone out). Sessions last 12 hours.
The previous saved version is kept once in KV key `data_prev` (restore it from the KV dashboard if needed).
Once the admin has saved, edits to `data/exams.json` no longer show on the site (KV wins); delete the `data` key in KV to go back to the file.

## Update a date (file method)
Edit `data/exams.json` (`start`/`end` as `YYYY-MM-DD`; `end` is optional for one-day exams) and redeploy
(or push to GitHub if auto-deploy is on). Also bump `updated`.

## Deploy (Cloudflare Pages, free)
1. Create a GitHub repo and push the contents of this folder (the folder itself is the site root).
2. Cloudflare dashboard → Workers & Pages → Create → Pages → Connect to Git → pick the repo.
3. Framework preset: **None**. Build command: *(empty)*. Output directory: `/`. Save and Deploy.
4. You get `https://<project>.pages.dev` with HTTPS. Every push to the main branch redeploys automatically.
5. Run `python tools/set_domain.py https://<project>.pages.dev`, commit and push (fills canonical, sitemap, robots, Open Graph).
6. Custom domain: Pages project → Custom domains → Set up a domain, then rerun step 5 with the new URL.
7. Submit `https://<your-url>/sitemap.xml` in Google Search Console.

Alternatives: Netlify (drag the folder onto app.netlify.com/drop) or GitHub Pages (note: `_headers` is ignored there).

## Environment variables
None. There are no secrets or API endpoints.

## Testing report (local, 30 Dec 2026, built-in browser at 127.0.0.1)
Passed: page loads with no console errors · 52 dated + 4 undated exams render · search, university filter, status chips ·
star add/remove persists in localStorage · "my list" filter · clash warning for two same-day starred exams ·
calendar month switch and day selection · empty-state · `.ics` download triggers · no horizontal overflow at 375px
(a select overflow bug was found and fixed) · keyboard focus styles present.
Not done: Lighthouse run, real-device iOS/Android checks, other browsers (Firefox/Safari), screen-reader pass,
Open Graph image (none supplied), and **public deployment** (needs your Cloudflare/GitHub account).

## Known limits
- Dates are copied from the Joykoli Publications list (7 Dec 2026); not official notices.
- Stars do not sync across devices (use the `.ics` export).
- Google Fonts is loaded from Google's servers (mentioned in `privacy.html`).
