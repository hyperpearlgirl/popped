# Popped 🍿

A Wrapped-style yearly recap for moviegoers. Upload your AMC ticket history and get a set of stat cards to save and share.

Everything happens in your browser. Your tickets never leave your device.

**Status:** in progress. See [SPEC.md](SPEC.md) for the full plan.

## How it's organized

| Folder | What's in it |
| :--- | :--- |
| `web/` | The site itself (served by GitHub Pages). No build step. |
| `web/lib/` | Reading tickets, matching films, and computing every stat and moviegoer type. |
| `web/lib/parsers/` | One reader per ticket-history layout (AMC now; other chains later). |
| `web/data/` | Files the site downloads, made by the weekly data build. |
| `data/` | Hand-edited source files: the Screen Unseen list, brands, overrides, theaters. |
| `scripts/` | Data build and other jobs run by GitHub Actions. |
| `apps-script/` | The Google Apps Script that collects missing-movie reports. |
| `test/` | Tests (`npm test`, needs Node 20+). |

## Setup checklist (one time, on GitHub)

1. **Turn on the site:** Settings → Pages → Source: **GitHub Actions**. The site will be at `https://hyperpearlgirl.github.io/popped/`.
2. **Let Actions open pull requests:** Settings → Actions → General → Workflow permissions → check **Allow GitHub Actions to create and approve pull requests**.
3. **Add API keys** (Settings → Secrets and variables → Actions → New repository secret):
   - `TMDB_API_KEY`: from themoviedb.org → Settings → API (free).
4. **Get a second TMDB key for the browser** (for re-releases and older films) and put it in `web/lib/config.js` → `TMDB_BROWSER_KEY`. Anyone can see this one, so don't reuse the secret key.
5. **Run the first data build:** Actions → Build film data → Run workflow. It takes a while the first time; after that it runs every Thursday.
6. **Theater locations:** already built from AMC's theater list. To add newer theaters from OpenStreetMap, go to Actions → Build theater locations → Run workflow, then merge the pull request it opens.
7. **Missing-movie reports:** follow [apps-script/README.md](apps-script/README.md).
8. **Card graphics (private):** the Canva graphics are licensed, so they live in a separate **private** repo, `popped-assets`, and the deploy copies them in.
   - Create the repo: github.com/new → name `popped-assets` → **Private** → no README → Create.
   - Make a token: your photo → Settings → Developer settings → Personal access tokens → **Fine-grained tokens** → Generate new token. Repository access: **Only select repositories** → `popped-assets`. Permissions → Repository permissions → **Contents: Read-only**. Set an expiration you'll remember (it has to be renewed then).
   - Save it here: this repo's Settings → Secrets and variables → Actions → New repository secret → name `ASSETS_TOKEN`, paste the token.
9. **Screen Unseen updates (by hand for 2026):** edit `data/screen-unseen.csv` on GitHub (one row per screening; fill in `tmdb_id` from the film's themoviedb.org address if you can, or the site matches it by title). The next "Build film data" run, weekly or started by hand, updates the site's copy.

Settings people are likely to change (recap year, type thresholds, the Focus Features Passport films) are in `web/lib/config.js`.

## License

The code is free for noncommercial use under the PolyForm Noncommercial License 1.0.0. Commercial use, including by theater chains, needs a paid license. The card designs and written copy are all rights reserved. See [LICENSE](LICENSE) for details.

## Credits

- Not affiliated with AMC Theatres.
- This product uses the TMDB API but is not endorsed or certified by TMDB.
- Theater list from AMC via [stiles/locations](https://github.com/stiles/locations) (MIT License; see `data/amc-theaters-list-LICENSE.txt`). Some locations © OpenStreetMap contributors.
- Screen Unseen list compiled by u/AKnightOfTheNew on r/AMCsAList.
