// Pitchside Insider: a zero-dependency Node.js news site (Node 18+).
// Run: node server.js   then open http://localhost:3000
const http = require('http');
const fs = require('fs');
const path = require('path');
const espn = require('./lib/espn');
const view = require('./lib/render');
const bm = require('./lib/bookmakers');
const tips = require('./lib/tips');
const reportsLib = require('./lib/reports');
const previewsLib = require('./lib/previews');
const withWriteups = list => list.map(m => ({ m, w: reportsLib.write(m) }));

const PORT = Number(process.env.PORT || 3000);
const PER_PAGE = 24;
const PUBLIC = path.join(__dirname, 'public');
const EDITORIAL = path.join(__dirname, 'data', 'editorial.json');
const TYPES = { '.jpg': 'image/jpeg', '.webmanifest': 'application/manifest+json', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.webp': 'image/webp' };

function editorialFor(id) {
  try { return JSON.parse(fs.readFileSync(EDITORIAL, 'utf8'))[id] || ''; } catch { return ''; }
}

function send(res, status, body, type = 'text/html; charset=utf-8', maxAge = 120) {
  res.writeHead(status, {
    'Content-Type': type,
    'Cache-Control': `public, max-age=${maxAge}, stale-while-revalidate=600`,
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin'
  });
  res.end(body);
}

async function route(req, res) {
  const url = new URL(req.url, 'http://x');
  const p = url.pathname.replace(/\/+$/, '') || '/';
  const leagues = espn.LEAGUES;

  if (p === '/') {
    const [news, scores, tipsToday, reps] = await Promise.all([espn.allNews(), espn.allScores(), tips.superiorToday().catch(() => null), reportsLib.reports().catch(() => [])]);
    return send(res, 200, view.home({ news, scores, leagues, bookmakers: bm.all(), tipsToday, reports: withWriteups(reps.slice(0, 6)) }));
  }

  if (p === '/reports') return send(res, 200, view.reportsHub({ items: withWriteups(await reportsLib.reports()), leagues }), undefined, 300);
  if (/^\/match\/[a-z0-9-]+-\d+$/.test(p)) {
    const key = p.split('/')[2];
    const m = await reportsLib.findReport(key.match(/-(\d+)$/)[1]);
    if (!m) return send(res, 404, view.notFound({ leagues }), undefined, 60);
    const url = view.matchUrl(m);
    if (url !== p) { res.writeHead(301, { Location: url }); return res.end(); }
    const more = withWriteups((await reportsLib.reports()).filter(x => x.id !== m.id && x.league.code === m.league.code).slice(0, 4));
    return send(res, 200, view.reportPage({ m, w: reportsLib.write(m), more, bookmakers: bm.all(), leagues }), undefined, 600);
  }
  if (/^\/preview\/[a-z0-9-]+$/.test(p)) {
    const pv = await previewsLib.findPreview(p.split('/')[2]);
    if (!pv) return send(res, 404, view.notFound({ leagues }), undefined, 60);
    return send(res, 200, view.previewPage({ p: pv, explain: previewsLib.explain, bookmakers: bm.all(), leagues }), undefined, 300);
  }
  if (p === '/tips') return send(res, 200, view.tipsPage({ tips: await tips.all(), bookmakers: bm.all(), leagues }), undefined, 300);
  if (p === '/bookmakers') return send(res, 200, view.bookmakersPage({ bookmakers: bm.all(), leagues }), undefined, 300);
  if (/^\/bookmakers\/[a-z0-9-]+$/.test(p)) {
    const b = bm.find(p.split('/')[2]);
    if (!b) return send(res, 404, view.notFound({ leagues }), undefined, 60);
    return send(res, 200, view.reviewPage({ b, bookmakers: bm.all(), leagues, news: await espn.allNews() }), undefined, 300);
  }

  if (p === '/news' || /^\/news\/[a-z0-9-]+$/.test(p)) {
    const key = p.split('/')[2];
    const league = key ? espn.bySlug[key] : null;

    if (key && !league) {
      // An article: /news/<headline-slug>-<id>
      const id = (key.match(/-(\d+)$/) || [])[1];
      const a = id && await espn.findArticle(id);
      if (!a) return send(res, 404, view.notFound({ leagues }), undefined, 60);
      if (a.slug !== key) { res.writeHead(301, { Location: `/news/${a.slug}` }); return res.end(); }
      const related = (await espn.allNews()).filter(r => r.league.code === a.league.code && r.id !== a.id).slice(0, 6);
      return send(res, 200, view.article({ a, related, editorial: editorialFor(a.id), leagues, bookmakers: bm.all() }), undefined, 600);
    }

    const all = league ? await espn.leagueNews(league, 50) : await espn.allNews();
    const pages = Math.max(1, Math.ceil(all.length / PER_PAGE));
    const page = Math.min(pages, Math.max(1, parseInt(url.searchParams.get('page') || '1', 10) || 1));
    return send(res, 200, view.newsHub({ news: all.slice((page - 1) * PER_PAGE, page * PER_PAGE), league, leagues, page, pages }));
  }

  if (p === '/scores') {
    const groups = await Promise.all(leagues.slice(0, 6).map(async l => ({ league: l, matches: await espn.scoreboard(l) })));
    return send(res, 200, view.scoresPage({ groups, leagues }), undefined, 30);
  }

  if (p === '/rss.xml') return send(res, 200, view.rss(await espn.allNews()), 'application/rss+xml; charset=utf-8', 300);
  if (p === '/sitemap.xml') return send(res, 200, view.sitemap(await espn.allNews(), leagues, bm.all(), [...(await reportsLib.reports().catch(() => [])).map(view.matchUrl), ...(await previewsLib.previews().catch(() => [])).map(x => '/preview/' + x.slug)]), 'application/xml; charset=utf-8', 600);
  if (p === '/robots.txt') return send(res, 200, `User-agent: *\nAllow: /\nSitemap: ${view.SITE.url}/sitemap.xml\n`, 'text/plain; charset=utf-8', 86400);

  // Static files
  const file = path.normalize(path.join(PUBLIC, p));
  if (file.startsWith(PUBLIC + path.sep) && fs.existsSync(file) && fs.statSync(file).isFile()) {
    return send(res, 200, fs.readFileSync(file), TYPES[path.extname(file)] || 'application/octet-stream', 86400);
  }
  return send(res, 404, view.notFound({ leagues }), undefined, 60);
}

http.createServer((req, res) => {
  route(req, res).catch(err => { console.error(err); send(res, 500, 'Something went wrong.', 'text/plain', 0); });
}).listen(PORT, () => console.log(`${view.SITE.name} running at http://localhost:${PORT}`));
