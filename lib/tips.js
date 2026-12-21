// Betting tips from three open GitHub sources, fetched live and cached.
//  1. st0jka/superior-tips-predictions-dataset (CC-BY 4.0): daily Top picks, Bet of the Day,
//     Daily Accumulator (locked before kickoff) and a graded win/loss record.
//  2. karidasd/over-under-predictions (MIT): AI over/under 2.5 signals.
//  3. karidasd/football-predictions (MIT): AI 1X2, GG/NG and over/under predictions.
const fs = require('fs');
const path = require('path');

const RAW = 'https://raw.githubusercontent.com';
const ST = `${RAW}/st0jka/superior-tips-predictions-dataset/master/data`;
const OU = `${RAW}/karidasd/over-under-predictions/main/docs/data/predictions.json`;
const FP_TODAY = `${RAW}/karidasd/football-predictions/main/data/predictions_today.json`;
const FP_TOMORROW = `${RAW}/karidasd/football-predictions/main/data/predictions_tomorrow.json`;
const CACHE_MS = Number(process.env.TIPS_CACHE_MINUTES || 30) * 60 * 1000;
const LOCAL = process.env.TIPS_LOCAL_DIR; // offline testing: folder holding clones of the repos

const cache = new Map();

async function getText(url) {
  const hit = cache.get(url);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.text;
  try {
    let text;
    if (LOCAL) {
      // raw.githubusercontent.com/<owner>/<repo>/<branch>/<path> -> LOCAL/<repo>/<path>
      const [, , repo, , ...rest] = new URL(url).pathname.split('/');
      const f = path.join(LOCAL, repo, ...rest);
      text = fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '';
    } else {
      const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
      text = res.ok ? await res.text() : '';
      if (!res.ok && res.status !== 404) throw new Error(`HTTP ${res.status}`);
    }
    cache.set(url, { at: Date.now(), text });
    return text;
  } catch (err) {
    console.warn(`[tips] ${url}: ${err.message}`);
    return hit ? hit.text : '';
  }
}

// Small RFC 4180 CSV parser (quoted fields, commas and newlines inside quotes).
function parseCSV(text) {
  const rows = []; let row = [], field = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') q = false;
      else field += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field); field = '';
      if (row.length > 1 || row[0] !== '') rows.push(row);
      row = [];
    } else field += c;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  if (!rows.length) return [];
  const head = rows.shift().map(h => h.replace(/^\uFEFF/, '').trim());
  return rows.map(r => Object.fromEntries(head.map((h, i) => [h, (r[i] ?? '').trim()])));
}

const ym = d => d.toISOString().slice(0, 7);
const months = (n = 2) => { const out = []; const d = new Date(); for (let i = 0; i < n; i++) { out.push(ym(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - i, 1)))); } return out; };
const csvFor = async (folder, n = 2) => (await Promise.all(months(n).map(m => getText(`${ST}/${folder}/${m}.csv`)))).flatMap(parseCSV);
const today = () => new Date().toISOString().slice(0, 10);
const num = v => { const n = parseFloat(v); return isFinite(n) ? n : null; };

function pickRow(r) {
  return {
    day: r.day, rank: Number(r.rank || r.leg || 0), botd: r.bet_of_the_day === 'yes',
    kickoff: r.kickoff_utc, country: r.country, league: r.league, home: r.home, away: r.away,
    pick: (r.pick || '').replace(/^(Goals Over\/Under|Corners Over Under):/, m => m.startsWith('Goals') ? 'Goals:' : 'Corners:'),
    price: num(r.price), probability: num(r.probability), result: r.result || '', grade: r.grade || r.leg_grade || ''
  };
}

// Latest locked picks: today's UTC day if published, else the most recent day available.
async function superiorToday() {
  const [picks, legs] = await Promise.all([csvFor('before-kickoff/top-picks'), csvFor('before-kickoff/daily-accumulator')]);
  const days = [...new Set(picks.map(r => r.day))].sort();
  const t = today();
  const day = days.includes(t) ? t : days.filter(d => d <= t).pop() || days.pop() || null;
  const top = picks.filter(r => r.day === day).map(pickRow).sort((a, b) => a.rank - b.rank);
  const accDays = [...new Set(legs.map(r => r.day))].sort();
  const accDay = accDays.includes(t) ? t : accDays.filter(d => d <= t).pop() || null;
  const accLegs = legs.filter(r => r.day === accDay);
  const acca = accLegs.length ? { day: accDay, price: num(accLegs[0].ticket_price), legs: accLegs.map(pickRow).sort((a, b) => a.rank - b.rank) } : null;
  return { day, isToday: day === t, top, acca };
}

// Graded record from the settled files (rows join once they are seven days old).
async function superiorRecord(days = 30) {
  const [picks, legs] = await Promise.all([csvFor('top-picks', 3), csvFor('daily-accumulator', 3)]);
  const graded = picks.filter(r => r.grade).map(pickRow);
  const lastDay = graded.map(r => r.day).sort().pop();
  if (!lastDay) return null;
  const from = new Date(Date.parse(lastDay) - (days - 1) * 864e5).toISOString().slice(0, 10);
  const win = graded.filter(r => r.day >= from && r.day <= lastDay);
  const won = win.filter(r => r.grade === 'WON'), lost = win.filter(r => r.grade === 'LOST'), voids = win.filter(r => r.grade === 'VOID');
  const settled = won.length + lost.length;
  const profit = won.reduce((s, r) => s + (r.price - 1), 0) - lost.length; // 1 unit level stakes
  const tickets = new Map();
  for (const r of legs) if (r.day >= from && r.day <= lastDay && r.ticket_grade) tickets.set(r.day, r.ticket_grade);
  const tw = [...tickets.values()].filter(g => g === 'WON').length;
  const recentDays = [...new Set(graded.map(r => r.day))].sort().slice(-5).reverse();
  return {
    from, to: lastDay, picks: win.length, won: won.length, lost: lost.length, void: voids.length,
    strike: settled ? Math.round((won.length / settled) * 100) : null,
    profit: Math.round(profit * 100) / 100, roi: settled ? Math.round((profit / settled) * 1000) / 10 : null,
    accaWon: tw, accaTotal: tickets.size,
    recent: recentDays.map(d => ({ day: d, picks: graded.filter(r => r.day === d).sort((a, b) => a.rank - b.rank) }))
  };
}

const pct = v => { const n = parseInt(String(v || '').replace('%', ''), 10); return isFinite(n) ? n : null; };

// karidasd feeds: only matches that have not kicked off yet and belong to today or tomorrow.
async function karidasd() {
  const now = Date.now();
  const soon = m => { const t = Date.parse(m.date); return isFinite(t) && t > now - 2 * 3600e3 && t < now + 36 * 3600e3; };
  const parse = t => { try { return JSON.parse(t || '{}'); } catch { return {}; } };
  const [ou, fpT, fpN] = (await Promise.all([getText(OU), getText(FP_TODAY), getText(FP_TOMORROW)])).map(parse);
  const overUnder = (ou.matches || []).filter(soon).map(m => ({
    kickoff: m.date, league: m.league, home: m.home_team, away: m.away_team, homeLogo: m.home_logo, awayLogo: m.away_logo,
    tip: m.short_tip, confidence: pct(m.confidence), xg: num(m.total_xg), advice: m.advice
  }));
  const seen = new Set();
  const ai = [...(fpT.matches || []), ...(fpN.matches || [])].filter(soon).filter(m => !seen.has(m.fixture_id) && seen.add(m.fixture_id)).map(m => ({
    kickoff: m.date, league: m.league, home: m.home_team, away: m.away_team, homeLogo: m.home_logo, awayLogo: m.away_logo,
    tip: m.short_tip, gg: m.prediction_gg, ou: m.prediction_ou, advice: m.advice,
    probs: [pct(m.percent_home), pct(m.percent_draw), pct(m.percent_away)], odds: m.odds || {}
  }));
  const byTime = (a, b) => Date.parse(a.kickoff) - Date.parse(b.kickoff);
  return { overUnder: overUnder.sort(byTime), ai: ai.sort(byTime) };
}

async function all() {
  const [today, record, k] = await Promise.all([superiorToday(), superiorRecord(), karidasd()]);
  return { today, record, ...k };
}

// Every locked pick (top picks + accumulator legs) for the last two months, with settled grades merged in.
async function lockedPicks() {
  const [tp, acc, settledTp, settledAcc] = await Promise.all([
    csvFor('before-kickoff/top-picks'), csvFor('before-kickoff/daily-accumulator'), csvFor('top-picks'), csvFor('daily-accumulator')]);
  const key = r => [r.day, r.home, r.away, (r.pick || '').replace(/^(Goals Over\/Under|Corners Over Under):/, x => x.startsWith('Goals') ? 'Goals:' : 'Corners:')].join('|');
  const graded = new Map();
  for (const r of [...settledTp, ...settledAcc]) graded.set(key(r), { result: r.result, grade: r.grade || r.leg_grade });
  return [...tp.map(r => ({ ...pickRow(r), source: 'top' })), ...acc.map(r => ({ ...pickRow(r), source: 'acca', ticketPrice: num(r.ticket_price) }))]
    .map(p => ({ ...p, ...(graded.get(key(p)) || {}) }));
}

module.exports = { all, superiorToday, lockedPicks };
