# Popped: notes for Claude

Read this before working on the repo. Update it when status or decisions change.

## Instructions for Claude

- Repo: **hyperpearlgirl/popped** (public). Push straight to `main` (the owner chose this).
- **SPEC.md** in the repo is the source of truth for the app. Read it, the README, and `web/lib/config.js` before making changes.
- Check `git log` and open pull requests (she may send edits from Figma Make) before starting.
- Run `npm test` (Node 22, built-in test runner) before every push. All 46 tests passed as of Dec 10, 2026 (evening).
- To check the site in a browser: `npm run serve` (port 8080, or set `PORT`). A headless Chrome check with sample tickets injected into IndexedDB worked well last time.

- **Never delete film or theater information used to build the cards** (owner, Dec 10): `web/data/films.json`, `web/data/theaters.json`, `web/data/screen-unseen.json`, `web/data/brands.json`, `data/cache/films.json`, `data/amc-theaters-list.csv`, `data/theaters-manual.json`, `data/screen-unseen.csv`, `data/overrides/`, and any field in them that the cards or matching use. When slimming, ask first.

### How the owner likes answers

- She's usually on her phone. Lead with the answer and keep replies short.
- Plain language, no jargon. Never use "clean"/"cleanly" to mean neat or correct, "reads as," or "landed"/"lands" to mean understood.
- End every answer with an estimated accuracy percentage.
- She writes the user-facing copy herself. Use her wording exactly when she gives it, and mark anything you write as a draft.

## What Popped is

A Wrapped-style yearly recap for AMC moviegoers. Users upload screenshots or PDFs of their ticket history. Everything runs in their browser (no server), and the app makes 8 stat cards they can save and share as 1080×1920 images. It's hosted free on GitHub Pages, and the backend jobs run as GitHub Actions. It isn't affiliated with AMC.

## Repo layout

| Path | What it does |
| :--- | :--- |
| `web/` | The site itself. Plain ES modules, no build step, served by GitHub Pages. |
| `web/app.js` | The upload, review, and recap screens. |
| `web/lib/config.js` | Recap year, type thresholds, Passport films, TMDB browser key, report URL. |
| `web/lib/titles.js` | Cleans ticket titles and records format, special, subtitle, dub, and accessibility tags. |
| `web/lib/tickets.js` | Merges ticket rows into viewings, and viewings into per-movie entries. |
| `web/lib/match.js` | Matches viewings to films and to the Screen Unseen list. |
| `web/lib/stats.js` | The stats for each card. |
| `web/lib/types.js` | The 15 moviegoer types and the A Simple Film Enjoyer fallback; each has a fixed `id` that names its picture. |
| `web/lib/badges.js` | The 6 badges on card 9 (Types). |
| `web/lib/cards.js` | `cardContents()`: what each card says, as plain text (screen-reader descriptions, tests). |
| `web/lib/card-views.js` | The cards as page elements in the Design D look, built from the recap (`cardViews()`). Wording marked DRAFT is mine. |
| `web/cards.css` | Card styles, all at 1080 × 1920. The owner plans to change the designs before beta; edit here and in `card-views.js`. |
| `web/lib/card-export.js` | Saves a card as a 1080 × 1920 PNG with modern-screenshot (loaded from jsDelivr only when saving). |
| `web/fonts/`, `web/fonts.css` | The five OFL fonts (latin subset), self-hosted. |
| `web/assets/` | **Not in this repo** (git-ignored). The owner's licensed Canva graphics, her cover, and the dancing popcorn guy (her transparent GIF as animated WebP, 540 × 492, includes the kernels he tosses; plus a still for saved cards) live in the private repo `hyperpearlgirl/popped-assets`; `pages.yml` copies them in with the `ASSETS_TOKEN` secret. For local checks, copy them into `web/assets/` by hand. |
| `web/type-art/` | One placeholder picture per type for the profile card (700 × 640 SVG), to be replaced by her designs. |
| `web/lib/parsers/amc-app.js` | Reads the AMC app's ticket list from screenshot OCR (tuned on the owner's 12 real screenshots, Dec 10). |
| `web/lib/parsers/amc.js` | Generic ticket text reader; the fallback for PDFs and images that aren't the app list. |
| `web/lib/ocr.js`, `web/lib/pdf.js` | Tesseract.js and pdf.js, loaded from jsDelivr only when needed. |
| `web/lib/basemap.js` | Your Theaters map: centering, zoom, loading `web/data/basemap/` tiles, drawing land/water/roads. |
| `web/lib/live.js` | Live lookups for films not in the data file: TMDB, then OMDb (also TV episodes). |
| `web/lib/samples.js` | Shortest/longest-text sample recaps for checking designs on a local preview. |
| `web/lib/prefill.js` | Fills the "Input it yourself" form from screenshots of Wikipedia or Rotten Tomatoes. |
| `web/data/` | Files the site downloads: `films.json` (rebuilt weekly), `screen-unseen.json`, `theaters.json`, `brands.json`. |
| `data/` | Hand-edited sources: `screen-unseen.csv` (#61–109), `brands.json`, `overrides/`, `theaters-manual.json`. |
| `scripts/` | Data build (TMDB, Wikidata, Rotten Tomatoes), theaters builder, map tiles builder, reports-to-pull-request job, local server. |
| `apps-script/` | Google Apps Script for anonymous missing-movie reports, with setup steps. |
| `.github/workflows/` | Tests, Pages deploy (copies in the private graphics), weekly data build, daily reports, theaters build. |
| `CREDITS.md` | Third-party credits (Noun Project icons, data, fonts). Keep it in step with the site footer in `web/index.html`, which shows the credits licenses require. |
| `LICENSE` | PolyForm Noncommercial 1.0.0 for code. Designs and copy are all rights reserved. Third-party data stays under its owners' terms. |

## Status

**Done and tested with sample data:**
- Stats for all 8 cards
- All 15 types, the fallback, and the 6 badges
- Title cleaning and ticket merging
- Film and Screen Unseen matching
- The full flow in a headless browser, from upload through review to recap, with no errors

**Film data build:** runs weekly. Scores come from the Rotten Tomatoes pages the build visits (JSON-LD rating plus `"scorePercent":"92%"` for both scores; `RT_READER_VERSION` 3, `RT_MISS_ROUND` 2). Pages for shared titles may be named "Sinners (2025)", slugs may drop "The", and pages with no year and no scores are only a last resort. Misses are retried once per lookup change, then every 30 days. As of Dec 10: 1,027 of 1,027 pages found, 712 films with a Tomatometer, 659 with an audience score (the rest are mostly small or foreign films).

**Card designs:** the Design canvas https://claude.ai/artifact/LTvWPMGRyyL4H4KHyPTwX9 has pages A–D; Design D is the one built into the site.

**Written but never run against the real services** (my workspace couldn't reach them):
- Reports job (runs daily, but finds nothing until `REPORT_URL` is set)
- Live TMDB lookups and the OMDb fallback

Expect fixes on their first real runs.

**AMC website ticket page reader (Dec 9, 2026):** `web/lib/parsers/amc-web.js` reads the owner's real saved pages (.htm) and PDFs of amctheatres.com/my-amc/tickets: 35 past viewings from either format, 31 matched to the film data, the rest are a TV event, a re-release, and two small films left to live lookups. Two entries for one showing = 2 tickets = with company. The page has no Entourage or A-List info, so those are ticked by hand on the review screen. Her real files stay out of the repo; `test/fixtures/amc-web-tickets.html` is made up in the same markup.

**AMC app screenshot reader (Dec 10, 2026):** the owner's first test found almost nothing, because the poster text mixed into the ticket text. Now `readAppScreenshot()` in `ocr.js` crops phone-shaped images (height ≥ 1.7 × width) to the ticket list (left 28.5%, top 0.44 widths, bottom 0.23 widths) and keeps word positions; `parsers/amc-app.js` finds each date line, takes the theater from the line above it and the title from the lines above that, and spots "A-List Entourage Order" (with company; the name under it is who placed the order, kept as `orderedBy` for The Ringleader). If it finds nothing, the whole image is read with `parsers/amc.js` as before. On her 12 screenshots: 41 cards → 36 viewings, every title, theater, date and time right in headless Chrome. Cards cut off at the top or bottom of every screenshot are missed (e.g. Pillion, a second Devil Wears Prada 2 ticket), so users should overlap screenshots a little. Her screenshots and names stay out of the repo; `test/amc-app.test.js` uses made-up text.

The review screen has a "What was read from each file" section that shows the raw OCR text, which is useful for tuning the reader.

**Cards and site look (Dec 9, 2026):** the site now draws Design D for every card (cover first) and the upload/review/recap screens use the same colors and fonts. Checked in headless Chrome with the owner's real saved pages: 9 cards, all saved as 1080 × 1920 PNGs, no errors. The owner will change the designs before beta testing.

**Your Theaters map (Dec 9, 2026):** centered on the most-visited theater, with the 4 closest other theaters the user went to, zoomed to fit (`mapView()` in `basemap.js`); the rest go in "+N farther away." Under it is a very simple map from Natural Earth 1:10m (public domain): land, lakes, state lines, highways. `scripts/build-basemap.mjs` (run by hand; downloads go to the git-ignored `data/cache/naturalearth/`) writes `web/data/basemap/`: 2° × 2° tiles within 2 tiles of any AMC theater (~377 files, ~950 KB total, 1–14 KB each; a city view loads 1–4 of them) and `us.json` (58 KB) for views wider than about 6 tiles. `app.js` loads the tiles before drawing the cards; if they fail, the theaters show on a plain panel. Checked in headless Chrome for LA, Manhattan, and LA + NYC, including the saved PNG.

**Figma edits ported (Dec 20, 2026; branch `claude/project-thread-s7g0ek`, not on `main` until she says so):** every card now follows her Figma file. Exact values (from the Figma connector) for 2 Intro ("The year flew by...", her orange ticket/hourglass/pin icons as SVG), 3 Calendar (rotated popcorn at top, mint sparkles), 4 Streaks (green-blue gradient, Vecteezy flames, popcorn behind the boxes, see-through boxes, three number colors) and 5a Theaters (one-line title, three pins top left, popcorn bottom right). Cards 1, 5b, 6–9 were matched by eye from a 2000 px picture of her overview, because the Figma connector stopped at its limit (Starter team, View seat: 20 calls a month; reached Dec 20). Card 1 is now built in HTML (her sparkles, the dancing popcorn guy on screen, the still when saved) instead of `cover.jpg`. 5b uses her copy "Your Theater", "#1 Fan" in Oswald and the visit count in Work Sans, so "60 visits" now fits. 6 Faves has the old Streaks gradient, white text and three sparkles; the salt shaker and 8's bucket are gone. 9 Types has a dark plum-to-violet gradient; the type name shrinks until its widest word fits (`fitSize()` measures with the Syne font, so `app.js` loads that font first), and the picture sits between the text and the badges and shrinks to fit (smallest ~200 px tall with the long Werwulf text and all badges). Titles use the variable Fraunces (`fraunces-latin-full-normal.woff2`, weight 700, WONK 1, optical size auto) like Figma; the old static 800 file is gone. New graphics in `popped-assets`: `popcorn-calendar-top.webp`, `popcorn-streaks.webp`, `popcorn-theaters.webp` (crops of her Canva elements), `flames.webp`, `icon-ticket.svg`, `icon-hourglass.svg`, `icon-pin.svg`. Sparkles are drawn in code from her star shape (`STAR` in `card-views.js`). Open questions for her: the second row of scores on her Faves card (kept one row at the bottom), and whether directors stay on Faves (her long sample shows only actors).

**Design kit, certificate, darker card 8 (owner, Dec 20):** `web/design-kit.css` holds 15 named colors (`--white`, `--cream`, `--ink`, `--pink`, …) and one background per card (`--bg-title` … `--bg-types`; 5a and 5b share `--bg-theaters`). The owner asked to simplify it (Dec 20), so cards pick straight from these: no per-card color names. See-through boxes and glows use `color-mix(in srgb, var(--color) N%, transparent)` (glow strength is the 5th argument of `glow()` in `card-views.js`); map colors are in `basemap.js`. It loads before `cards.css`; `web/design-kit.html` shows them all as swatches. Keep new colors there, not in `cards.css`. 5b's panel is now an award certificate drawn in SVG (`certificate()` in `card-views.js`: orange mat, patterned border, corner stars, gold seal with ribbons; colors `--cert-*`). Card 8 is dark (teal-navy to violet) with light text and mint/pink sparkles where the bucket was.

## What the owner still needs to do

The README's setup checklist was brought up to date Dec 10 (done items ticked). Still open:

1. Set up the Apps Script (missing-movie reports) and put its address in `config.js` → `REPORT_URL` (empty, so the daily reports job finds nothing).
2. Put an OMDb key in `config.js` → `OMDB_BROWSER_KEY` (browser fallback, added Dec 10). The old `OMDB_API_KEY` secret is unused and can be deleted.
3. Renew `ASSETS_TOKEN` before the expiry date she picked (otherwise the deploy fails its graphics check).
4. Make the design canvas private again (it shows the licensed graphics).
5. Send the revised **card designs**, following SPEC.md's "Still open" notes.

Done: Pages on, Actions can open pull requests (PRs #1–3 on Dec 9), `TMDB_API_KEY`, browser key, first data build (weekly since), theaters, private graphics (`popped-assets` + `ASSETS_TOKEN`; history rewritten Dec 10 with git filter-repo, so hashes before that changed), sample pages and app screenshots.

## Suggested next tasks, in order

1. Card designs with her: bring her Figma changes back into `cards.css` / `card-views.js` and check both samples. Known problem: long type names and text run into the profile card's picture (old names: It's Better with Friends, There's No Place Like Home, I Want That Giftcard, long sample; recheck with the new names), and "Accessibility Rocks!" (now Accessibility Queen) ran past the right edge.

**Figma hand-off (Dec 10):** her file is https://www.figma.com/design/9wlXKuDTbnUIcxW7VUqzCr/Cards. Pages: **Cards** (two sections, max 5 cards across: "Cards 1–5a" and "Cards 5b–8"; in each, the top row is 1 Title plus one master component per card built from the long sample, and the row below is a preview instance of each with a `Text` property switching Long/Short), **Types** (owner, Dec 10: one board per type, edited wholesale): a shared section with "9 Types · shared background and badges" (gradient, glows, the 6 badges in a "Badges" frame, footer) and "9 Types · profile title (shared)" (the "…'s Profile" line, long name by default); then three sections of up to 6 types (1–6, 7–11, 12–16), each with a full-card component "9 Types / <type>" on top (instance of the shared base + a stack of profile title, type name and description + a "Type picture" frame, all editable per type; shown with the long name and all badges) and a preview below (instance of the switch set, Name None = "Your Profile" DRAFT fallback / Short = "Al's Profile" / Long = "Maximiliana-Josephine's Profile", Badges None / All). Type texts are filled at the number that just earns each type (DRAFT numbers, same as `TYPE_TEXT` in `scripts/cards-to-html.mjs`); type names with a 10+ letter word use 100px like the site. The switch set "9 Types · switch Type / Name / Badges" (96 variants; Nolan board removed Dec 10) is on the Library & preview setup page. Variant values can't contain commas, so the Type value is "I Like What I Like‚ Man" (U+201A); the card keeps the real comma. When bringing her changes back, per-type styles and picture positions need per-type CSS on the profile card (e.g. a `data-type` slug on `.pc-types`), and her pictures go in `web/type-art/` or, if Canva-licensed, `popped-assets`. **Library & preview setup** (renamed Dec 10; a "Popped library · Canva elements" section of 10 components on the left, then the Long/Short variant sets; Short is an instance of the master with overrides for text, visibility, fills and fonts). Instances can't resize or move layers, so in Short mode data-sized shapes (genre bar lengths, kernel sizes) keep the long sample's sizes; layers that exist only in one version sit hidden in the master. Built from `scripts/cards-to-html.mjs` output (now 20 sample cards: both card 5s for short and long) via the Figma connector's `html_to_figma` (needs `npm run serve`, `web/assets/` copied from `popped-assets`, Playwright + Chrome; 20 cards per import max), then a use_figma merge script (LCS match of layers by type, name and child names; needs `figma.skipInvisibleInstanceChildren = false`, or hidden master layers are missing from instances). **Overview and card 1 (Dec 10):** the Cards page also has an "Overview" section to the right: one live instance of every card 1–9 (cards 2–8 set to Long, card 9 = The Gambler, Short name, all badges), 5 per row; the Starter plan allows only 3 pages, so it can't have its own page. Card 1 (Title) is now a component rebuilt from layers (background #8F8EF4, "Your 2026" in Syne ExtraBold 140, starburst, sparkle, popcorn guy still, "Popped" in Fraunces Black 257, cream #FBF2F1); her flat `cover.jpg` sits inside it, hidden, for reference. The popcorn guy there is her trimmed GIF "version 3" (owner, Dec 10: 985 × 897, 83 frames, ~5.9 s, see-through, ~20 px margin; same animation as her full-card 1080 × 1920 original), placed at 810 × 737 at (135, 590) so he matches the cover, with the still as a hidden backup layer. `popcorn-guy.webp` (animated, 540 × 492, 42 frames, q70) and `popcorn-guy-still.webp` (frame 0) in `popped-assets` were rebuilt from version 3 on Dec 10; the guy is ~4% smaller inside the frame than before. **Canva library (Dec 10):** her 10 Canva popcorn photo elements (transparent PNG, mostly 1080 × 1920, two 1920 × 1080 `-wide`) are in `popped-assets/library/canva/` and as components in Figma; `pages.yml` deletes `library/` after copying the graphics so they're never published. Also in the library (Dec 10): Vecteezy free-license vectors (sportsman with trophy; fire flame set split into flames 1–4; certificate of participation template, added Dec 15 as component "Vecteezy / certificate": the 9,000-piece border merged into one vector, placeholder text one vector per line, seal as a PNG because flattening broke its clip masks; SVG made from her EPS with Ghostscript + pdftocairo, white background removed) and Noun Project icons (movie ticket, hourglass; "Created by" text stripped), as components in a second library section; their credits are in the site footer and `CREDITS.md`. GIF fills don't show in the Figma connector's screenshots (blank, even for a one-frame GIF), so check GIFs in Figma itself. The site still shows `cover.jpg`; if she changes card 1, export it from Figma as the new `cover.jpg` in `popped-assets` (or build it in HTML). **Text styles (Dec 10):** 28 local text styles made from cards 2–8 (5b left out; owner is redesigning it) and applied to their text: Title/140, /124, /104, /76 (Fraunces, 116 merged into 124), Accent/84 (Syne), Number/230, /210, /190, /130 (120 merged in), /92, /64 (Oswald Bold), Name/54, /48, /42 (Oswald Medium), Label/34, /32, /28, /27 (IBM Plex Mono caps), Mono/34 SemiBold, /34 Medium, /32 SemiBold, /32 Medium, /28 SemiBold, Body/50 Medium, /50 SemiBold, /38 Medium, /36 SemiBold, /36 Bold (Work Sans); footers use her own "Popped Subtitle" style. Map labels on 5a and card 9 aren't styled. When porting her designs back, these map onto the CSS font rules in `cards.css`. The plan is Starter: variables allow 1 mode only. The workspace must reach `mcp.figma.com` (allowed Dec 10); `www.figma.com` and `cdn.jsdelivr.net` are blocked, so use `get_screenshot` with `enableBase64Response`, and for save tests route jsDelivr to a local `npm i modern-screenshot`. To read her edits back, use `get_design_context` / `get_metadata` on the masters and type cards. Known: on 5b's long version (AMC Westminster Promenade 24 & IMAX Theatre, 60 visits) the name takes 3 lines and pushes "60 visits" off the certificate.
2. Put in her 16 type pictures (15 types + fallback) when she sends them, then turn on `TYPE_ART`.
3. Check the app reader on other phones (iPhone, smaller Androids) when testers send screenshots; the crop is in widths, so it should carry over.

**Slimmed down (Dec 10, owner asked for "as lightweight as possible"):** removed OMDb from the data build (it came back Dec 10 only as the browser fallback), the standalone Screen Unseen script (`build-screen-unseen.mjs`; the data build already makes the JSON, but new CSV rows no longer get TMDB IDs filled in automatically, so add `tmdb_id` by hand or the site matches by title), unused helpers (`toCsv`, `sameTheater`, `SITE_ADDRESS`), unused film fields (poster, imdbId, genreSource), and theater fields (city, source; coordinates rounded to 4 decimals). Site data files are written compact. Pictures went from 2.1 MB to 0.84 MB. Kept on purpose: tests, docs, the build cache, and every user-facing feature.

**Workflows (Dec 10):** moved off GitHub's retired Node 20 action runtime (checkout@v5, setup-node@v5, configure-pages@v6, upload-pages-artifact@v5, deploy-pages@v5). `peter-evans/create-pull-request@v7` not yet checked; look at the next theaters or reports run for a Node 20 warning. The `punycode` deprecation line in logs comes from npm on the runner, not our code. Pages deploy is split into build and deploy jobs (Dec 10) because deploying in the same job often failed with "No artifacts named github-pages"; if it still fails, re-run it.

**Figma Make (Dec 10):** the owner may clone the repo into Figma Make (Mac beta) and send edits back as pull requests. `npm run dev` (same as `serve`, honors `PORT`) is there for Make's `.figma/make` setup. Before working, check for open PRs from her and pull; keep the site build-free (no React, bundler, or npm packages in `web/`).

**Design samples (Dec 10):** on a local preview (localhost, e.g. Figma Make or `npm run dev`) or with `?samples`, the start screen shows "Shortest text" / "Longest text" buttons; `?sample=short` or `?sample=long` jumps straight to the cards. `web/lib/samples.js` makes tickets from the real film and theater data (3 shortest titles at the shortest-named theater, the first as a Q&A so the Special card shows; add `&theaters=theaters` for two nearby short-named theaters (5a), or to the long sample `&theaters=theater-fan` to put everything at the longest-named theater (5b); 30 longest titles seen twice at the longest-named theaters near CityWalk, with special showings), then sets the name, type and badges to their shortest/longest (`applySampleExtremes`; the long sample's type is I Want That Giftcard with its own Werwulf text since Dec 10). Nothing is saved. The long sample shows the card 9 type text running into the popcorn guy, as of Dec 10. **Type pictures (Dec 10):** each type has a slot for its own picture on the profile card, `web/type-art/<typeSlug>.svg` (16 placeholders, 700 × 640; `typeSlug()` in `types.js`; a test checks every type has one). `TYPE_ART` in `config.js` is false, so the live site still shows the popcorn guy; local previews always show the type pictures, and a "Show type" menu on the recap screen switches the profile card to any type. If her finished pictures use licensed Canva graphics, they belong in `popped-assets`, not `web/type-art/`.

## Open decisions (the code uses the default shown)

- **Low-scoring types:** Free From the Riffraff and Focused on that Credit score near 1, so they rarely win. Not decided; plain ratio scoring.
- **The Ringleader:** score = your orders ÷ (3 × the next person's). Decided Dec 9: it beats It's Better with Friends when both qualify (takes Friends' place with the higher score, in `pickType()`), and if it qualifies but another type wins, it's a badge. Who placed each order comes from the name under "A-List Entourage Order" in app screenshots (`orderedBy`); the user's own name is picked on the review screen (`settings.orderName`).
- **Accessibility Queen:** the threshold (3+ viewings) and its spot in the order (last, before Giftcard) are placeholders.
- **Werwulf's last day in theaters:** guessed as Feb 15, 2027 (`config.js`).
- **Screen Unseen list:** #107 (Ink, Netflix) needs confirming, and #108 and #109 are still upcoming.
- **Private rentals:** unknown whether AMC's history shows them. For now users can pick "Private rental" as the special screening type.
- **Recap period labels:** "January through December 2026" and "December 2025 through November 2026" are draft copy (`periodLabel()` in `app.js`).

## Decisions already made (all in SPEC.md)

**Cover:** the owner's own static design comes first (not personalized).

**Card numbers and slugs** (owner, Dec 10; the cover counts as card 1): 01 `title` (cover), 02 `intro`, 03 `calendar`, 04 `streaks`, 05a `theaters` (map, several theaters), 05b `theater-fan` (#1 Fan, one theater), 06 `faves`, 07 `genres`, 08 `special`, 09 `types`. Each recap shows 5a or 5b, never both. The slugs are the card ids in `cardViews()` / `cardContents()`, the recap keys (`recap.cards.intro`, `.calendar`, `.streaks`, `.theaters` (data for both 5a and 5b), `.faves`, `.genres`, `.special`, `.types`) and the CSS classes (`pc-title` … `pc-theaters`, `pc-theater-fan` … `pc-types`). Saved PNGs use the fixed numbers from `CARD_NUMBERS` in `card-views.js`, so numbers don't shift when a card is missing: `popped-2026-01-title.png`, `popped-2026-05a-theaters.png`, `popped-2026-09-types.png` (checked in headless Chrome Dec 10). Figma frames use the same numbers and names.

**Cards** (8 after the cover, in order, titles are the owner's copy): Your 2026 Popped! 🍿 (movies, hours, theaters; "seen with company" dropped Dec 9), Kernels of Truth (no title on the card since Dec 9; 2×6 month grid sized by movies, plus a Monday-first weekday grid of buckets, fuller on busier days), Streaks (was Got your fill?), Your Theaters (was Hot Spots), Your Faves (was Flavacol Profile; the average Tomatometer and audience score moved here from the profile card on Dec 9), Genres (was Your Taste), Special Showings (was Did you use the free refill?), [Name]'s Profile (type and badges; name from an optional review-screen field; "Your Profile" without one is draft copy). Renamed Dec 9.

**Design:** popcorn, kernels, and buckets as the motif. Fonts the owner likes: Fraunces, Syne, Oswald, IBM Plex Mono, Work Sans (all OFL Google Fonts, fine to store in the repo; all have ¿ × ·; none has emoji or Japanese). Sarona (Creative Market) was considered; its Web license bans the font file in public source code, and it lacks ¿.

**"Seen with company"** appears only in the It's Better with Friends text now; the review-screen checkbox stays for that type.

**Design direction (Dec 9):** Design D on the canvas ("everything combined") is the working version (her hand edits, Design B's colors and glows, Fraunces titles and wordmark, Syne for title accents, weekday buckets filled from the bottom). Saved cards are PNG or GIF only, never video; card 9 still vs. GIF undecided. Design B's gradients + the owner's Canva graphics + Design A's map style in her colors; her cover as is. Site address undecided (maybe popped.fyi; don't show yet). Badge placement undecided.

**Type order**, which also breaks ties (names renamed by the owner Dec 10 from her Figma edits; code uses fixed ids, the old slugs, e.g. `its-better-with-friends`, so pictures are `web/type-art/<id>.svg`):
1. An A-List Legend (`a-list-legend`)
2. First in Line Fan (`first-in-line`; per film)
3. A24 Cult Member (10+ A24 screenings, repeats count)
4. Better with Company (`its-better-with-friends`)
5. The Ringleader (added Dec 9: the user placed 3x as many Entourage orders as anyone else, or 3+ with nobody else; text and spot are placeholders)
6. I Like What I Like, Man (`i-like-what-i-like`)
7. The Gambler
8. Better than the Book
9. ¿Dónde está la biblioteca? (seen with subtitles; dubbed showings don't count)
10. Free From the Riffraff (`no-plebeians-thanks`)
11. No Place Like Home (`theres-no-place-like-home`)
12. HAGS
13. Keeping it Clean
14. Accessibility Queen (`accessibility-rocks`)
15. Focused on that Credit (`i-want-that-giftcard`)
16. A Simple Film Enjoyer (`ya-basic`, fallback)

The Way Nolan Intended was removed as a type Dec 10 (owner): Nolan is only a badge (As Nolan Intended / Truly Intended).

**Badges on card 9 (Types)** (Dec 9; labels are the owner's): Burbank Trinity (all three Burbank AMCs + 5+ viewings there), As Nolan Intended / As Nolan Truly Intended (renamed from Saw The Odyssey Dec 9; "Truly" only when the 70mm viewing was at Universal CityWalk: The Odyssey, TMDB 1368337, in IMAX 70mm only; the review screen's "IMAX 70mm" box on Odyssey tickets appears only for tickets at the 4 AMC 70mm theaters in `IMAX_70MM_THEATERS`, pre-ticked; people can untick it; no other theater counts), Saw 4+ films in one week (any week, anyone), Saw a movie outside CA and NY (draft label; uses the theater's state), Went to the Kips Bay AMC before it closed (any visit). The Ringleader badge (Dec 9) shows when the type qualified but another type won. Card 9 shrinks the badges when there are 3+, and long type words (biblioteca) get smaller text. Burbank Holy Trinity and Thanks for the memories are no longer types.

**Your Faves** (Dec 9): directors, actors, and brands count every viewing (a film seen twice counts twice), minimum 3 viewings. The Genres card still counts each film once.

**History-only films** count as Drama (confirmed Dec 9).

**Focused on that Credit** (was I Want That Giftcard) requires The Uprising, Sense and Sensibility, and Elsinore, and Screen Unseen viewings don't count. It checks all of the user's tickets, not just the recap period, so Werwulf counts in the December–November recap too. It has two texts, both the owner's: one for people who saw all four films (the Nosferatu blanket line) and one for people missing Werwulf (the $50 line).

**Removed:** Fancy Pants.

**Theater locations** come from AMC's own list (`data/amc-theaters-list.csv`, 554 theaters, March 2024, MIT License via github.com/stiles/locations), then OpenStreetMap fills gaps (629 total on Dec 9; some OSM entries are harmless old-name copies of listed theaters), matched by name only, never by distance, since the Burbank AMCs are ~0.1 mi apart. `theaterKey()` in `geo.js` ignores leading "Loews", "Classic", "Showplace", "Star", then `data/theaters-manual.json` wins. All three Burbank theaters and Kips Bay have coordinates. Built by `scripts/build-theaters.mjs` (`SKIP_OSM=1` to leave OpenStreetMap out).

**Film data build** covers the 80 most popular US releases per month (`FILMS_PER_MONTH` in `scripts/build-data.mjs`), plus Screen Unseen and manual films. Other films come from live lookups. Slow steps stop after 3 hours so the run still saves.

**Live TMDB lookups** are on, using a TMDB key that's visible in the site code. **OMDb fallback** (owner, Dec 10): when TMDB finds nothing, `live.js` asks OMDb (`OMDB_BROWSER_KEY`, also public; empty = skipped): exact title of any type (movie, series, episode), then the part before a colon ("Heated Rivalry: Episodes 1 & 2" → the series). OMDb records get ids like `omdb:tt…`, IMDb genres mapped by `mapOmdbGenres()`, and the Tomatometer from OMDb's ratings. Saved lookups use the key prefix `live2:` so misses from before the fallback are retried. TV screenings (owner, Dec 10: e.g. Heated Rivalry showed episodes 1+2, 3+4, 5+6 as three showings): `parseEpisodes()` in `titles.js` reads "Episodes 3 & 4" / "S5 E1-2" / "Season 2 Episode 5 + 6"; OMDb's series record gives the show, each episode's runtime is added up, and each screening gets its own id (`omdb:tt…:s1e3-4`) so it counts as its own showing, not one film seen three times. Never tested against the real OMDb from here.

**Future tickets** (dated after today) are marked upcoming and left out of every stat; they count once their date passes (confirmed Dec 9).

**Recap period:** users pick January–December (default) or December of the year before through November. Set by `settings.period` (`'calendar'` or `'decToNov'`), handled in `recapPeriod()` in `dates.js`.

**Double features and marathons:** each film counts as a movie, and the ticket counts as one special screening.

**Screen Unseen updates:** the owner edits `data/screen-unseen.csv` by hand for the rest of 2026 (decided Dec 9). The weekly data build regenerates `web/data/screen-unseen.json`. The issue form, its workflow, and the megathread parser were removed Dec 10.
