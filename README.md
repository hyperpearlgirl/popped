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

Updated Dec 10, 2026.

**Done**

- ✅ **Site turned on:** Settings → Pages → Source: GitHub Actions. The site is at `https://hyperpearlgirl.github.io/popped/`.
- ✅ **Actions can open pull requests** (the theater builds opened them on Dec 9).
- ✅ **`TMDB_API_KEY` secret** added; the weekly data build uses it.
- ✅ **Browser TMDB key** in `web/lib/config.js` → `TMDB_BROWSER_KEY` (currently the same key as the secret; swap in a separate one if it gets misused).
- ✅ **First data build** ran; it now runs every Thursday (Actions → Build film data).
- ✅ **Theater locations** built from AMC's theater list. Optional: Actions → Build theater locations → Run workflow adds newer theaters from OpenStreetMap, then merge the pull request it opens.
- ✅ **Card graphics (private):** the licensed Canva graphics live in the private repo `popped-assets`, and the deploy copies them in with the `ASSETS_TOKEN` secret.
- ✅ **Map data** (`web/data/basemap/`) built from Natural Earth. Only needs rebuilding if theaters are added far from existing ones: `node scripts/build-basemap.mjs`.

**Still to do**

1. **Missing-movie reports:** follow [apps-script/README.md](apps-script/README.md), then put the web app address in `web/lib/config.js` → `REPORT_URL` (empty for now, so no reports are sent).
2. **Add an OMDb key for the browser:** put it in `web/lib/config.js` → `OMDB_BROWSER_KEY` (edit the file on GitHub). The site uses OMDb only when TMDB finds nothing, which helps with TV screenings and small films. Anyone can see this key. The old `OMDB_API_KEY` secret isn't used and can be deleted.
3. **Renew `ASSETS_TOKEN` before it expires:** your photo → Settings → Developer settings → Personal access tokens → Fine-grained tokens → regenerate, then paste the new one into this repo's `ASSETS_TOKEN` secret. If it expires, the site stops updating until it's renewed.
4. **Make the design canvas private again**, since it shows the licensed graphics.

**Ongoing**

- **Screen Unseen updates (by hand for 2026):** edit `data/screen-unseen.csv` on GitHub (one row per screening; fill in `tmdb_id` from the film's themoviedb.org address if you can, or the site matches it by title). The next "Build film data" run, weekly or started by hand, updates the site's copy.

Settings people are likely to change (recap year, type thresholds, the Focus Features Passport films) are in `web/lib/config.js`.

## License

The code is free for noncommercial use under the PolyForm Noncommercial License 1.0.0. Commercial use, including by theater chains, needs a paid license. The card designs and written copy are all rights reserved. See [LICENSE](LICENSE) for details.

## Credits

- Not affiliated with AMC Theatres.
- This product uses the TMDB API but is not endorsed or certified by TMDB.
- Theater list from AMC via [stiles/locations](https://github.com/stiles/locations) (MIT License; see `data/amc-theaters-list-LICENSE.txt`). Some locations © OpenStreetMap contributors.
- Screen Unseen list compiled by u/AKnightOfTheNew on [r/AMCsAList](https://www.reddit.com/r/AMCsAList/).
- Map data from [Natural Earth](https://www.naturalearthdata.com/) (public domain).
