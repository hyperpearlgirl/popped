# Popped: Project Spec

A Wrapped-style yearly recap for AMC moviegoers. Users upload their AMC ticket history, and the app shows a sequence of stat cards that can be saved and shared as images.

Status: planning done except card designs and the open decisions at the end. Not built yet. Items marked **(default)** are placeholder choices that the code will use until the owner decides otherwise.

---

## Constraints

- **Free to run.** The owner pays for nothing. Hosting is GitHub Pages (free for public repos).
- **All user processing happens in the browser.** No server. Users' tickets never leave their device, except anonymous missing-movie and missing-theater reports (below).
- **Mostly used on phones.** Design and test for phone screens first.
- **Built for people who see 12+ movies a year.** Below 12, show a note on the review screen that Popped works best with at least 12 movies, then run anyway. No special layouts for sparse cards; sections with nothing to show are hidden (see Cards).
- **Not affiliated with AMC.** No AMC logos or colors. Name is "Popped", so other chains can be added later.

---

## Time period and weeks

- Two recap periods, picked on the review screen:
  - **January through December 2026** (calendar year). Default.
  - **December 2025 through November 2026** (Dec 1 of the year before through Nov 30).
- The recap year is one setting in the code, so the app can be reused for 2027.
- All weekly stats use AMC's A-List week: **Friday through Thursday.** Weeks that cross the start or end of the period count only the tickets inside the period.
- Tickets dated after today are left out (shown on the review screen as "upcoming," not counted).

---

## Definitions

These apply everywhere unless a card says otherwise.

- **Viewing:** one showing the user attended. Same movie + theater + showtime = one viewing, even if it appears on several rows or in overlapping screenshots.
- **Film:** a distinct movie. A film seen three times is three viewings and one film.
- **Total movies** = number of viewings.
- **Per-film stats** (genres, directors, actors, brands, average scores) count each film once.
- **Ties:** unless a rule says otherwise, ties go to the most recently seen (for months and weekdays, the one with the most recent viewing).
- **Refunded or cancelled tickets** are left out, if the ticket history marks them. (Depends on what the screenshots show; see "What the owner needs to send.")

---

## Inputs

- **The AMC website's ticket history page** (amctheatres.com, My AMC → Tickets, "Past year" or a single year), main route. It lists 10 past tickets per page, with upcoming tickets repeated at the top of each page. Users either save each page (.htm/.html, read exactly, including each ticket's ID) or print each page to PDF (read with pdf.js). Each ticket shows title, theater, date, and time only: no ticket count, A-List, or Entourage labels. Reader: `web/lib/parsers/amc-web.js` (built from the owner's real pages, Dec 9, 2026).
- **Screenshots** of AMC ticket history (phone app list view, website grid view). OCR with Tesseract.js, loaded only when an image is uploaded. Before OCR, convert to grayscale, shrink to a set width, and crop out poster thumbnails where their position is predictable, to speed up OCR and reduce poster-text errors.
- **PDFs** with real text, read with pdf.js.
- Each upload source is a separate module (one per chain and per layout), so other chains (Regal, etc.) can be added later.
- Users can upload many files at once. Rows read from overlapping screenshots are merged under the "viewing" rule.

---

## Matching tickets to films

1. **Clean the ticket title:** remove format and presentation tags (IMAX, Dolby Cinema, PRIME, Laser at AMC, RealD 3D, 3D, 70mm, 35mm, Open Caption, Sensory Friendly, Dubbed, Subtitled, and similar) and special-screening words (Early Access, Fan Event, etc.), after recording them.
2. **Look up the cleaned title** in the data file, preferring films whose US release date is near the ticket date (from a few weeks before release for early access, through the end of the period).
3. **Screen Unseen and Scream Unseen tickets** are matched by date and Screen vs. Scream using the Screen Unseen list, not by title.
4. Films not in the data file are looked up live on TMDB, then OMDb (see "Live lookups" under Backend).
5. Anything still unmatched goes to the top of the review screen.

---

## Ticket rules

- **With company:** a viewing with 2+ tickets, or one labeled "Entourage." On the website's ticket page each ticket is listed separately, so two entries for the same showing count as 2 tickets (saved pages: two different ticket IDs; PDFs: repeated in the same file). The website doesn't show Entourage, so for other cases users tick "seen with company" on the review screen. Earlier wording: 2+ tickets on one order, or one labeled "Entourage." ("Entourage" only appears when others are on the order, never solo.) Friends who bought their own tickets separately can't be detected. When rows are merged, the viewing is "with company" if any merged row qualifies.
- **A-List:** checkbox for A-List members. Auto-checked if "A-List" or "Entourage" appears on any ticket; user can uncheck. A-List Classic (1 movie a week, AMC Classic theaters only) is not supported; those members should leave the box unchecked.
- **Special screenings:** detected from words in the ticket title: Q&A, Early Access, Fan Event, Fan Faves, Sneak Peek, Marathon, Double Feature, Screen Unseen, Scream Unseen, Private rental, and TV episodes (title contains "Episode" or "Season"). Users can also tick a "Special screening" box and pick a type from the same list, or "Other."
- **TV episode tickets** **(default):** kept in ticket-based stats, skipped for film details, and not reported as missing.
- **Double features and marathons:** each film on the ticket counts as a movie (total movies, hours, and all film details), and the ticket counts as one special screening. The review screen shows one row per film, grouped under the ticket.

---

## Review screen (before generating)

One list of everything read from the uploads. Each row shows: title, date, time, theater, number of tickets, a "seen with company" checkbox, a special screening type, and a status: matched, not found, or upcoming.

Each row also has:

- **Don't include:** removes it from all stats.
- **Not accurate:** opens the same options as an unmatched movie (below). Corrections made this way stay on the user's device and are never reported, including ones entered by hand.

Global settings at the top: an optional name field (for card 9), A-List checkbox, the recap period choice, and the under-12 note if it applies.

Unmatched movies are sorted to the top with their options open:

1. **Fix the text & search:** edit the title, and the app searches again.
2. **Skip details of the movie:** keeps it in ticket-based stats (total movies, time stats, theaters, special screenings, most-watched). Leaves it out of runtime, genres, people, brands, and scores. Reported automatically in the background.
3. **Input it yourself:** buttons link to a Wikipedia search (info box: director, cast, runtime, production companies, distributor) and a Rotten Tomatoes search (scores). The user uploads screenshots of those pages, the app pre-fills fields with OCR, and the user checks them. The entry is used in their recap right away and reported marked "user-entered, needs verification."

Screen Unseen tickets whose date isn't in the list yet get a "What did you see?" prompt, handled like "Input it yourself."

"Generate" is available at all times. No note is shown when total hours is missing some movies.

---

## Cards

Order: 1 → 8. Every card can be saved or shared as an image (Web Share API on phones, download as a fallback). A "Save all" button saves every card.

Within a card, a section with nothing to show is hidden. A whole card is shown unless its rule says otherwise.

### Cover (intro, before card 1)

- The owner's own design, shown as is: "Your 2026 Popped" with the popcorn bucket character. Not personalized. Changes only for a new recap year.

### 1. Your 2026 Popped! 🍿

- Total movies
- Total hours watched (TMDB runtimes, rounded to whole hours)
- Number of different theaters
- ("Seen with company" was dropped from this card on Dec 9, 2026.)

### 2. Kernels of Truth (no title shown on the card, owner Dec 9, 2026)

- Busiest month, with its movie count ("October (9 movies)")
- **Month grid:** 2×6, one square per month of the recap period in order. A month's square is bigger the more movies were seen that month.
- Favorite day of the week, with its movie count ("Fridays (14)")
- **Day-of-week grid:** one square per weekday, Monday first (the owner's design), each a popcorn bucket. The weekday with the highest average is fully opaque; every other day's bucket is opaque from the bottom up in proportion to its average (average ÷ top average), with the rest semi-transparent; a day with no movies is all semi-transparent (owner, Dec 9). Average = movies ÷ how many of that weekday fell in the period, up to today.

### 3. Streaks (was "Got your fill?")

- Most movies in one week
- Longest run of weeks in a row with at least one movie
- A-List members only: number of weeks with 4+ movies (A-List allows up to 4 a week)

### 4. Your Theaters (was "Hot Spots")

- **Map:** very simple map (land, water, state lines, highways) drawn in the browser from Natural Earth data (public domain, no credit needed). Not a street map. Centered on the user's most-visited theater, showing it plus the 4 theaters the user went to that are closest to it, zoomed to fit (owner, Dec 9, 2026). Any others are counted in a note like "+2 farther away." Map data: `web/data/basemap/` (2° tiles near AMC theaters, plus a whole-country file for wide views), built by `scripts/build-basemap.mjs`.
- Top 3 theaters with visit counts
- Biggest distance (as the crow flies) between the home theater and another theater attended. Shown only if 25+ miles.
- **Home theater** = most viewings; ties go to the most recent visit.
- If the user attended only one theater, the card shows the "#1 Fan" graphic instead of the map and top 3.
- Theaters missing from the coordinates file still count in stats, are left off the map, and are reported (theater name only).

### 5. Your Faves (was "Flavacol Profile")

- Average Tomatometer and audience score, per film (moved here from the profile card, Dec 9, 2026). Films without scores are left out of the averages.

- **Most-watched movie:** only movies seen 3+ times. Show #1; if tied, show up to 3, picking the most recently seen. Hidden if no movie qualifies.
- **Top directors, actors, brands:**
  - Each viewing counts: a film seen twice counts twice (owner, Dec 9, 2026; was once per film).
  - Minimum 3 viewings to appear.
  - Up to 3 shown; ties go to the most recently seen.
  - Actors: top 10 billed per film.
  - Brands: see brand list below.
  - A category with no one at 3+ viewings is hidden.

### 6. Genres (was "Your Taste")

- Top genre with its line from the genre table: "[Line] ##% of the movies you saw were [genre, plural]." (Owner's wording, Dec 9: westerns, dramas, comedies. Other plurals in `genres.js` are draft.)
- Genre breakdown: percent of films in each genre, top 5 shown. A film can have several genres, so the percentages add up to more than 100%. A pie chart won't work; bars or a list will.
- Per film (each film counts once), like the Faves categories.

### 7. Special Showings (was "Did you use the free refill?"; only if the user has any)

- Count of special screenings by type, including Screen Unseen and Scream Unseen
- List of those screenings

### 8. [Name]'s Profile

- The name comes from an optional field on the review screen. Without a name, the title is "Your Profile" (draft).
- Moviegoer type name and text (see below)
- **Badges** (every one earned is shown; labels are the owner's wording):
  - **Burbank Trinity:** at least one viewing at each of AMC Burbank 16, AMC Burbank Town Center 6, and AMC Burbank Town Center 8, and 5+ viewings across the three.
  - **As Nolan Intended** (was Saw The Odyssey; changed Dec 9, 2026; called **As Nolan Truly Intended** when the 70mm viewing was at Universal CityWalk): saw Christopher Nolan's The Odyssey (July 17, 2026; TMDB 1368337) in true IMAX 70mm. The review screen shows an "IMAX 70mm" box (draft label) on Odyssey tickets only, shown only for tickets at the four AMC IMAX 70mm theaters, and ticked (Lincoln Square 13, Metreon 16, Rivercenter 11, Universal CityWalk; `IMAX_70MM_THEATERS` in `config.js`). People can untick it. Only these four AMCs showed it in 70mm (owner, Dec 9), so the box appears only for tickets there, and no other theater counts.
  - **Saw 4+ films in one week:** 4+ movies in any A-List week (Friday–Thursday), even once. Anyone can earn it, A-List or not.
  - **Saw a movie outside CA and NY** (draft label): any viewing at a theater in a state other than California or New York, using the theater's state from the theater file. Theaters it can't place don't count.
  - **Went to the Kips Bay AMC before it closed:** any viewing at AMC Kips Bay 15.
- Credits stay in the site footer.

---

## Moviegoer types

Each type has a threshold. The app picks the type the user exceeds by the most (their number divided by the threshold). Ties go to the type higher in this table. Thresholds are guesses, to be adjusted once real people use it; they live in one settings file.

| Type | Text | Qualifies at |
| :---- | :---- | :---- |
| An A-List Legend | You saw 4+ movies in ## different weeks. We salute you. | 8+ weeks (A-List only) |
| First in Line Fan | You saw # movies early or on opening weekend. | 40%+ of films |
| A24 Cult Member | You saw ## A24 screenings this year. | 10+ A24 viewings |
| Better with Company | You saw ##% of your movies as part of an entourage (or bought extra tickets). | 50%+ with company |
| The Ringleader | *(DRAFT)* You placed ## Entourage orders, #x as many as anyone else. *(DRAFT, nobody else ordered: You placed all ## Entourage orders.)* | The user placed 3x as many Entourage orders as whoever placed the next most (owner, Dec 9); with nobody else, 3+ orders. Only the AMC app screenshots show who placed an order. The user's name on orders is picked on the review screen (preselected by first name). |
| I Like What I Like, Man | You saw ## movies 3 or more times. | 2+ movies seen 3+ times |
| The Gambler | You saw # Screen Unseen movies. *(wording adjusts: Screen / Scream / Screen and Scream)* | 3+ Unseens |
| Better than the Book | You saw # movies based on books. | 4+ films based on a book |
| ¿Dónde está la biblioteca? | You saw # movies with subtitles. | 5+ films seen in a language other than English |
| Free From the Riffraff | You rented out an entire theater # times. | 1+ private theater rental |
| No Place Like Home | You saw ##% of your movies at [theater]. | 70%+ at one theater |
| HAGS | ##% of your movies were in May, June, July, and August. | Over 50% of viewings |
| Keeping it Clean | ##% of your movies were rated G or PG. | 60%+ of viewings |
| Accessibility Queen | You saw # sensory-friendly or open caption screenings. | 3+ such viewings **(default threshold)** |
| Focused on that Credit | Depends on whether they've seen Werwulf (see below). | Saw The Uprising, Sense and Sensibility, and Elsinore |

Rules:

- **A24 viewings** = viewings of films that match A24 under the brand list rules (production company or US distributor, fixed by the brand override file). Repeat viewings of the same film each count. Re-releases of older A24 films count. (This is an exception to the per-film rule used for brands on the Faves card.)
- **Text column** for the types from Better than the Book down is draft copy for the owner to revise.
- **Better than the Book:** distinct films with the TMDB keyword "based on novel or book" (fixed by the override file). Each film counts once.
- **¿Dónde está la biblioteca?:** films the user saw in a language other than English, i.e., with subtitles. Each film counts once.
  - A film counts if its main language (TMDB original language) isn't English, unless the ticket says the showing was dubbed (e.g., "Dubbed," "English Dub").
  - A film also counts if the ticket says the showing was subtitled (e.g., "Subtitled," "w/ English Subtitles," "Japanese w/ English Subtitles").
  - English-language films with some foreign-language scenes don't count.
  - The override file can fix films where TMDB's language is wrong.
  - "Open Caption" showings are English captions, not translation, and don't count.
- **Free From the Riffraff** (was No Plebeians, thanks)**:** counts tickets marked as a private theater rental. Detected from the ticket text if AMC's history shows rentals (to be confirmed from samples); users can also pick "Private rental" as the special screening type on the review screen.
- **Burbank Holy Trinity** and **Thanks for the memories** are no longer types; they became badges on card 9 (Dec 9, 2026).
- **HAGS:** viewings dated May 1 through August 31.
- **Keeping it Clean:** uses the film's US rating (TMDB US certification; the Screen Unseen list's rating as a backup). Viewings of unrated films are left out of the percentage.
- **First in Line Fan** is per film: films with at least one viewing that was early or on opening weekend, divided by all distinct films seen. Repeat viewings don't add to either number.
- **Accessibility Queen** (was Accessibility Rocks!)**:** viewings whose ticket title includes a Sensory Friendly or Open Caption tag (recorded during title cleaning). Each viewing counts.
- **Focused on that Credit** (was I Want That Giftcard)**:** based on the fall 2026 AMC & Focus Features Passport promo (3 films = $50, 4 films = $100 in Focus Features Shop rewards).
  - **Uses all of the user's tickets,** not just the recap period, so Werwulf (Dec 25) counts for people who picked December through November. (Decided Dec 8, 2026.)
  - **Screen Unseen viewings don't count** toward this type (e.g., Sense and Sensibility was Screen Unseen #98 on Oct 5, 2026, and AMC didn't count it for the Passport). Those viewings still count as the film everywhere else.
  - **Qualifies only if** the user saw The Uprising (Sept 11, 2026), Sense and Sensibility (Oct 16, 2026; not the 1995 film), and Elsinore (Nov 20, 2026). Matched by TMDB ID. Anyone missing one of those three doesn't qualify.
  - **Score** = Passport films seen ÷ 3 (1 for three films, 1.33 with Werwulf).
  - **Saw all four (including Werwulf, Dec 25, 2026):** "Get that Nosferatu blanket! You earned that $100 to the Focus Features store. After all, you survived The Uprising." *(the owner's copy)*
  - **Saw the first three, not Werwulf:** "You've earned $50 to spend at the Focus Features shop. Get that extra $50 by seeing Robert Eggers' lighthearted Christmas film, Werwulf." *(the owner's copy)*
  - **Werwulf's last day in theaters** is a hand-edited date (guess: Feb 15, 2027). After it passes, the second text changes to: "You've earned $50 to spend at the Focus Features shop. So close. Werwulf got away." *(draft)*

- **Opening weekend** = from the day before the film's US release date through the first Sunday on or after it (TMDB US theatrical date). This covers Thursday previews and also films that open on a Wednesday. Early access and Screen Unseen screenings before release count. Re-releases don't count, which happens on its own because their tickets fall long after the original release date.
- Repeating a stat from another card (e.g., "with company") is fine.
- **Fallback:** if no type qualifies, the user gets **A Simple Film Enjoyer** (was Ya Basic), with the text: "You come to AMC theaters to laugh, to cry. Somehow, heartbreak feels good in a place like this."

---

## Genres

Primary source: Rotten Tomatoes genres (read by the data build). Backup if scraping fails: TMDB genres, mapped as shown. A film that maps to the same Popped genre twice (e.g., TMDB Mystery and Thriller) counts once.

Format: "[Line] ##% of the movies you saw were [genre, plural]." (Owner's wording, Dec 9: westerns, dramas, comedies. Other plurals in `genres.js` are draft.) (Percent of films.)

| Genre | Line | TMDB backup |
| :---- | :---- | :---- |
| Action | 💥💥💥 | Action |
| Adventure | Are you ready for this? | Adventure |
| Animation | That's all, folks! | Animation |
| Anime | コレハニホンゴノランダムナブンデス。 | (none) |
| Comedy | Yeah, yeah, laugh it up. | Comedy |
| Crime | Do you have an alibi? | Crime |
| Documentary | You can handle the truth! | Documentary |
| Drama | Somehow, heartbreak feels good in a place like this. | Drama |
| Faith & Spiritual | 🙏 Amen. | (none) |
| Fantasy | We come to this place for magic. | Fantasy |
| Holiday | Ho ho ho! | (none) |
| Horror | You seem well-adjusted. | Horror |
| Kids & Family | Aww, how sweet! | Family |
| LGBTQ+ | 🌈 | (none) |
| Music & Musical (combined) | Sound you can feel. | Music |
| Mystery & Thriller | They'll keep you guessing. | Mystery, Thriller |
| Romance | Love 💕 is in the air | Romance |
| Sci-Fi | Going somewhere you've never been before? | Science Fiction |
| Sports | One, two, hike! | (none) |
| War | Hi Dad. | War |
| Western | Yee-haw 🤠 | Western |

Not used:

- **Biography:** tag ignored; those films count under their other genres (Drama if none).
- **History:** tag ignored; those films count under their other genres, and Drama if none, same as Biography (decided Dec 9, 2026).
- **TV Movie** (TMDB only): ignored.
- **Rare Rotten Tomatoes genres** (Nature, Short, Stand-Up, Special Interest): ignored.
- If a user's top genre is one of these, use their next genre.

---

## Brand list

Count a brand if it appears in a film's production companies (TMDB) **or** US distributors (Wikidata). Each brand counts once per film. No big studios (Warner Bros., Universal, Disney, etc.).

- **Distributors:** A24, Neon, MUBI, Janus Films, GKIDS, IFC Films, Magnolia, Sony Pictures Classics, Focus Features, Searchlight, Bleecker Street, Utopia
- **Producers:** Pixar, Marvel Studios, Lucasfilm, Blumhouse, Studio Ghibli, DreamWorks Animation, Illumination, Annapurna, Plan B, Legendary

A hand-edited override file fixes films where the data is missing or wrong.

---

## Backend (GitHub, no server)

### Data build: GitHub Actions, weekly

Builds one data file in the repo that browsers download. API keys used here are stored as GitHub secrets, never in public code. (The exceptions are the browser's TMDB and OMDb keys, below.) Results are cached in the repo, so each run only fetches new or changed films.

For the 80 most popular US theatrical releases in each month (TMDB popularity), from September 1 of the year before the recap year through December 31 of the recap year, plus every film on the Screen Unseen list and in the manual additions file. Less popular films are found by the live lookup instead. The number per month is a setting in `scripts/build-data.mjs`. The slow step (Rotten Tomatoes) stops after 3 hours so the run can save; the next run continues.

- **TMDB:** title, US release date, runtime, genres (backup), top 10 cast, directors, production companies, original language, US rating (certification), and whether it has the "based on novel or book" keyword
- **Wikidata:** US distributors
- **Rotten Tomatoes (scraped):** Tomatometer, audience score, and genres. The data build no longer uses OMDb (Dec 10); OMDb is now only the browser's fallback (see "Live lookups"). If scraping breaks, films have no scores and use TMDB genres until fixed.
- Brand matches from the list above
- Plus: manual additions file, brand override file

### Live lookups

Films not in the data file (re-releases, older films, TV screenings) are looked up on TMDB from the browser, without scores. If TMDB finds nothing, OMDb is tried (owner, Dec 10); it also knows TV shows and episodes and gives the Tomatometer. A TV ticket covering two episodes ("Episodes 3 & 4") adds both runtimes and counts as one showing; each screening counts separately. Both keys (`TMDB_BROWSER_KEY`, `OMDB_BROWSER_KEY`) are visible in the site code and can be replaced if misused. Results are saved in the user's browser so each title is looked up once.

### Theater locations

A file of AMC theater coordinates, built from three sources in order:

1. **AMC's own theater list** (554 US theaters with coordinates, collected from amctheatres.com on March 17, 2024), from [github.com/stiles/locations](https://github.com/stiles/locations) under the MIT License. Saved as `data/amc-theaters-list.csv`.
2. **OpenStreetMap** adds AMCs the list doesn't have, such as theaters opened since 2024 (credit required if any are used). Duplicates are caught by name only, never by distance, because some AMCs (like the three in Burbank) are a block apart. Name matching ignores "AMC", "Theatres", "Dine-In", and leading brand words AMC has dropped or added ("Loews", "Classic", "Showplace", "Star"). Tickets are matched to theaters the same way.
3. **Hand fixes** in `data/theaters-manual.json` win over both.

It includes the three Burbank theaters and AMC Kips Bay 15 (closed in 2026), since badges depend on them.

### Screen Unseen list

- Source: the running list in the body of the weekly "AMC Screen Unseen Megathread" posts on r/AMCsAList, maintained by u/AKnightOfTheNew.
- Entry format: `99.A Talent For Murder -R - Bleecker Street - Oct 12 2026`, with runtimes and a "Scream Unseen" tag underneath for horror. Unrevealed entries look like `107.Rated R - 1h58m - Dec 7 2026`.
- **List file:** `data/screen-unseen.csv`, built from the owner's log of entries #61–109 (Nov 10, 2025 to Dec 21, 2026). Columns: number, date, type (screen/scream), title, rating, distributor, reported and actual runtime in minutes, status (revealed / unrevealed / needs check), TMDB ID, notes.
  - TMDB IDs are filled in by the data build (title + date lookup) and proposed in a pull request for the owner to check.
  - Entries still to fix: **#107** (Dec 7, 2026, "Ink," Netflix) is from comments and needs confirming; **#108** and **#109** are upcoming.
  - Unrevealed entries trigger the "What did you see?" prompt for matching tickets.
- **Going forward:** the owner adds new entries to `data/screen-unseen.csv` by hand for the rest of 2026 (decided Dec 9, 2026). The weekly data build turns the CSV into the site's file. The megathread parser and issue-form workflow were removed (Dec 10).
- Parser must handle: the body being updated days after the screening, two screenings on one date (match on date **and** Screen vs. Scream), varied date formats ("Sept," "January 05"), missing spaces, mismatched range labels. Match on the title–rating–distributor–date pattern, not the numbers.
- Assume each screening is the same film nationwide.
- Screen Unseen tickets count as the real movie for all stats and as a special screening.

### Missing-movie and missing-theater reports

1. The app sends reports (title, date, theater; nothing personal) to a **Google Apps Script** web app attached to a Google Sheet. The script rejects junk and duplicates.
2. A **GitHub Action** reads new rows on a schedule (through the same Apps Script, protected by a secret token stored in GitHub secrets), looks each up on TMDB, and opens a **pull request** adding them to the manual additions file, with TMDB links. Uncertain or unmatched entries are listed as "needs manual check."
3. The owner reviews and merges.

Requires the repo setting "Allow GitHub Actions to create pull requests."

---

## Storage

Everything is saved in the user's browser (IndexedDB): extracted tickets, corrections, settings, and lookups. Uploaded images are not kept after reading. No backup/restore button. Note: Safari on iPhone may clear saved data after about 7 days without a visit unless the site is added to the Home Screen.

---

## Credits (footer)

- Not affiliated with AMC Theatres.
- "This product uses the TMDB API but is not endorsed or certified by TMDB." (Check TMDB's attribution rules for logo use when building the footer.)
- Theater list from AMC via Matt Stiles' locations project (MIT License), and "© OpenStreetMap contributors" for any locations from OpenStreetMap.
- "Screen Unseen list compiled by u/AKnightOfTheNew on r/AMCsAList."

---

## Build order

Work that doesn't depend on card designs comes first.

1. Repo, GitHub Pages, and the weekly data build (TMDB, Wikidata, Rotten Tomatoes, brands, override files).
2. TMDB IDs for the Screen Unseen list file, plus the issue-form Action.
3. Upload modules and parsers (needs sample screenshots and PDFs).
4. Review screen.
5. Stats engine, with tests on sample ticket sets.
6. Cards with placeholder styling, save and share.
7. Missing-movie reports (Apps Script and the PR Action).
8. Theater coordinates file and the map.
9. Rotten Tomatoes scraping.
10. Swap in the real card designs once they exist.

---

## What the owner needs to send

- **Sample screenshots:** phone app list view and website grid view, ideally including a 2-ticket order, an Entourage order, an A-List ticket, a Screen Unseen ticket, a special screening, and a refunded or cancelled ticket if any exist. Names or order numbers can be blurred.
- **Sample PDFs,** and where users get them (order confirmation emails? a download from the AMC site?).
- **GitHub repo name.** API keys (TMDB) go straight into GitHub secrets, not into chat.

---

## Still open

- **Design motif:** popcorn, popcorn kernels, and popcorn buckets.
- **Design direction (Dec 9, 2026):** the owner's cover design as is; for the cards, Design B's gradient look plus the owner's Canva graphics (popcorn bucket character, popcorn photos, kernel, bucket, icons, rosette, salt shaker); the map in Design A's style but in the new colors. Her palette: pink #FD9DC3, lavender #8E8DF3, royal blue #2438C8, cerulean #026BB4, mint #8EE0BE, cream #FFF3DB, navy #1B1240, red-orange #E8472B, orange #FFB86B. Fonts (owner, Dec 9): Fraunces for card titles and the "Popped" wordmark, Syne for text that accents a title (e.g. the type name, "#1 Fan", the genre line), Oswald for numbers and names, IBM Plex Mono for labels, Work Sans for body text. Colors and backgrounds follow Design B's gradients and glows; text meets WCAG contrast at phone size. The popcorn bucket character is her animated GIF. Saved cards are only still images (PNG) or animated GIFs, never video (owner, Dec 9); which one card 9 uses is still open, so for now every card saves as a PNG with the still popcorn guy, and he moves only on screen. The site's own screens (upload, review, recap) use the cards' colors and fonts.
- **Site address:** not chosen. The owner may buy popped.fyi; don't show it yet.
- **Badges:** placement on the last card not decided.
- **Fonts the owner likes:** Fraunces, Syne, Oswald, IBM Plex Mono, Work Sans. All five are free Google Fonts under the SIL Open Font License, so they can be stored in the repo and used for any text, including text that changes. All have the characters the cards need (¿, ×, ·, accented letters). None has emoji or Japanese, so those need a backup font.
- **Card designs** (the owner is making them). When sending: give the size (1080×1920 for Stories), use sample text for changing parts ("47 MOVIES," "[TOP THEATER]"), include a long-title example, list fonts and hex codes, and send background images separately.
- Confirm the simple styled map look once designs exist.
- Moviegoer type thresholds, to be adjusted after testing.

### Decisions needed (the code uses the default until decided)

1. **Types that can't score much above 1.** Free From the Riffraff and Focused on that Credit still rarely win under ratio scoring. Burbank and Kips Bay moved to badges instead (Dec 9). **(default: no change for the rest)**
2. **Accessibility Queen threshold.** **(default: 3+ viewings)**
3. **Recap period labels.** The two choices currently read "January through December 2026" and "December 2025 through November 2026" (draft copy).

### Decided

- **Spelling:** "No Plebeians, thanks" (Dec 9, 2026).
- **Card numbers and slugs (owner, Dec 10, 2026):** 01 title (the cover), 02 intro, 03 calendar, 04 streaks, 05a theaters (map, several theaters), 05b theater-fan (#1 Fan, one theater), 06 faves, 07 genres, 08 special, 09 types. A recap shows 5a or 5b, not both. Used for card ids, saved file names (fixed numbers, e.g. popped-2026-05a-theaters.png), recap keys, styles, and the Figma file.
- **Badges on card 9:** Burbank Trinity, As Nolan Intended (The Odyssey in IMAX 70mm; "As Nolan Truly Intended" at Universal CityWalk), Saw 4+ films in one week, Saw a movie outside CA and NY (draft label), The Ringleader (qualified for the type but another type won), Went to the Kips Bay AMC before it closed (Dec 9, 2026).
- **The Ringleader vs. Better with Company (was It's Better with Friends):** when both qualify, The Ringleader takes Friends' place with the higher of the two scores (owner, Dec 9, 2026).
- **Live TMDB lookups:** yes, with OMDb as the fallback. Separate browser keys go in the site code (see "Live lookups" under Backend).
- **Double features and marathons:** each film counts as a movie; the ticket counts as one special screening.
- **Card 2 (Kernels of Truth):** a 2×6 month grid and a day-of-week grid replace the calendar heat map (Dec 9, 2026).
- **A24 type:** "A24 Cult Member," qualifies at 10+ A24 viewings (repeats count).
- **Fallback type:** "A Simple Film Enjoyer" (was "Ya Basic"), with fixed text (see Moviegoer types). It no longer uses the top-genre line.
- **Type order (for ties):** An A-List Legend, First in Line Fan, A24 Cult Member, Better with Company, The Ringleader (added Dec 9, 2026; spot is a placeholder), I Like What I Like, Man, The Gambler, Better than the Book, ¿Dónde está la biblioteca?, Free From the Riffraff, No Place Like Home, HAGS, Keeping it Clean, Accessibility Queen, Focused on that Credit; fallback A Simple Film Enjoyer.
- **Type names (owner, Dec 10, 2026, from her Figma edits):** A-List Legend → An A-List Legend; First in Line → First in Line Fan; It's Better with Friends → Better with Company; I Like What I Like → I Like What I Like, Man; No Plebeians, thanks → Free From the Riffraff; There's No Place Like Home → No Place Like Home; Accessibility Rocks! → Accessibility Queen; I Want That Giftcard → Focused on that Credit; Ya Basic → A Simple Film Enjoyer. Code uses each type's fixed `id` (the old name's slug), so names can change without breaking anything; type pictures are `web/type-art/<id>.svg`.
- **The Way Nolan Intended is no longer a type** (owner, Dec 10, 2026): Nolan is a badge only (As Nolan Intended / As Nolan Truly Intended).
- **Seen with company** now appears only in the "Better with Company" type text (dropped from card 1 on Dec 9, 2026). It still matters for that type, so the review screen keeps its checkbox.
- **Genres** have their own card (6), after Faves. Removed from card 2 and the Faves card.
