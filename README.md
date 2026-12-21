# Pitchside Insider: football news site

A fast, SEO-ready football news site that pulls the latest soccer news and scores from ESPN's public API. No packages to install: it only needs Node.js 18 or newer.

## Run it

```
node server.js
```

Then open http://localhost:3000.

## Settings (environment variables)

| Variable | What it does | Default |
|---|---|---|
| `SITE_URL` | Your live domain, used in canonical links, the sitemap and social cards. **Set this before going live.** | `http://localhost:3000` |
| `SITE_NAME` | Brand name shown across the site | `Pitchside Insider` |
| `PORT` | Port to listen on | `3000` |
| `CACHE_MINUTES` | How long ESPN data is cached before refreshing | `10` |
| `TIPS_CACHE_MINUTES` | How long betting tips are cached before refreshing | `30` |
| `SITE_TIMEZONE` / `SITE_TIMEZONE_LABEL` | Time zone for tip kick-off times | `Africa/Nairobi` / `EAT` |

Example: `SITE_URL=https://yoursite.com SITE_NAME="My Football Site" node server.js`

## Pages

- `/` homepage: scores ticker, top stories, latest news, a section for each league, and a sidebar
- `/news`: all news, paged · `/news/premier-league`, `/news/la-liga` and the other leagues: news for one league
- `/news/<headline>-<id>`: article page with the featured image, summary, "At a glance" facts, related stories and a link to the full story
- `/tips`: betting tips today: Bet of the Day, top picks, daily accumulator, AI predictions and a graded track record
- `/reports` and `/match/<teams>-<id>`: match reports for every finished game from the last 6 days, written by the site from match data (score, goals, cards, stats, venue)
- `/preview/<teams>-<date>`: a preview page for every match with a tip, with what the pick means, how its odds compare with the model, and team form
- `/scores`: live scores and fixtures (refreshes itself every minute while matches are live)
- `/sitemap.xml` (with Google News and image tags), `/rss.xml`, `/robots.txt`

Leagues are listed at the top of `lib/espn.js`. Add or remove them there (ESPN codes such as `eng.1`, `esp.1`, `uefa.champions`).

## SEO built in

- A keyword-rich `<title>` and a meta description on every page, plus canonical URLs and readable headline slugs
- Open Graph and Twitter cards that use the featured image
- Schema.org `NewsArticle`, `BreadcrumbList`, `CollectionPage` and `WebSite` data
- A news sitemap for stories from the last 48 hours, with image sitemap entries
- Lazy-loaded images with fixed sizes (good Core Web Vitals) and server-rendered HTML that search engines can read without JavaScript

## Betting tips

`/tips` (and the Bet of the Day box on the homepage) is built live from three open GitHub sources, refreshed every 30 minutes:

- **[st0jka/superior-tips-predictions-dataset](https://github.com/st0jka/superior-tips-predictions-dataset)** (CC-BY 4.0) for the Bet of the Day, top picks, daily accumulator and 30-day track record. CC-BY requires credit, which the page gives. Don't remove it.
- **[karidasd/over-under-predictions](https://github.com/karidasd/over-under-predictions)** for AI over/under 2.5 signals.
- **[karidasd/football-predictions](https://github.com/karidasd/football-predictions)** for AI 1X2, GG/NG and goals predictions.

The two karidasd sections only appear on days those projects publish upcoming matches. "Bet at…" buttons use the first bookmaker in `data/bookmakers.json`.

## Bookmakers

Featured bookmakers, the comparison page (`/bookmakers`) and each review page (`/bookmakers/<id>`) all come from `data/bookmakers.json`:

- **`url`**: where every Bet Now / Visit button goes. Swap in your affiliate links.
- **`rating`**: your own score out of 5. Leave it as `null` to hide the stars.
- **`logo`**: a logo URL, or a file you add to `public/logos/` (e.g. `/logos/odibets.png`). If there's no logo, or it fails to load, a text logo in the brand's colours is shown instead.
- **`offer`**, **`highlights`**, **`review`**, **`pros`**, **`cons`**: edit them whenever an offer changes.

The order in the file is the order on the site. Changes show up without a restart. Outbound bookmaker links use `rel="sponsored nofollow"`, as Google requires for affiliate links.

## Adding your own writing ("Our take")

Original writing is what helps a news site rank. Open `data/editorial.json` and add an entry keyed by the number at the end of an article's URL. Your text then appears as an "Our take" section on that story. No restart is needed.

## Notes

- Headlines, short summaries and images come from ESPN. Each article says so and links to the full story on ESPN. ESPN's API is unofficial and undocumented, so it can change without warning. If a request fails, the site keeps showing the last data it fetched.
- Deploy it anywhere that runs Node (Render, Railway, Fly.io, a VPS) and put a CDN in front of it if you can. The pages already send cache headers.
