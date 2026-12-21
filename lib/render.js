// HTML templates. Everything from the API is escaped before it reaches the page.
const SITE = {
  name: process.env.SITE_NAME || 'Pitchside Insider',
  url: (process.env.SITE_URL || 'http://localhost:3000').replace(/\/$/, ''),
  tagline: 'Football news, predictions & transfer rumours'
};

const ASSET_V = Date.now().toString(36); // changes on every deploy, so browsers fetch fresh CSS/JS
// ESPN images come at 1296px; ask ESPN's resizer for a smaller copy, falling back to the original if it fails.
const espnImg = (url, w, h) => {
  const m = String(url || '').match(/^https?:\/\/a\.espncdn\.com(\/(?:photo|i)\/[^?#]+)$/);
  if (!m) return url;
  return `https://a.espncdn.com/combiner/i?img=${m[1]}&w=${w}${h ? `&h=${h}&scale=crop` : ''}&cquality=75&location=origin`;
};
const fallback = url => `onerror="if(this.dataset.f!=='1'){this.dataset.f='1';this.src='${String(url).replace(/'/g, '%27')}'}"`;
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

// ---------- Bookmakers ----------
const goRel = 'sponsored nofollow noopener';
const stars = r => {
  if (r == null || r === '') return '';
  const n = Math.max(0, Math.min(5, Number(r)));
  const full = Math.round(n * 2) / 2;
  let s = '';
  for (let i = 1; i <= 5; i++) s += i <= full ? '★' : (i - 0.5 === full ? '⯪' : '☆');
  return `<span class="stars" aria-label="Rated ${n} out of 5">${s}</span><span class="score">${n.toFixed(1)}/5</span>`;
};
// Brand logo: real image if set (falls back to the text mark if it fails), else the coloured text mark.
function bmLogo(b, cls = '') {
  const m = b.mark || { bg: '#0B1F3A', parts: [{ t: b.name, c: '#fff' }] };
  const word = `<span class="bm-word">${m.parts.map(p => `<span style="color:${esc(p.c)}${p.i ? ';font-style:italic' : ''}">${esc(p.t)}</span>`).join('')}</span>`;
  const img = b.logo ? `<img src="${esc(b.logo)}" alt="${esc(b.name)} logo" loading="lazy" onerror="this.parentNode.classList.add('nologo');this.remove()">` : '';
  return `<span class="bm-logo ${cls}${b.logo ? '' : ' nologo'}" style="background:${esc(m.bg)}">${img}${word}</span>`;
}


// ---------- Tips ----------
const TZ = process.env.SITE_TIMEZONE || 'Africa/Nairobi';
const TZ_LABEL = process.env.SITE_TIMEZONE_LABEL || 'EAT';
const kick = iso => { const d = new Date(iso); return isFinite(d) ? d.toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: TZ }) + ' ' + TZ_LABEL : ''; };
const kickTime = iso => { const d = new Date(iso); return isFinite(d) ? d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: TZ }) : ''; };
const dayLong = d => new Date(d + 'T12:00:00Z').toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const odds = v => (v == null ? '–' : Number(v).toFixed(2));
const probBar = p => p == null ? '' : `<span class="prob" title="${p}% chance"><span style="width:${Math.max(0, Math.min(100, p))}%"></span></span><span class="prob-n">${p}%</span>`;
const gradeBadge = g => g ? `<span class="grade g-${esc(g.toLowerCase())}">${esc(g.replace('_', ' '))}</span>` : '';

function botdBox(today, bookmakers, cls = '') {
  const b = today && today.top.find(p => p.botd) || (today && today.top[0]);
  if (!b) return '';
  const bm = bookmakers[0];
  return `<section class="box botd-box ${cls}"><h2>Bet of the Day</h2>
    <div class="botd-match">${esc(b.home)} <span>v</span> ${esc(b.away)}</div>
    <div class="botd-meta">${esc(b.league)} · ${kick(b.kickoff)}</div>
    <div class="botd-pick"><b>${esc(b.pick)}</b><span class="odds-pill">@ ${odds(b.price)}</span></div>
    ${b.probability != null ? `<div class="botd-prob">${probBar(b.probability)}</div>` : ''}
    ${bm ? `<a class="btn-go sm full" href="${esc(bm.url)}" target="_blank" rel="${goRel}">Bet at ${esc(bm.name)}</a>` : ''}
    <a class="more dark" href="/tips">All of today's tips →</a></section>`;
}

function featuredBookmakers(list, { title = 'Featured bookmakers', limit = 10 } = {}) {
  if (!list.length) return '';
  return `<section class="featured-bm" aria-labelledby="fb-h">
  <div class="sec-head"><h2 id="fb-h">${esc(title)}</h2><a href="/bookmakers">Compare all →</a></div>
  <ol class="bm-list">${list.slice(0, limit).map((b, i) => `
    <li class="bm-row">
      <span class="bm-n">${i + 1}</span>
      <a href="/bookmakers/${esc(b.id)}" class="bm-logo-link" aria-label="${esc(b.name)} review">${bmLogo(b)}</a>
      <div class="bm-offer">
        <div class="bm-name">${esc(b.name)}${b.country ? ` <span class="bm-country">${esc(b.country)}</span>` : ''}</div>
        <div class="bm-headline">${esc(b.offer)}</div>
        <ul class="bm-hl">${(b.highlights || []).slice(0, 3).map(h => `<li>${esc(h)}</li>`).join('')}</ul>
        <div class="bm-terms">18+ · ${esc(b.offerNote || 'T&Cs apply.')}</div>
      </div>
      <div class="bm-rate">${stars(b.rating)}</div>
      <div class="bm-cta">
        <a class="btn-go" href="${esc(b.url)}" target="_blank" rel="${goRel}">Bet Now</a>
        <a class="bm-more" href="/bookmakers/${esc(b.id)}">Read review</a>
      </div>
    </li>`).join('')}
  </ol>
</section>`;
}

function reviewCards(list, { exclude } = {}) {
  const items = list.filter(b => b.id !== exclude);
  if (!items.length) return '';
  return `<section class="reviews" aria-labelledby="rv-h">
  <div class="sec-head"><h2 id="rv-h">Sportsbook reviews</h2><a href="/bookmakers">All bookmakers →</a></div>
  <div class="rv-grid">${items.map(b => `
    <a class="rv-card" href="/bookmakers/${esc(b.id)}">
      ${bmLogo(b, 'wide')}
      <span class="rv-name">${esc(b.name)} review</span>
      ${b.rating != null ? `<span class="rv-stars">${stars(b.rating)}</span>` : ''}
      <span class="rv-sum">${esc(b.summary || '')}</span>
      <span class="rv-go">Read review →</span>
    </a>`).join('')}
  </div>
</section>`;
}

function sideBookmakers(list, exclude) {
  const items = list.filter(b => b.id !== exclude).slice(0, 5);
  if (!items.length) return '';
  return `<section class="box"><h2>Top bookmakers</h2><ul class="side-bm">${items.map(b => `
    <li>${bmLogo(b, 'small')}<span><b>${esc(b.name)}</b><small>${esc(b.offer)}</small></span><a class="btn-go sm" href="${esc(b.url)}" target="_blank" rel="${goRel}" aria-label="Bet now at ${esc(b.name)}">Bet</a></li>`).join('')}
  </ul><a class="more dark" href="/bookmakers">Compare all bookmakers →</a></section>`;
}

function layout({ title, description, canonical, image, type = 'website', head = '', body, leagues, active = '', sticky = null }) {
  image = image || { url: SITE.url + '/brand/og-default.jpg', width: 1200, height: 630 };
  const full = canonical ? SITE.url + canonical : SITE.url;
  const nav = [['/', 'Home'], ['/news', 'News'], ['/scores', 'Scores'], ['/tips', 'Betting Tips'], ['/reports', 'Match Reports'], ['/bookmakers', 'Bookmakers']];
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
<link rel="icon" href="/favicon.ico?v=${ASSET_V}" sizes="48x48">
<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32.png?v=${ASSET_V}">
<link rel="icon" type="image/png" sizes="16x16" href="/favicon-16.png?v=${ASSET_V}">
<link rel="apple-touch-icon" href="/apple-touch-icon.png?v=${ASSET_V}">
<link rel="manifest" href="/site.webmanifest">
<meta name="theme-color" content="#0B1F3A">
<link rel="alternate" type="application/rss+xml" title="${esc(SITE.name)} news" href="/rss.xml">
<link rel="preconnect" href="https://a.espncdn.com"><link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@600;700;800&family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/styles.css?v=${ASSET_V}">
${head}
</head>
<body${sticky ? ' class="has-mcta"' : ''}>
<a class="skip" href="#main">Skip to content</a>
<header class="site-header">
  <div class="wrap bar">
    <a class="logo" href="/" aria-label="${esc(SITE.name)} home"><img src="/brand/logo.png?v=${ASSET_V}" alt="${esc(SITE.name)}" width="136" height="52"></a>
    <button type="button" class="menu-btn" aria-expanded="false" aria-controls="main-nav" aria-label="Open menu"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path class="m-open" d="M4 7h16M4 12h16M4 17h16"/><path class="m-close" d="M6 6l12 12M18 6L6 18"/></svg></button>
    <nav class="main-nav" id="main-nav" aria-label="Main">
      ${nav.map(([h, l]) => `<a href="${h}"${active === h ? ' aria-current="page"' : ''}>${l}</a>`).join('')}
    </nav>
  </div>
  <div class="pills"><div class="wrap">
    ${leagues.map(l => `<a href="/news/${l.slug}"${active === '/news/' + l.slug ? ' aria-current="page"' : ''}>${esc(l.name)}</a>`).join('')}
  </div></div>
  <div class="notice">18+ only · <span class="hide-sm">Commercial content · </span>T&amp;Cs apply · <span class="hide-sm">Please gamble responsibly · </span><a href="https://www.begambleaware.org" rel="nofollow noopener">BeGambleAware.org</a></div>
</header>
<main id="main" class="wrap">
${body}
</main>
<footer class="site-footer"><div class="wrap foot">
  <div><img class="foot-logo" src="/brand/logo.png?v=${ASSET_V}" alt="${esc(SITE.name)}" width="136" height="52" loading="lazy"><p>18+ only. Gambling can be addictive. Please play responsibly.<br>News headlines, summaries and images courtesy of ESPN; each story links to the original.<br>© ${new Date().getFullYear()} ${esc(SITE.name)}.</p></div>
  <nav aria-label="Footer"><a href="/news">All news</a><a href="/scores">Scores</a><a href="/tips">Betting tips</a><a href="/reports">Match reports</a><a href="/bookmakers">Bookmakers</a><a href="/rss.xml">RSS feed</a><a href="/sitemap.xml">Sitemap</a><a href="#">About us</a><a href="#">Contact</a></nav>
</div></footer>
${sticky ? `<div class="m-cta" role="complementary" aria-label="Featured offer">${bmLogo(sticky, 'small')}<span class="m-cta-t"><b>${esc(sticky.name)}</b><small>${esc(sticky.offer)}</small></span><a class="btn-go sm" href="${esc(sticky.url)}" target="_blank" rel="${goRel}">Bet now</a></div>` : ''}
<script src="/app.js?v=${ASSET_V}" defer></script>
</body>
</html>`;
}

function card(a, { big = false, eager = false } = {}) {
  const img = a.image
    ? `<img src="${esc(espnImg(a.image.url, big ? 960 : 480, big ? 540 : 270))}" ${fallback(esc(a.image.url))} alt="${esc(a.image.alt || a.headline)}" width="${big ? 960 : 480}" height="${big ? 540 : 270}" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async">`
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
  const team = t => `<span class="team">${t.logo ? `<img src="${esc(espnImg(t.logo, 48, 48))}" ${fallback(esc(t.logo))} alt="" width="22" height="22" loading="lazy">` : ''}${esc(t.name)}</span>`;
  const mid = m.state === 'pre'
    ? `<span class="ko">${kickTime(m.date)} ${esc(TZ_LABEL)}</span>`
    : `<span class="sc">${esc(m.home.score)} – ${esc(m.away.score)}</span>`;
  return `<li class="match${live ? ' live' : ''}"><span class="lg">${esc(m.league.short)}</span>${team(m.home)}${mid}${team(m.away)}<span class="st">${live ? '<i class="dot" aria-hidden="true"></i>' : ''}${esc(m.detail)}${m.state === 'post' ? ` · <a href="${matchUrl(m)}">Report</a>` : ''}</span></li>`;
}

function scoresStrip(matches) {
  if (!matches.length) return '';
  const crest = t => t.logo
    ? `<img src="${esc(espnImg(t.logo, 64, 64))}" alt="" width="26" height="26" loading="lazy" data-o="${esc(t.logo)}" onerror="if(this.dataset.o&&!this.dataset.f){this.dataset.f=1;this.src=this.dataset.o}else this.replaceWith(Object.assign(document.createElement('span'),{className:'crest-fb',textContent:'${esc((t.abbr || t.name).slice(0, 3))}'}))">`
    : `<span class="crest-fb">${esc((t.abbr || t.name).slice(0, 3))}</span>`;
  const row = (t, other, m) => {
    const win = m.state === 'post' && Number(t.score) > Number(other.score);
    return `<span class="mc-team${win ? ' win' : ''}">${crest(t)}<span class="mc-name">${esc(t.name || t.abbr)}</span>${m.state === 'pre' ? '' : `<b class="mc-score">${esc(t.score)}</b>`}</span>`;
  };
  const status = m => m.state === 'in' ? `<span class="mc-live"><i aria-hidden="true"></i>LIVE ${esc(m.detail)}</span>`
    : m.state === 'pre' ? `<span class="mc-ko">${kickTime(m.date)} ${esc(TZ_LABEL)}</span>`
    : `<span class="mc-ft">${esc(m.detail || 'FT')}</span>`;
  const live = matches.filter(m => m.state === 'in').length;
  return `<section class="scorebar" aria-label="Live scores and fixtures">
  <div class="scorebar-head">
    <span class="scorebar-title">${live ? `<i class="dot" aria-hidden="true"></i>${live} live now` : 'Scores &amp; fixtures'}</span>
    <div class="scorebar-nav">
      <a href="/scores">All scores</a>
      <button type="button" class="sb-btn" data-dir="-1" aria-label="Scroll scores left"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg></button>
      <button type="button" class="sb-btn" data-dir="1" aria-label="Scroll scores right"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></button>
    </div>
  </div>
  <div class="scorebar-track">${matches.slice(0, 20).map(m => `
    <a href="${m.state === 'post' ? matchUrl(m) : '/scores'}" class="mc${m.state === 'in' ? ' is-live' : ''}" aria-label="${esc(m.home.name)} ${m.state === 'pre' ? 'versus' : esc(m.home.score) + ' ' + esc(m.away.name) + ' ' + esc(m.away.score)}${m.state === 'pre' ? ' ' + esc(m.away.name) : ''}, ${esc(m.detail)}">
      <span class="mc-top"><span class="mc-lg">${esc(m.league.short)}</span>${status(m)}</span>
      ${row(m.home, m.away, m)}${row(m.away, m.home, m)}
    </a>`).join('')}
  </div>
</section>`;
}

function home({ news, scores, leagues, bookmakers = [], tipsToday = null, reports = [] }) {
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
    ${botdBox(tipsToday, bookmakers, 'show-sm')}
    ${featuredBookmakers(bookmakers, { limit: 5 })}
    <div class="sec-head"><h2 id="latest-h">Latest news</h2><a href="/news">All news →</a></div>
    <div class="grid">${latest.map(a => card(a)).join('')}</div>
    ${reports.length ? `<div class="sec-head"><h2>Latest match reports</h2><a href="/reports">All reports →</a></div><div class="rep-grid">${reports.slice(0, 6).map(x => reportCard(x.m, x.w)).join('')}</div>` : ''}
    ${byLeague.map(({ l, items }) => `<div class="sec-head"><h2>${esc(l.name)}</h2><a href="/news/${l.slug}">More ${esc(l.name)} news →</a></div><div class="grid">${items.map(a => card(a)).join('')}</div>`).join('')}
  </section>
  <aside class="col-side">
    ${botdBox(tipsToday, bookmakers, 'hide-sm')}
    <section class="box dark hide-sm"><h2>Scores &amp; fixtures</h2>${scores.length ? `<ul class="mini-scores">${scores.slice(0, 8).map(scoreRow).join('')}</ul>` : '<p>No matches today.</p>'}<a class="more" href="/scores">All scores →</a></section>
    <section class="box hide-sm"><h2>News by league</h2><ul class="links">${leagues.map(l => `<li><a href="/news/${l.slug}">${esc(l.name)}<span>›</span></a></li>`).join('')}</ul></section>
    <section class="box green"><h2>Play responsibly</h2><p>Set limits, never chase losses, and only bet what you can afford to lose. Free support at <a href="https://www.begambleaware.org" rel="nofollow noopener">BeGambleAware.org</a>.</p></section>
  </aside>
</div>
${reviewCards(bookmakers)}`;
  return layout({
    title: `${SITE.name}: Football News, Scores & Transfer Rumours`,
    description: `Latest football news, live scores and transfer talk from the Premier League, Champions League, La Liga, Serie A, Bundesliga and more.`,
    canonical: '/', image: lead && lead.image, leagues, active: '/',
    head: jsonLd({ '@context': 'https://schema.org', '@type': 'WebSite', name: SITE.name, url: SITE.url }) + jsonLd({ '@context': 'https://schema.org', '@type': 'Organization', name: SITE.name, url: SITE.url, logo: SITE.url + '/brand/logo-large.png' }),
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

function article({ a, related, editorial, leagues, bookmakers = [] }) {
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
  ${a.image ? `<figure class="feature"><img src="${esc(espnImg(a.image.url, 1100, 619))}" ${fallback(esc(a.image.url))} alt="${esc(a.image.alt || a.headline)}" width="${a.image.width}" height="${a.image.height}" fetchpriority="high"><figcaption>${esc(a.image.alt)}${a.image.alt ? ' · ' : ''}Photo: ${esc(a.image.credit)}</figcaption></figure>` : ''}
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
  <p class="source-line">Source: ${a.sourceUrl ? `<a href="${esc(a.sourceUrl)}" target="_blank" rel="noopener">ESPN</a>` : 'ESPN'}</p>
  <div class="share" aria-label="Share">
    <span>Share:</span>
    <a href="https://twitter.com/intent/tweet?url=${encodeURIComponent(SITE.url + articleUrl(a))}&text=${encodeURIComponent(a.headline)}" target="_blank" rel="noopener">X</a>
    <a href="https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(SITE.url + articleUrl(a))}" target="_blank" rel="noopener">Facebook</a>
    <a href="https://wa.me/?text=${encodeURIComponent(a.headline + ' ' + SITE.url + articleUrl(a))}" target="_blank" rel="noopener">WhatsApp</a>
  </div>
</article>
<aside class="col-side">
  ${sideBookmakers(bookmakers)}
  <section class="box"><h2>More ${esc(a.league.name)}</h2><div class="side-list">${related.map(r => `<a href="${articleUrl(r)}">${r.image ? `<img src="${esc(espnImg(r.image.url, 192, 128))}" ${fallback(esc(r.image.url))} alt="" width="96" height="64" loading="lazy">` : ''}<span>${esc(r.headline)}<small>${ago(r.published)}</small></span></a>`).join('')}</div></section>
  <section class="box green"><h2>Play responsibly</h2><p>18+ only. Set limits and only bet what you can afford to lose. <a href="https://www.begambleaware.org" rel="nofollow noopener">BeGambleAware.org</a></p></section>
</aside>
</div>`;
  return layout({
    title, description, canonical: articleUrl(a), image: a.image, type: 'article', leagues, active: '/news/' + a.league.slug, sticky: bookmakers[0],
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
<p class="lede">Live scores, today's results and upcoming kick-offs. Times shown in ${esc(TZ_LABEL)}. The page refreshes itself every minute while matches are live.</p>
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

function bookmakersPage({ bookmakers, leagues }) {
  const row = b => `<tr>
    <th scope="row"><a href="/bookmakers/${esc(b.id)}" class="cmp-bm">${bmLogo(b, 'small')}<span>${esc(b.name)}</span></a></th>
    <td data-label="Offer"><b>${esc(b.offer)}</b><small>${esc(b.offerNote || '')}</small></td>
    <td data-label="Country">${esc(b.country || '')}</td>
    <td data-label="Payments">${esc(b.payments || '–')}</td>
    <td data-label="Min stake">${esc(b.minStake || '–')}</td>
    <td data-label="App">${esc(b.app || '–')}</td>
    <td><div class="cmp-cta"><a class="btn-go sm" href="${esc(b.url)}" target="_blank" rel="${goRel}">Bet Now</a><a href="/bookmakers/${esc(b.id)}">Review</a></div></td>
  </tr>`;
  const body = `
<nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a> › Bookmakers</nav>
<h1 class="page-title">Best betting sites &amp; bonuses</h1>
<p class="lede">Compare welcome offers, payment options and minimum stakes at our featured bookmakers, then read the full review before you sign up.</p>
${featuredBookmakers(bookmakers, { title: 'Our featured bookmakers' })}
<section class="cmp" aria-labelledby="cmp-h">
  <div class="sec-head"><h2 id="cmp-h">Side-by-side comparison</h2></div>
  <div class="table-wrap"><table>
    <thead><tr><th scope="col">Bookmaker</th><th scope="col">Offer</th><th scope="col">Country</th><th scope="col">Payments</th><th scope="col">Min stake</th><th scope="col">App</th><th scope="col"><span class="vh">Links</span></th></tr></thead>
    <tbody>${bookmakers.map(row).join('')}</tbody>
  </table></div>
</section>
${reviewCards(bookmakers)}
<section class="box guide">
  <h2>How we choose bookmakers</h2>
  <p>We look at the welcome offer and its terms, how quickly you can deposit and withdraw (especially by mobile money), the range of football markets and live betting, the app, and whether the operator shows its licence. Offers change often, so always read the bookmaker's own terms before you deposit.</p>
  <p><b>18+ only.</b> Betting is risky and can be addictive. Set a budget, never chase losses, and take a break if it stops being fun.</p>
</section>`;
  return layout({
    title: `Best Betting Sites in Kenya, Uganda & Zambia: Bonuses Compared | ${SITE.name}`,
    description: `Compare ${bookmakers.map(b => b.name).join(', ')}: welcome bonuses, M-Pesa payments, minimum stakes and apps, with full reviews.`.slice(0, 160),
    canonical: '/bookmakers', leagues, active: '/bookmakers',
    head: jsonLd({ '@context': 'https://schema.org', '@type': 'ItemList', name: 'Featured bookmakers',
      itemListElement: bookmakers.map((b, i) => ({ '@type': 'ListItem', position: i + 1, url: `${SITE.url}/bookmakers/${b.id}`, name: b.name })) }),
    body
  });
}

function reviewPage({ b, bookmakers, leagues, news }) {
  const facts = [
    ['Welcome offer', b.offer], ['Country', b.country], ['Currency', b.currency], ['Payments', b.payments],
    ['Minimum stake', b.minStake], ['App', b.app], ['Operator', b.operator], ['Licence', b.licence]
  ].filter(([, v]) => v);
  const body = `
<nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a> › <a href="/bookmakers">Bookmakers</a> › ${esc(b.name)}</nav>
<section class="rv-hero">
  ${bmLogo(b, 'hero')}
  <div class="rv-hero-text">
    <h1>${esc(b.name)} review</h1>
    <p class="standfirst">${esc(b.summary || '')}</p>
    ${b.rating != null ? `<div class="rv-stars big">${stars(b.rating)}</div>` : ''}
  </div>
  <div class="rv-offer">
    <span class="rv-offer-label">Welcome offer</span>
    <strong>${esc(b.offer)}</strong>
    <a class="btn-go big" href="${esc(b.url)}" target="_blank" rel="${goRel}">Visit ${esc(b.name)}</a>
    <small>18+ · ${esc(b.offerNote || 'T&Cs apply.')}</small>
  </div>
</section>
<div class="cols">
  <article class="col-main story">
    <section class="facts" aria-label="Key facts"><h2>Key facts</h2><dl>${facts.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl></section>
    ${(b.highlights || []).length ? `<section class="our-take"><h2>Promotions at a glance</h2><ul class="ticks">${b.highlights.map(h => `<li>${esc(h)}</li>`).join('')}</ul></section>` : ''}
    <section class="our-take"><h2>Our review</h2>${(b.review || []).map(p => `<p>${esc(p)}</p>`).join('')}</section>
    ${(b.products || []).length ? `<section class="our-take"><h2>What you can bet on</h2><ul class="chips">${b.products.map(p => `<li>${esc(p)}</li>`).join('')}</ul></section>` : ''}
    <section class="proscons">
      <div class="pros"><h2>Pros</h2><ul>${(b.pros || []).map(p => `<li>${esc(p)}</li>`).join('')}</ul></div>
      <div class="cons"><h2>Cons</h2><ul>${(b.cons || []).map(p => `<li>${esc(p)}</li>`).join('')}</ul></div>
    </section>
    <div class="rv-bottom-cta"><div><b>${esc(b.offer)}</b><small>18+ · ${esc(b.offerNote || 'T&Cs apply.')}</small></div><a class="btn-go big" href="${esc(b.url)}" target="_blank" rel="${goRel}">Claim at ${esc(b.name)}</a></div>
    <p class="disclosure">We may earn a commission if you sign up through our links. This never affects how we review a bookmaker. Offers can change at any time: always check the bookmaker's own terms. 18+ only. Please gamble responsibly.</p>
  </article>
  <aside class="col-side">
    ${sideBookmakers(bookmakers, b.id)}
    ${news.length ? `<section class="box"><h2>Latest news</h2><div class="side-list">${news.slice(0, 5).map(r => `<a href="${articleUrl(r)}">${r.image ? `<img src="${esc(espnImg(r.image.url, 192, 128))}" ${fallback(esc(r.image.url))} alt="" width="96" height="64" loading="lazy">` : ''}<span>${esc(r.headline)}<small>${ago(r.published)}</small></span></a>`).join('')}</div></section>` : ''}
  </aside>
</div>`;
  const ld = { '@context': 'https://schema.org', '@type': 'Organization', name: b.name, url: b.url, description: b.summary };
  const review = b.rating != null ? { '@context': 'https://schema.org', '@type': 'Review', itemReviewed: ld, author: { '@type': 'Organization', name: SITE.name },
    reviewRating: { '@type': 'Rating', ratingValue: Number(b.rating), bestRating: 5 }, reviewBody: (b.review || []).join(' ') } : null;
  return layout({
    title: `${b.name} Review: ${clip(b.offer, 50)} | ${SITE.name}`,
    description: clip(`${b.name} review: ${b.offer}. ${b.summary || ''}`, 155),
    canonical: `/bookmakers/${b.id}`, leagues, active: '/bookmakers', sticky: b,
    head: jsonLd(review || ld) + jsonLd({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: SITE.url + '/' },
      { '@type': 'ListItem', position: 2, name: 'Bookmakers', item: SITE.url + '/bookmakers' },
      { '@type': 'ListItem', position: 3, name: `${b.name} review` }] }),
    body
  });
}


function tipsPage({ tips, bookmakers, leagues }) {
  const { today, record, overUnder, ai } = tips;
  const bm = bookmakers[0];
  const botd = today.top.find(p => p.botd) || today.top[0];
  const rest = today.top.filter(p => p !== botd);
  const match = p => `<span class="tm">${esc(p.home)} <i>v</i> ${esc(p.away)}</span>`;
  const comp = p => `<span class="tl">${esc(p.country ? p.country + ' · ' : '')}${esc(p.league)}</span>`;
  const title = today.day ? `Football Betting Tips Today, ${dayLong(today.day).replace(/ \d{4}$/, '')}` : 'Football Betting Tips Today';

  const body = `
<nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a> › Betting tips</nav>
<h1 class="page-title">Football betting tips today</h1>
<p class="lede">${today.day ? `Tips for ${dayLong(today.day)}${today.isToday ? '' : ' (the latest published)'}. ` : ''}Every pick is locked in before kick-off and graded afterwards, wins and losses both. Kick-off times are ${esc(TZ_LABEL)}.</p>

<div class="cols">
<div class="col-main">
${botd ? `<section class="botd" aria-labelledby="botd-h">
  <div class="botd-top"><h2 id="botd-h">Bet of the Day</h2><span class="tl">${esc(botd.country)} · ${esc(botd.league)}</span></div>
  <div class="botd-teams">${esc(botd.home)} <i>v</i> ${esc(botd.away)}</div>
  <div class="botd-row">
    <div><span class="lbl">Our pick</span><b>${esc(botd.pick)}</b></div>
    <div><span class="lbl">Odds</span><b>${odds(botd.price)}</b></div>
    <div><span class="lbl">Chance</span><b>${botd.probability != null ? botd.probability + '%' : '–'}</b></div>
    <div><span class="lbl">Kick-off</span><b>${kick(botd.kickoff)}</b></div>
  </div>
  <div class="botd-actions">${bm ? `<a class="btn-go big" href="${esc(bm.url)}" target="_blank" rel="${goRel}">Place this bet at ${esc(bm.name)}</a>` : ''}<a class="botd-prev" href="${previewUrl(botd)}">Read the match preview →</a></div>
</section>` : `<p class="empty">Today's tips haven't been published yet. They usually go up early in the morning. Please check back soon.</p>`}

${rest.length ? `<section aria-labelledby="tp-h">
  <div class="sec-head"><h2 id="tp-h">Today's top picks</h2></div>
  <div class="tip-list">${rest.map(p => `
    <article class="tip">
      <div class="tip-rank">${p.rank}</div>
      <div class="tip-main">${comp(p)}<a class="tm-link" href="${previewUrl(p)}">${match(p)}</a><span class="tk">${kick(p.kickoff)} · <a href="${previewUrl(p)}">Preview</a></span></div>
      <div class="tip-pick"><b>${esc(p.pick)}</b>${probBar(p.probability)}</div>
      <div class="tip-odds">${odds(p.price)}</div>
    </article>`).join('')}
  </div>
</section>` : ''}

${today.acca ? `<section class="acca" aria-labelledby="acca-h">
  <div class="acca-head"><h2 id="acca-h">Daily accumulator</h2><div class="acca-total"><span class="lbl">Total odds</span><b>${odds(today.acca.price)}</b></div></div>
  <ol class="acca-legs">${today.acca.legs.map(p => `<li>${comp(p)}<a class="tm-link" href="${previewUrl(p)}">${match(p)}</a><span class="acca-pick"><b>${esc(p.pick)}</b> @ ${odds(p.price)}</span><span class="tk">${kick(p.kickoff)}</span></li>`).join('')}</ol>
  ${bm ? `<div class="acca-cta"><span>KES 100 returns about <b>KES ${today.acca.price ? Math.round(100 * today.acca.price) : '–'}</b></span><a class="btn-go" href="${esc(bm.url)}" target="_blank" rel="${goRel}">Bet this acca at ${esc(bm.name)}</a></div>` : ''}
</section>` : ''}

${overUnder.length ? `<section aria-labelledby="ou-h">
  <div class="sec-head"><h2 id="ou-h">AI over/under 2.5 signals</h2></div>
  <p class="sec-note">Expected-goals model: published only when the model leans clearly to over or under 2.5 goals.</p>
  <div class="table-wrap"><table class="ai-table"><thead><tr><th>Time</th><th>Match</th><th>Tip</th><th>xG</th><th>Confidence</th></tr></thead><tbody>
  ${overUnder.map(m => `<tr><td>${kickTime(m.kickoff)}</td><td>${match(m)}<span class="tl">${esc(m.league)}</span></td><td><span class="tip-badge">${esc(m.tip)}</span></td><td>${m.xg != null ? m.xg.toFixed(1) : '–'}</td><td>${probBar(m.confidence)}</td></tr>`).join('')}
  </tbody></table></div>
</section>` : ''}

${ai.length ? `<section aria-labelledby="ai-h">
  <div class="sec-head"><h2 id="ai-h">AI match predictions</h2></div>
  <p class="sec-note">Machine-learning probabilities for the match result, both teams to score and goals.</p>
  <div class="table-wrap"><table class="ai-table"><thead><tr><th>Time</th><th>Match</th><th>1 / X / 2</th><th>Tip</th><th>GG/NG</th><th>Goals</th><th>Odds 1 X 2</th></tr></thead><tbody>
  ${ai.map(m => `<tr><td>${kickTime(m.kickoff)}</td><td>${match(m)}<span class="tl">${esc(m.league)}</span></td><td class="probs">${m.probs.map(v => v == null ? '–' : v + '%').join(' · ')}</td><td><span class="tip-badge">${esc(m.tip || '–')}</span></td><td>${esc(m.gg || '–')}</td><td>${esc(m.ou || '–')}</td><td class="probs">${['home', 'draw', 'away'].map(k => esc(m.odds[k] || '–')).join(' · ')}</td></tr>`).join('')}
  </tbody></table></div>
</section>` : ''}

${record ? `<section class="record" aria-labelledby="rec-h">
  <div class="sec-head"><h2 id="rec-h">Our track record</h2></div>
  <p class="sec-note">Top picks from ${dayLong(record.from)} to ${dayLong(record.to)}. Results are added once a day is seven days old, so every pick here is settled.</p>
  <div class="stats">
    <div><b>${record.strike != null ? record.strike + '%' : '–'}</b><span>Strike rate</span></div>
    <div><b>${record.won}–${record.lost}</b><span>Won–lost${record.void ? ` (${record.void} void)` : ''}</span></div>
    <div><b class="${record.profit >= 0 ? 'pos' : 'neg'}">${record.profit >= 0 ? '+' : ''}${record.profit.toFixed(2)}</b><span>Profit, 1-unit stakes</span></div>
    <div><b>${record.accaWon}/${record.accaTotal}</b><span>Accumulators won</span></div>
  </div>
  <div class="recent">${record.recent.map(d => `
    <details${d === record.recent[0] ? ' open' : ''}><summary>${dayLong(d.day)} <span>${d.picks.filter(p => p.grade === 'WON').length}/${d.picks.length} won</span></summary>
      <ul>${d.picks.map(p => `<li>${match(p)}<span class="rp">${esc(p.pick)} @ ${odds(p.price)}</span><span class="rs">${esc(p.result)}</span>${gradeBadge(p.grade)}</li>`).join('')}</ul>
    </details>`).join('')}
  </div>
</section>` : ''}

<section class="box guide">
  <h2>Where our tips come from</h2>
  <p>Top picks, the Bet of the Day, the daily accumulator and the track record come from the <a href="https://github.com/st0jka/superior-tips-predictions-dataset" rel="noopener">Superior Tips settled picks dataset</a>, superiortips.com, licensed <a href="https://creativecommons.org/licenses/by/4.0/" rel="noopener">CC-BY 4.0</a>. Picks are locked before kick-off and graded after the final whistle.</p>
  <p>AI over/under signals and match predictions come from the open-source <a href="https://github.com/karidasd/over-under-predictions" rel="noopener">over-under-predictions</a> and <a href="https://github.com/karidasd/football-predictions" rel="noopener">football-predictions</a> projects by karidasd, and appear on days when those models publish matches.</p>
  <p><b>18+ only.</b> Tips are opinions, not guarantees: even the best picks lose. Never bet more than you can afford to lose.</p>
</section>
</div>
<aside class="col-side">
  ${sideBookmakers(bookmakers)}
  <section class="box green"><h2>Play responsibly</h2><p>Set a budget before you bet, never chase losses, and take a break if it stops being fun. <a href="https://www.begambleaware.org" rel="nofollow noopener">BeGambleAware.org</a></p></section>
</aside>
</div>`;
  return layout({
    title: `${title} | ${SITE.name}`,
    description: botd ? clip(`Today's football tips: Bet of the Day ${botd.home} v ${botd.away} (${botd.pick} @ ${odds(botd.price)}), top picks, a daily accumulator and our graded track record.`, 155)
      : 'Free football betting tips today: Bet of the Day, top picks, a daily accumulator and AI predictions, with a graded track record.',
    canonical: '/tips', leagues, active: '/tips', sticky: bm,
    head: jsonLd({ '@context': 'https://schema.org', '@type': 'WebPage', name: title, url: SITE.url + '/tips',
      isBasedOn: 'https://github.com/st0jka/superior-tips-predictions-dataset', dateModified: new Date().toISOString() }),
    body
  });
}

// ---------- Match reports & previews ----------
const { slugify: slugifyName } = require('./espn');
const matchUrl = m => `/match/${slugifyName(m.home.name)}-vs-${slugifyName(m.away.name)}-${m.id}`;
const previewUrl = p => `/preview/${slugifyName(p.home)}-vs-${slugifyName(p.away)}-${p.day}`;
const crestImg = (t, size = 64) => t.logo ? `<img src="${esc(espnImg(t.logo, size * 2, size * 2))}" ${fallback(esc(t.logo))} alt="${esc(t.name)} crest" width="${size}" height="${size}" loading="lazy">` : `<span class="crest-fb big">${esc((t.abbr || t.name || '').slice(0, 3))}</span>`;
const formDots = f => f ? `<span class="form">${f.split('').slice(0, 5).map(c => `<i class="f-${c.toLowerCase()}" title="${c === 'W' ? 'Win' : c === 'L' ? 'Loss' : 'Draw'}">${c}</i>`).join('')}</span>` : '';

function reportCard(m, w) {
  return `<a class="rep-card" href="${matchUrl(m)}">
    <span class="rep-lg">${esc(m.league.short)} · ${new Date(m.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: TZ })}</span>
    <span class="rep-score">${crestImg(m.home, 28)}<b>${m.home.score}–${m.away.score}</b>${crestImg(m.away, 28)}</span>
    <span class="rep-h">${esc(w.headline)}</span>
  </a>`;
}

function reportPage({ m, w, more, bookmakers, leagues }) {
  const statRow = (label, h, a, pct) => (h == null || a == null) ? '' : `<div class="st-row"><span class="st-v">${pct ? Math.round(h) + '%' : h}</span><div class="st-mid"><span class="st-l">${label}</span><div class="st-bar"><span style="width:${(h + a) ? (h / (h + a)) * 100 : 50}%"></span></div></div><span class="st-v">${pct ? Math.round(a) + '%' : a}</span></div>`;
  const ico = e => e.goal ? '<span class="ev-i goal" aria-label="Goal">⚽</span>' : e.red ? '<span class="ev-i red" aria-label="Red card"></span>' : '<span class="ev-i yellow" aria-label="Yellow card"></span>';
  const timeline = m.events.filter(e => e.goal || e.red || e.yellow);
  const title = `${m.home.short} ${m.home.score}–${m.away.score} ${m.away.short}: ${w.headline.replace(/ \d+–\d+$/, '')}`;
  const body = `
<nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a> › <a href="/reports">Match reports</a> › ${esc(m.league.name)}</nav>
<section class="mr-hero">
  <div class="mr-meta">${esc(m.league.name)}${m.stage && m.stage.includes(',') ? ' · ' + esc(m.stage.split(',').slice(1).join(',').trim()) : ''} · ${new Date(m.date).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: TZ })}</div>
  <div class="mr-board">
    <div class="mr-team">${crestImg(m.home, 72)}<span>${esc(m.home.name)}</span>${formDots(m.home.form)}</div>
    <div class="mr-score"><span class="mr-nums"><b>${m.home.score}</b><i>–</i><b>${m.away.score}</b></span><small>Full time</small></div>
    <div class="mr-team">${crestImg(m.away, 72)}<span>${esc(m.away.name)}</span>${formDots(m.away.form)}</div>
  </div>
  ${(w.scorers.home.length || w.scorers.away.length) ? `<div class="mr-scorers"><span>${w.scorers.home.map(esc).join('<br>')}</span><span aria-hidden="true">⚽</span><span>${w.scorers.away.map(esc).join('<br>')}</span></div>` : ''}
  ${m.venue ? `<div class="mr-venue">${esc(m.venue)}${m.city ? ', ' + esc(m.city) : ''}${m.attendance ? ` · Attendance ${Number(m.attendance).toLocaleString('en-GB')}` : ''}</div>` : ''}
</section>
<div class="cols">
  <article class="col-main story">
    <h1>${esc(w.headline)}</h1>
    <div class="byline">By ${esc(SITE.name)} · <time datetime="${esc(m.date)}">${kick(m.date)}</time></div>
    <div class="mr-text">${w.paras.map(p => `<p>${esc(p)}</p>`).join('')}</div>
    ${(m.home.stats.possession != null) ? `<section class="facts mr-stats"><h2>Match stats</h2>
      <div class="st-head"><span>${esc(m.home.short)}</span><span>${esc(m.away.short)}</span></div>
      ${statRow('Possession', m.home.stats.possession, m.away.stats.possession, true)}
      ${statRow('Shots', m.home.stats.shots, m.away.stats.shots)}
      ${statRow('Shots on target', m.home.stats.onTarget, m.away.stats.onTarget)}
      ${statRow('Corners', m.home.stats.corners, m.away.stats.corners)}
      ${statRow('Fouls', m.home.stats.fouls, m.away.stats.fouls)}
    </section>` : ''}
    ${timeline.length ? `<section class="facts mr-tl"><h2>Key moments</h2><ol>${timeline.map(e => `<li class="${e.side}"><span class="ev-min">${esc(e.minute)}</span>${ico(e)}<span class="ev-p">${esc(e.player || '')}${e.pen ? ' (pen)' : ''}${e.og ? ' (og)' : ''}<small>${esc(e.side === 'home' ? m.home.short : m.away.short)}</small></span></li>`).join('')}</ol></section>` : ''}
    <p class="source-line">Match data: ESPN. Report written by ${esc(SITE.name)}.</p>
  </article>
  <aside class="col-side">
    ${sideBookmakers(bookmakers)}
    ${more.length ? `<section class="box"><h2>More match reports</h2><div class="rep-side">${more.map(x => reportCard(x.m, x.w)).join('')}</div></section>` : ''}
  </aside>
</div>`;
  const url = SITE.url + matchUrl(m);
  return layout({
    title: `${clip(title, 70)} | ${SITE.name}`,
    description: clip(w.summary + ' ' + (w.paras[1] || ''), 155),
    canonical: matchUrl(m), type: 'article', leagues, active: '/reports', sticky: bookmakers[0],
    image: m.home.logo ? { url: m.home.logo, width: 500, height: 500 } : null,
    head: jsonLd({ '@context': 'https://schema.org', '@type': 'NewsArticle', headline: clip(w.headline, 110), datePublished: m.date, dateModified: m.date,
      author: { '@type': 'Organization', name: SITE.name }, publisher: { '@type': 'Organization', name: SITE.name, url: SITE.url }, mainEntityOfPage: url,
      about: { '@type': 'SportsEvent', name: `${m.home.name} vs ${m.away.name}`, startDate: m.date, eventStatus: 'https://schema.org/EventScheduled',
        location: m.venue ? { '@type': 'Place', name: m.venue, address: m.city || undefined } : undefined,
        homeTeam: { '@type': 'SportsTeam', name: m.home.name }, awayTeam: { '@type': 'SportsTeam', name: m.away.name } } }),
    body
  });
}

function reportsHub({ items, leagues }) {
  const byLeague = leagues.map(l => ({ l, list: items.filter(x => x.m.league.code === l.code) })).filter(x => x.list.length);
  const body = `
<nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a> › Match reports</nav>
<h1 class="page-title">Match reports</h1>
<p class="lede">Every result from the past week: goals, key moments and stats, written up by ${esc(SITE.name)}.</p>
${items.length ? byLeague.map(({ l, list }) => `<section><div class="sec-head"><h2>${esc(l.name)}</h2></div><div class="rep-grid">${list.map(x => reportCard(x.m, x.w)).join('')}</div></section>`).join('') : '<p class="empty">No finished matches in the past week yet.</p>'}`;
  return layout({ title: `Football Match Reports: Results, Goals & Stats | ${SITE.name}`, description: 'Match reports for every recent result in the Premier League, Champions League, La Liga, Serie A, Bundesliga and more: goals, key moments and stats.', canonical: '/reports', leagues, active: '/reports', body });
}

function previewPage({ p, explain, bookmakers, leagues }) {
  const m = p.match;
  const bm = bookmakers[0];
  const main = p.picks[0];
  const started = Date.parse(p.kickoff) <= Date.now();
  const settled = p.picks.some(x => x.grade);
  const homeT = m ? m.home : { name: p.home, abbr: p.home.slice(0, 3) }, awayT = m ? m.away : { name: p.away, abbr: p.away.slice(0, 3) };
  const value = x => {
    if (!x.price || x.probability == null) return '';
    const implied = Math.round(1000 / x.price) / 10;
    const edge = Math.round((x.probability - implied) * 10) / 10;
    return edge > 0 ? `At odds of ${odds(x.price)}, the bookmakers rate this a ${implied}% chance, while the model behind our pick puts it at ${x.probability}%: a ${edge}-point edge in our favour.`
      : `At odds of ${odds(x.price)}, the bookmakers rate this a ${implied}% chance, in line with the model's ${x.probability}%, so the appeal is its high likelihood rather than big value.`;
  };
  const intro = `${p.home} host ${p.away} in ${p.country ? p.country + "'s " : ''}${p.league} on ${new Date(p.kickoff).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: TZ })}, with kick-off at ${kickTime(p.kickoff)} ${TZ_LABEL}.`;
  const formP = m && (m.home.form || m.away.form) ? `Going into the game, ${[m.home.form ? `${p.home}'s last results read ${m.home.form.split('').join('-')}` : '', m.away.form ? `${p.away}'s read ${m.away.form.split('').join('-')}` : ''].filter(Boolean).join(', while ')}.` : '';
  const venueP = m && m.venue ? `The match is at ${m.venue}${m.city ? ' in ' + m.city : ''}.` : '';
  const title = `${p.home} vs ${p.away} Prediction, Betting Tips & Odds`;
  const body = `
<nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a> › <a href="/tips">Betting tips</a> › Preview</nav>
<section class="mr-hero pv-hero">
  <div class="mr-meta">${esc(p.country ? p.country + ' · ' : '')}${esc(p.league)} · ${kick(p.kickoff)}</div>
  <div class="mr-board">
    <div class="mr-team">${crestImg(homeT, 72)}<span>${esc(p.home)}</span>${m ? formDots(m.home.form) : ''}</div>
    <div class="mr-score">${m && m.state !== 'pre' ? `<span class="mr-nums"><b>${m.home.score}</b><i>–</i><b>${m.away.score}</b></span><small>${esc(m.state === 'in' ? 'Live' : 'Full time')}</small>` : `<span class="vs">VS</span><small>${kickTime(p.kickoff)} ${esc(TZ_LABEL)}</small>`}</div>
    <div class="mr-team">${crestImg(awayT, 72)}<span>${esc(p.away)}</span>${m ? formDots(m.away.form) : ''}</div>
  </div>
</section>
<div class="cols">
  <article class="col-main story">
    <h1>${esc(p.home)} vs ${esc(p.away)}: prediction and betting tips</h1>
    <div class="byline">By ${esc(SITE.name)} · ${dayLong(p.day)}</div>
    ${settled ? `<div class="pv-result">${p.picks.map(x => x.grade ? `<span>${esc(x.pick)}: ${gradeBadge(x.grade)}${x.result ? ` <small>Final score ${esc(x.result)}</small>` : ''}</span>` : '').join('')}${m && m.state === 'post' ? ` <a href="${matchUrl(m)}">Read the match report →</a>` : ''}</div>`
      : (m && m.state === 'post' ? `<div class="pv-result"><a href="${matchUrl(m)}">Full time: read the match report →</a></div>` : '')}
    <div class="mr-text"><p>${esc(intro)} ${esc(venueP)}</p>${formP ? `<p>${esc(formP)}</p>` : ''}</div>
    ${p.picks.map((x, i) => `<section class="pv-tip${i === 0 ? ' main' : ''}">
      <div class="pv-tip-head"><span class="lbl">${i === 0 ? (x.botd ? 'Bet of the Day' : 'Our tip') : 'Also consider'}</span>${x.source === 'acca' ? '<span class="pv-tag">In today\'s accumulator</span>' : ''}</div>
      <div class="pv-pick"><b>${esc(x.pick)}</b><span class="odds-pill">@ ${odds(x.price)}</span></div>
      ${x.probability != null ? `<div class="pv-prob">${probBar(x.probability)}</div>` : ''}
      <p>${explain(x.pick, p.home, p.away) ? esc(`What it means: ${explain(x.pick, p.home, p.away)}.`) : ''} ${esc(value(x))}</p>
      ${i === 0 && bm && !started ? `<a class="btn-go" href="${esc(bm.url)}" target="_blank" rel="${goRel}">Bet ${esc(x.pick)} at ${esc(bm.name)}</a>` : ''}
    </section>`).join('')}
    <section class="our-take"><h2>Our verdict</h2><p>${esc(`${main.pick} is our ${main.botd ? 'Bet of the Day' : 'pick'} for ${p.home} vs ${p.away}${main.probability != null ? `, rated a ${main.probability}% chance` : ''}${main.price ? ` at odds of ${odds(main.price)}` : ''}.`)} ${p.picks.length > 1 ? esc(`We also like ${p.picks.slice(1).map(x => x.pick).join(' and ')}.`) : ''} Even strong favourites lose, so stake only what you can afford.</p></section>
    <p class="source-line">Picks: Superior Tips settled picks dataset, superiortips.com, CC-BY 4.0. Locked before kick-off. 18+ only.</p>
  </article>
  <aside class="col-side">
    ${sideBookmakers(bookmakers)}
    <section class="box"><h2>More tips</h2><p style="margin:0 0 10px">See today's Bet of the Day, top picks and accumulator.</p><a class="more dark" href="/tips">All betting tips →</a></section>
  </aside>
</div>`;
  return layout({
    title: `${clip(title, 70)} | ${SITE.name}`,
    description: clip(`${p.home} vs ${p.away} prediction: our tip is ${main.pick}${main.price ? ' @ ' + odds(main.price) : ''}. Kick-off ${kick(p.kickoff)}. Form, odds analysis and best bets.`, 155),
    canonical: previewUrl(p), type: 'article', leagues, active: '/tips', sticky: bm,
    head: jsonLd({ '@context': 'https://schema.org', '@type': 'SportsEvent', name: `${p.home} vs ${p.away}`, startDate: p.kickoff,
      location: m && m.venue ? { '@type': 'Place', name: m.venue } : undefined, sport: 'Football',
      homeTeam: { '@type': 'SportsTeam', name: p.home }, awayTeam: { '@type': 'SportsTeam', name: p.away } }),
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

function sitemap(news, leagues, bookmakers = [], extra = []) {
  const urls = [['/reports', 'hourly'], ...extra.map(u => [u, 'daily']), ['/', 'hourly'], ['/news', 'hourly'], ['/scores', 'always'], ['/tips', 'daily'], ['/bookmakers', 'weekly'], ...bookmakers.map(b => [`/bookmakers/${b.id}`, 'weekly']), ...leagues.map(l => [`/news/${l.slug}`, 'hourly'])];
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:news="http://www.google.com/schemas/sitemap-news/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
${urls.map(([u, f]) => `<url><loc>${SITE.url}${u}</loc><changefreq>${f}</changefreq></url>`).join('\n')}
${news.map(a => `<url><loc>${SITE.url}${articleUrl(a)}</loc><lastmod>${new Date(a.modified).toISOString()}</lastmod>${
    Date.now() - new Date(a.published) < 2 * 864e5 ? `<news:news><news:publication><news:name>${esc(SITE.name)}</news:name><news:language>en</news:language></news:publication><news:publication_date>${new Date(a.published).toISOString()}</news:publication_date><news:title>${esc(a.headline)}</news:title></news:news>` : ''}${
    a.image ? `<image:image><image:loc>${esc(a.image.url)}</image:loc></image:image>` : ''}</url>`).join('\n')}
</urlset>`;
}

module.exports = { SITE, home, newsHub, article, scoresPage, bookmakersPage, reviewPage, tipsPage, reportPage, reportsHub, previewPage, matchUrl, previewUrl, notFound, rss, sitemap };
