// Match previews: one page per match that has a locked tip, written by this site.
const tips = require('./tips');
const reports = require('./reports');
const { slugify } = require('./espn');

const clean = s => String(s || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/\b(fc|cf|sc|afc|ac|club|cd|ud|sd|de|the|united|utd|city)\b/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();
const sameTeam = (a, b) => { const x = clean(a), y = clean(b); return !!x && !!y && (x === y || x.includes(y) || y.includes(x)); };

// Plain-English meaning of a market.
function explain(pick, home, away) {
  const p = String(pick || '');
  let m;
  if ((m = p.match(/^Goals:\s*(Over|Under)\s*([\d.]+)/i))) {
    const n = Number(m[2]);
    return m[1].toLowerCase() === 'over' ? `the match needs at least ${Math.ceil(n)} goal${Math.ceil(n) > 1 ? 's' : ''} in total` : `the match must finish with ${Math.floor(n)} goal${Math.floor(n) === 1 ? '' : 's'} or fewer in total`;
  }
  if ((m = p.match(/^(Home|Away) Goals:\s*(Over|Under)\s*([\d.]+)/i)) || (m = p.match(/^Total - (Home|Away):\s*(Over|Under)\s*([\d.]+)/i))) {
    const team = m[1].toLowerCase() === 'home' ? home : away, n = Number(m[3]);
    return m[2].toLowerCase() === 'over' ? `${team} need to score at least ${Math.ceil(n)} goal${Math.ceil(n) > 1 ? 's' : ''}` : `${team} must score ${Math.floor(n)} goal${Math.floor(n) === 1 ? '' : 's'} or fewer`;
  }
  if ((m = p.match(/^Corners:\s*(Over|Under)\s*([\d.]+)/i))) {
    const n = Number(m[2]);
    return m[1].toLowerCase() === 'over' ? `there need to be at least ${Math.ceil(n)} corners in the match` : `the match must have ${Math.floor(n)} corners or fewer`;
  }
  if ((m = p.match(/^Double Chance:\s*(Home|Draw|Away)\/(Home|Draw|Away)/i))) {
    const name = x => x.toLowerCase() === 'home' ? `${home} win` : x.toLowerCase() === 'away' ? `${away} win` : 'a draw';
    return `the bet wins with ${name(m[1])} or ${name(m[2])}`;
  }
  if ((m = p.match(/^(?:Match Winner|1X2|Full Time Result):\s*(Home|Draw|Away)/i))) return m[1].toLowerCase() === 'draw' ? 'the match must end level' : `${m[1].toLowerCase() === 'home' ? home : away} must win`;
  if ((m = p.match(/^Both Teams (?:To )?Score:\s*(Yes|No)/i))) return m[1].toLowerCase() === 'yes' ? 'both teams need to score' : 'at least one team must fail to score';
  return '';
}

function build(day, home, away, picks, match) {
  const first = picks[0];
  const slug = `${slugify(home)}-vs-${slugify(away)}-${day}`;
  return { slug, day, home, away, kickoff: first.kickoff, country: first.country, league: first.league, picks, match };
}

// All previews: picks grouped by match, joined to ESPN data where the teams line up.
async function previews() {
  const [picks, matches] = await Promise.all([tips.lockedPicks(), reports.recentMatches().catch(() => [])]);
  const groups = new Map();
  for (const p of picks) {
    const k = `${p.day}|${p.home}|${p.away}`;
    if (!groups.has(k)) groups.set(k, []);
    const g = groups.get(k);
    if (!g.some(x => x.pick === p.pick)) g.push(p);
  }
  const out = [];
  for (const [k, ps] of groups) {
    const [day, home, away] = k.split('|');
    ps.sort((a, b) => (a.source === 'top' ? a.rank : 10 + a.rank) - (b.source === 'top' ? b.rank : 10 + b.rank));
    const ko = Date.parse(ps[0].kickoff);
    const match = matches.find(m => Math.abs(Date.parse(m.date) - ko) < 3 * 3600e3 && sameTeam(m.home.name, home) && sameTeam(m.away.name, away)) || null;
    out.push(build(day, home, away, ps, match));
  }
  return out.sort((a, b) => Date.parse(b.kickoff) - Date.parse(a.kickoff));
}

async function findPreview(slug) { return (await previews()).find(p => p.slug === slug) || null; }

module.exports = { previews, findPreview, explain };
