// Fetches soccer news and scores from ESPN's public site API, with an in-memory cache.
const fs = require('fs');
const path = require('path');

const BASE = 'https://site.api.espn.com/apis/site/v2/sports/soccer';
const CACHE_MS = Number(process.env.CACHE_MINUTES || 10) * 60 * 1000;
const FIXTURES = process.env.ESPN_FIXTURE_DIR; // offline testing only

const LEAGUES = [
  { slug: 'premier-league', code: 'eng.1', name: 'Premier League', short: 'EPL' },
  { slug: 'champions-league', code: 'uefa.champions', name: 'Champions League', short: 'UCL' },
  { slug: 'la-liga', code: 'esp.1', name: 'La Liga', short: 'LaLiga' },
  { slug: 'serie-a', code: 'ita.1', name: 'Serie A', short: 'Serie A' },
  { slug: 'bundesliga', code: 'ger.1', name: 'Bundesliga', short: 'BUN' },
  { slug: 'ligue-1', code: 'fra.1', name: 'Ligue 1', short: 'L1' },
  { slug: 'europa-league', code: 'uefa.europa', name: 'Europa League', short: 'UEL' },
  { slug: 'championship', code: 'eng.2', name: 'Championship', short: 'EFL' },
  { slug: 'mls', code: 'usa.1', name: 'MLS', short: 'MLS' }
];
const bySlug = Object.fromEntries(LEAGUES.map(l => [l.slug, l]));

const cache = new Map();

async function getJSON(url, fixtureName, ttl = CACHE_MS) {
  const hit = cache.get(url);
  if (hit && Date.now() - hit.at < ttl) return hit.data;
  let data;
  try {
    if (FIXTURES) {
      const f = path.join(FIXTURES, fixtureName);
      data = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : {};
    } else {
      const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (news site)' }, signal: AbortSignal.timeout(8000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      data = await res.json();
    }
    cache.set(url, { at: Date.now(), data });
    return data;
  } catch (err) {
    console.warn(`[espn] ${url}: ${err.message}`);
    return hit ? hit.data : {}; // serve stale data if we have it
  }
}

function slugify(s) {
  return String(s || '')
    .normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
    .slice(0, 80).replace(/-+$/, '');
}

function pickImage(images = []) {
  const usable = images.filter(i => i && i.url);
  if (!usable.length) return null;
  // Prefer the widest landscape image (best for cards and og:image).
  const best = usable.slice().sort((a, b) => (b.width || 0) - (a.width || 0))[0];
  return { url: best.url, width: best.width || 1200, height: best.height || 675, alt: best.name || best.caption || '', credit: best.credit || 'ESPN' };
}

function normaliseArticle(a, league) {
  const teams = (a.categories || []).filter(c => c.type === 'team' && c.description).map(c => c.description);
  const athletes = (a.categories || []).filter(c => c.type === 'athlete' && c.description).map(c => c.description);
  return {
    id: String(a.id),
    slug: `${slugify(a.headline)}-${a.id}`,
    headline: a.headline || '',
    description: a.description || '',
    published: a.published || a.lastModified,
    modified: a.lastModified || a.published,
    type: a.type || 'Story',
    byline: a.byline || '',
    image: pickImage(a.images),
    sourceUrl: a.links && a.links.web && a.links.web.href,
    league,
    teams: [...new Set(teams)].slice(0, 4),
    athletes: [...new Set(athletes)].slice(0, 4)
  };
}

async function leagueNews(league, limit = 20) {
  const data = await getJSON(`${BASE}/${league.code}/news?limit=${limit}`, `news-${league.code}.json`);
  return (data.articles || [])
    .filter(a => a.id && a.headline && a.type !== 'Media')
    .map(a => normaliseArticle(a, league));
}

// All leagues merged, newest first, de-duplicated by id.
async function allNews() {
  const lists = await Promise.all(LEAGUES.map(l => leagueNews(l)));
  const seen = new Map();
  for (const list of lists) for (const a of list) if (!seen.has(a.id)) seen.set(a.id, a);
  return [...seen.values()].sort((a, b) => new Date(b.published) - new Date(a.published));
}

async function findArticle(id) {
  return (await allNews()).find(a => a.id === id) || null;
}

async function scoreboard(league) {
  const data = await getJSON(`${BASE}/${league.code}/scoreboard`, `scoreboard-${league.code}.json`);
  return (data.events || []).map(ev => {
    const comp = (ev.competitions || [])[0] || {};
    const side = ha => {
      const c = (comp.competitors || []).find(x => x.homeAway === ha) || {};
      const t = c.team || {};
      return { name: t.shortDisplayName || t.displayName || '', abbr: t.abbreviation || '', logo: t.logo || '', score: c.score ?? '' };
    };
    const st = (ev.status && ev.status.type) || {};
    return { id: ev.id, date: ev.date, state: st.state || 'pre', detail: st.shortDetail || st.detail || '', home: side('home'), away: side('away'), league };
  });
}

async function allScores() {
  const lists = await Promise.all(LEAGUES.slice(0, 6).map(l => scoreboard(l)));
  const order = { in: 0, pre: 1, post: 2 };
  return lists.flat().sort((a, b) => (order[a.state] - order[b.state]) || (new Date(a.date) - new Date(b.date)));
}

// Raw scoreboard events for one league on one day (YYYYMMDD). Past days change rarely, so cache them longer.
async function rawScoreboard(league, ymd) {
  const isToday = ymd === new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const data = await getJSON(`${BASE}/${league.code}/scoreboard?dates=${ymd}`, `scoreboard-${league.code}-${ymd}.json`, isToday ? 10 * 60e3 : 3 * 3600e3);
  return (data.events || []).map(ev => ({ ev, league }));
}

module.exports = { LEAGUES, bySlug, leagueNews, allNews, findArticle, scoreboard, allScores, slugify, rawScoreboard };
