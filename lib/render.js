// HTML templates. Everything from the API is escaped before it reaches the page.
const SITE = {
  name: process.env.SITE_NAME || 'Pitchside Insider',
  url: (process.env.SITE_URL || 'http://localhost:3000').replace(/\/$/, ''),
  tagline: 'Football news, predictions & transfer rumours'
};

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clip = (s, n) => { s = String(s || '').trim(); return s.length <= n ? s : s.slice(0, n - 1).replace(/\s+\S*$/, '') + '…'; };
const jsonLd = obj => `<script type="application/ld+json">${JSON.stringify(obj).replace(/</g, '\\u003c')}</script>`;

function ago(iso) {
  const m = Math.round((Date.now() - new Date(iso)) / 60000);
  if (!isFinite(m)) return '';
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} hr${h > 1 ? 's' : ''} ago`;
  const d = Math.round(h / 24);
  return d < 7 ? `${d} day${d > 1 ? 's' : ''} ago` : new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}
const longDate = iso => new Date(iso).toLocaleString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'UTC' }) + ' UTC';
const articleUrl = a => `/news/${a.slug}`;

function layout({ title, description, canonical, image, type = 'website', head = '', body, leagues, active = '' }) {
  const full = canonical ? SITE.url + canonical : SITE.url;
  const nav = [['/', 'Home'], ['/news', 'News'], ['/scores', 'Scores'], ['/news/premier-league', 'Premier League'], ['/news/champions-league', 'Champions League'], ['/news/la-liga', 'La Liga']];
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${esc(full)}">
<meta name="robots" content="index, follow, max-image-preview:large">
<meta property="og:site_name" content="${esc(SITE.name)}">
<meta property="og:type" content="${type}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${esc(full)}">
${image ? `<meta property="og:image" content="${esc(image.url)}"><meta property="og:image:width" content="${image.width}"><meta property="og:image:height" content="${image.height}">` : ''}
<meta name="twitter:card" content="${image ? 'summary_large_image' : 'summary'}">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(description)}">
${image ? `<meta name="twitter:image" content="${esc(image.url)}">` : ''}
<link rel="alternate" type="application/rss+xml" title="${esc(SITE.name)} news" href="/rss.xml">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@600;700;800&family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/styles.css">
${head}
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
<header class="site-header">
  <div class="wrap bar">
    <a class="logo" href="/" aria-label="${esc(SITE.name)} home">
      <svg width="34" height="34" viewBox="0 0 34 34" aria-hidden="true"><circle cx="17" cy="17" r="15" fill="none" stroke="#19C37D" stroke-width="2.5"/><path d="M17 8l6 4.5-2.3 7h-7.4L11 12.5z" fill="#19C37D"/></svg>
      <span>${esc(SITE.name.split(' ')[0])}<b> ${esc(SITE.name.split(' ').slice(1).join(' '))}</b></span>
    </a>
    <nav class="main-nav" aria-label="Main">
      ${nav.map(([h, l]) => `<a href="${h}"${active === h ? ' aria-current="page"' : ''}>${l}</a>`).join('')}
    </nav>
  </div>
  <div class="pills"><div class="wrap">
    ${leagues.map(l => `<a href="/news/${l.slug}"${active === '/news/' + l.slug ? ' aria-current="page"' : ''}>${esc(l.name)}</a>`).join('')}
  </div></div>
  <div class="notice">18+ only · Commercial content · T&amp;Cs apply · Please gamble responsibly · <a href="https://www.begambleaware.org" rel="nofollow noopener">BeGambleAware.org</a></div>
</header>
<main id="main" class="wrap">
${body}
</main>
<footer class="site-footer"><div class="wrap foot">
  <div><div class="logo-text">${esc(SITE.name)}</div><p>18+ only. Gambling can be addictive. Please play responsibly.<br>News headlines, summaries and images courtesy of ESPN; each story links to the original.<br>© ${new Date().getFullYear()} ${esc(SITE.name)}.</p></div>
  <nav aria-label="Footer"><a href="/news">All news</a><a href="/scores">Scores</a><a href="/rss.xml">RSS feed</a><a href="/sitemap.xml">Sitemap</a><a href="#">About us</a><a href="#">Contact</a></nav>
</div></footer>
<script src="/app.js" defer></script>
</body>
</html>`;
}

function card(a, { big = false, eager = false } = {}) {
  const img = a.image
    ? `<img src="${esc(a.image.url)}" alt="${esc(a.image.alt || a.headline)}" width="${a.image.width}" height="${a.image.height}" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async">`
    : `<div class="noimg" aria-hidden="true">${esc(a.league.short)}</div>`;
  return `<article class="card${big ? ' big' : ''}">
  <a href="${articleUrl(a)}" class="card-link">
    <div class="thumb">${img}<span class="tag">${esc(a.league.name)}</span></div>
    <div class="card-body">
      <h3>${esc(a.headline)}</h3>
      ${big || a.description ? `<p>${esc(clip(a.description, big ? 220 : 120))}</p>` : ''}
      <div class="meta"><time datetime="${esc(a.published)}">${ago(a.published)}</time>${a.teams.length ? ' · ' + esc(a.teams.slice(0, 2).join(', ')) : ''}</div>
    </div>
  </a>
</article>`;
}

function scoreRow(m) {
  const live = m.state === 'in';
  const team = t => `<span class="team">${t.logo ? `<img src="${esc(t.logo)}" alt="" width="22" height="22" loading="lazy">` : ''}${esc(t.name)}</span>`;
  const mid = m.state === 'pre'
    ? `<span class="ko">${new Date(m.date).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' })} UTC</span>`
    : `<span class="sc">${esc(m.home.score)} – ${esc(m.away.score)}</span>`;
  return `<li class="match${live ? ' live' : ''}"><span class="lg">${esc(m.league.short)}</span>${team(m.home)}${mid}${team(m.away)}<span class="st">${live ? '<i class="dot" aria-hidden="true"></i>' : ''}${esc(m.detail)}</span></li>`;
}

function scoresStrip(matches) {
  if (!matches.length) return '';
  return `<section class="ticker" aria-label="Live scores and fixtures"><div class="ticker-track">${matches.slice(0, 14).map(m =>
    `<a href="/scores" class="tick${m.state === 'in' ? ' live' : ''}"><span>${esc(m.home.abbr || m.home.name)} ${m.state === 'pre' ? 'v' : esc(m.home.score) + '–' + esc(m.away.score)} ${esc(m.away.abbr || m.away.name)}</span><small>${esc(m.detail)}</small></a>`).join('')}</div></section>`;
}

function home({ news, scores, leagues }) {
  const [lead, ...rest] = news;
  const top = rest.slice(0, 4);
  const latest = rest.slice(4, 16);
  const byLeague = leagues.slice(0, 4).map(l => ({ l, items: news.filter(a => a.league.code === l.code).slice(0, 4) })).filter(x => x.items.length);
  const body = `
${scoresStrip(scores)}
<h1 class="page-title">Football news, scores &amp; transfer talk</h1>
<p class="lede">The latest stories from the Premier League, Champions League and across Europe, updated through the day.</p>
${lead ? `<section class="hero-grid" aria-label="Top stories">${card(lead, { big: true, eager: true })}<div class="stack">${top.map(a => card(a)).join('')}</div></section>` : '<p class="empty">News is loading. Please refresh in a minute.</p>'}
<div class="cols">
  <section class="col-main" aria-labelledby="latest-h">
    <div class="sec-head"><h2 id="latest-h">Latest news</h2><a href="/news">All news →</a></div>
    <div class="grid">${latest.map(a => card(a)).join('')}</div>
    ${byLeague.map(({ l, items }) => `<div class="sec-head"><h2>${esc(l.name)}</h2><a href="/news/${l.slug}">More ${esc(l.name)} news →</a></div><div class="grid">${items.map(a => card(a)).join('')}</div>`).join('')}
  </section>
  <aside class="col-side">
    <section class="box dark"><h2>Scores &amp; fixtures</h2>${scores.length ? `<ul class="mini-scores">${scores.slice(0, 8).map(scoreRow).join('')}</ul>` : '<p>No matches today.</p>'}<a class="more" href="/scores">All scores →</a></section>
    <section class="box"><h2>News by league</h2><ul class="links">${leagues.map(l => `<li><a href="/news/${l.slug}">${esc(l.name)}<span>›</span></a></li>`).join('')}</ul></section>
    <section class="box green"><h2>Play responsibly</h2><p>Set limits, never chase losses, and only bet what you can afford to lose. Free support at <a href="https://www.begambleaware.org" rel="nofollow noopener">BeGambleAware.org</a>.</p></section>
  </aside>
</div>`;
  return layout({
    title: `${SITE.name}: Football News, Scores & Transfer Rumours`,
    description: `Latest football news, live scores and transfer talk from the Premier League, Champions League, La Liga, Serie A, Bundesliga and more.`,
    canonical: '/', image: lead && lead.image, leagues, active: '/',
    head: jsonLd({ '@context': 'https://schema.org', '@type': 'WebSite', name: SITE.name, url: SITE.url }),
    body
  });
}

function newsHub({ news, league, leagues, page, pages }) {
  const name = league ? `${league.name} news` : 'Football news';
  const base = league ? `/news/${league.slug}` : '/news';
  const canonical = page > 1 ? `${base}?page=${page}` : base;
  const body = `
<nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a> › ${league ? `<a href="/news">News</a> › ${esc(league.name)}` : 'News'}</nav>
<h1 class="page-title">${esc(name)}</h1>
<p class="lede">${league ? `Every ${esc(league.name)} story in one place: team news, results, injuries and transfers.` : 'The latest stories from every major league, newest first.'}</p>
${news.length ? `<div class="grid wide">${news.map((a, i) => card(a, { eager: i < 2 })).join('')}</div>` : '<p class="empty">No stories right now. Please check back soon.</p>'}
${pages > 1 ? `<nav class="pager" aria-label="Pages">${page > 1 ? `<a rel="prev" href="${base}${page > 2 ? '?page=' + (page - 1) : ''}">← Newer</a>` : '<span></span>'}<span>Page ${page} of ${pages}</span>${page < pages ? `<a rel="next" href="${base}?page=${page + 1}">Older →</a>` : '<span></span>'}</nav>` : ''}`;
  return layout({
    title: `${name}${page > 1 ? ` – page ${page}` : ''} | ${SITE.name}`,
    description: league ? `Latest ${league.name} news: team news, results, injuries and transfer stories, updated throughout the day.` : 'Latest football news from the Premier League, Champions League and across Europe, updated throughout the day.',
    canonical, image: news[0] && news[0].image, leagues, active: base,
    head: jsonLd({ '@context': 'https://schema.org', '@type': 'CollectionPage', name, url: SITE.url + canonical,
      mainEntity: { '@type': 'ItemList', itemListElement: news.slice(0, 20).map((a, i) => ({ '@type': 'ListItem', position: i + 1, url: SITE.url + articleUrl(a) })) } }),
    body
  });
}

function article({ a, related, editorial, leagues }) {
  const title = `${clip(a.headline, 60)} | ${a.league.name} News`;
  const description = clip(a.description || a.headline, 155);
  const keywords = [a.league.name, ...a.teams, ...a.athletes];
  const body = `
<nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a> › <a href="/news">News</a> › <a href="/news/${a.league.slug}">${esc(a.league.name)}</a></nav>
<div class="cols">
<article class="col-main story">
  <header>
    <span class="tag inline">${esc(a.league.name)}</span>
    <h1>${esc(a.headline)}</h1>
    <p class="standfirst">${esc(a.description)}</p>
    <div class="byline">${a.byline ? `By ${esc(a.byline)} · ` : ''}<time datetime="${esc(a.published)}">${longDate(a.published)}</time>${a.modified && a.modified !== a.published ? ` · Updated <time datetime="${esc(a.modified)}">${ago(a.modified)}</time>` : ''}</div>
  </header>
  ${a.image ? `<figure class="feature"><img src="${esc(a.image.url)}" alt="${esc(a.image.alt || a.headline)}" width="${a.image.width}" height="${a.image.height}" fetchpriority="high"><figcaption>${esc(a.image.alt)}${a.image.alt ? ' · ' : ''}Photo: ${esc(a.image.credit)}</figcaption></figure>` : ''}
  ${editorial ? `<section class="our-take"><h2>Our take</h2>${editorial.split(/\n\s*\n/).map(p => `<p>${esc(p)}</p>`).join('')}</section>` : ''}
  <section class="facts" aria-label="At a glance">
    <h2>At a glance</h2>
    <dl>
      <div><dt>Competition</dt><dd><a href="/news/${a.league.slug}">${esc(a.league.name)}</a></dd></div>
      ${a.teams.length ? `<div><dt>Clubs</dt><dd>${esc(a.teams.join(', '))}</dd></div>` : ''}
      ${a.athletes.length ? `<div><dt>Players</dt><dd>${esc(a.athletes.join(', '))}</dd></div>` : ''}
      <div><dt>Published</dt><dd>${ago(a.published)}</dd></div>
    </dl>
  </section>
  ${a.sourceUrl ? `<a class="source-btn" href="${esc(a.sourceUrl)}" target="_blank" rel="noopener">Read the full story on ESPN →</a>` : ''}
  <div class="share" aria-label="Share">
    <span>Share:</span>
    <a href="https://twitter.com/intent/tweet?url=${encodeURIComponent(SITE.url + articleUrl(a))}&text=${encodeURIComponent(a.headline)}" target="_blank" rel="noopener">X</a>
    <a href="https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(SITE.url + articleUrl(a))}" target="_blank" rel="noopener">Facebook</a>
    <a href="https://wa.me/?text=${encodeURIComponent(a.headline + ' ' + SITE.url + articleUrl(a))}" target="_blank" rel="noopener">WhatsApp</a>
  </div>
</article>
<aside class="col-side">
  <section class="box"><h2>More ${esc(a.league.name)}</h2><div class="side-list">${related.map(r => `<a href="${articleUrl(r)}">${r.image ? `<img src="${esc(r.image.url)}" alt="" width="96" height="64" loading="lazy">` : ''}<span>${esc(r.headline)}<small>${ago(r.published)}</small></span></a>`).join('')}</div></section>
  <section class="box green"><h2>Play responsibly</h2><p>18+ only. Set limits and only bet what you can afford to lose. <a href="https://www.begambleaware.org" rel="nofollow noopener">BeGambleAware.org</a></p></section>
</aside>
</div>`;
  return layout({
    title, description, canonical: articleUrl(a), image: a.image, type: 'article', leagues, active: '/news/' + a.league.slug,
    head: `<meta property="article:published_time" content="${esc(a.published)}"><meta property="article:modified_time" content="${esc(a.modified)}"><meta property="article:section" content="${esc(a.league.name)}">${keywords.map(k => `<meta property="article:tag" content="${esc(k)}">`).join('')}`
      + jsonLd({ '@context': 'https://schema.org', '@type': 'NewsArticle', headline: clip(a.headline, 110), description,
        image: a.image ? [a.image.url] : undefined, datePublished: a.published, dateModified: a.modified,
        author: a.byline ? { '@type': 'Person', name: a.byline } : { '@type': 'Organization', name: 'ESPN' },
        publisher: { '@type': 'Organization', name: SITE.name, url: SITE.url },
        mainEntityOfPage: SITE.url + articleUrl(a), articleSection: a.league.name, keywords: keywords.join(', '),
        isBasedOn: a.sourceUrl })
      + jsonLd({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: SITE.url + '/' },
        { '@type': 'ListItem', position: 2, name: 'News', item: SITE.url + '/news' },
        { '@type': 'ListItem', position: 3, name: a.league.name, item: SITE.url + '/news/' + a.league.slug },
        { '@type': 'ListItem', position: 4, name: a.headline }] }),
    body
  });
}

function scoresPage({ groups, leagues }) {
  const body = `
<nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a> › Scores</nav>
<h1 class="page-title">Football scores &amp; fixtures</h1>
<p class="lede">Live scores, today's results and upcoming kick-offs. Times shown in UTC. The page refreshes itself every minute while matches are live.</p>
${groups.map(({ league, matches }) => `<section class="score-group"><div class="sec-head"><h2>${esc(league.name)}</h2><a href="/news/${league.slug}">${esc(league.name)} news →</a></div>${matches.length ? `<ul class="scores">${matches.map(scoreRow).join('')}</ul>` : '<p class="empty">No matches scheduled today.</p>'}</section>`).join('')}`;
  const anyLive = groups.some(g => g.matches.some(m => m.state === 'in'));
  return layout({
    title: `Football Scores Today: Live Results & Fixtures | ${SITE.name}`,
    description: 'Live football scores, results and fixtures for the Premier League, Champions League, La Liga, Serie A, Bundesliga and Ligue 1.',
    canonical: '/scores', leagues, active: '/scores',
    head: anyLive ? '<meta http-equiv="refresh" content="60">' : '',
    body
  });
}

function notFound({ leagues }) {
  return layout({ title: `Page not found | ${SITE.name}`, description: 'This page could not be found.', canonical: '/404', leagues,
    head: '<meta name="robots" content="noindex">',
    body: `<h1 class="page-title">Page not found</h1><p class="lede">This story may have dropped out of the news feed. <a href="/news">Browse the latest news →</a></p>` });
}

function rss(news) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:media="http://search.yahoo.com/mrss/"><channel>
<title>${esc(SITE.name)}</title><link>${SITE.url}</link><description>${esc(SITE.tagline)}</description>
${news.slice(0, 40).map(a => `<item><title>${esc(a.headline)}</title><link>${SITE.url}${articleUrl(a)}</link><guid isPermaLink="true">${SITE.url}${articleUrl(a)}</guid><pubDate>${new Date(a.published).toUTCString()}</pubDate><description>${esc(a.description)}</description><category>${esc(a.league.name)}</category>${a.image ? `<media:content url="${esc(a.image.url)}" medium="image"/>` : ''}</item>`).join('\n')}
</channel></rss>`;
}

function sitemap(news, leagues) {
  const urls = [['/', 'hourly'], ['/news', 'hourly'], ['/scores', 'always'], ...leagues.map(l => [`/news/${l.slug}`, 'hourly'])];
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:news="http://www.google.com/schemas/sitemap-news/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
${urls.map(([u, f]) => `<url><loc>${SITE.url}${u}</loc><changefreq>${f}</changefreq></url>`).join('\n')}
${news.map(a => `<url><loc>${SITE.url}${articleUrl(a)}</loc><lastmod>${new Date(a.modified).toISOString()}</lastmod>${
    Date.now() - new Date(a.published) < 2 * 864e5 ? `<news:news><news:publication><news:name>${esc(SITE.name)}</news:name><news:language>en</news:language></news:publication><news:publication_date>${new Date(a.published).toISOString()}</news:publication_date><news:title>${esc(a.headline)}</news:title></news:news>` : ''}${
    a.image ? `<image:image><image:loc>${esc(a.image.url)}</image:loc></image:image>` : ''}</url>`).join('\n')}
</urlset>`;
}

module.exports = { SITE, home, newsHub, article, scoresPage, notFound, rss, sitemap };
