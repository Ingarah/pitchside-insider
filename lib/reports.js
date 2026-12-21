// Original match reports, written by this site from match facts (score, goals, cards, stats, venue).
// No text from ESPN is used: only the data in its scoreboard feed.
const espn = require('./espn');

const DAYS = Number(process.env.REPORT_DAYS || 6);

const ymd = d => d.toISOString().slice(0, 10).replace(/-/g, '');
const ordinal = n => { const s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); };
const minuteOf = c => { const m = String(c || '').match(/^(\d+)(?:'\+(\d+))?/); return m ? Number(m[1]) + (m[2] ? Number(m[2]) / 100 : 0) : 0; };
const minuteText = c => { const m = String(c || '').match(/^(\d+)'(?:\+(\d+)')?/); if (!m) return String(c || ''); return m[2] ? `${ordinal(Number(m[1]))} minute (+${m[2]})` : `${ordinal(Number(m[1]))} minute`; };
const hash = s => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
const choose = (arr, seed) => arr[seed % arr.length];
const stat = (c, name) => { const s = (c.statistics || []).find(x => x.name === name); const v = s ? parseFloat(s.displayValue) : NaN; return isFinite(v) ? v : null; };

function normalise({ ev, league }) {
  const comp = (ev.competitions || [])[0] || {};
  const st = (ev.status && ev.status.type) || {};
  const side = ha => {
    const c = (comp.competitors || []).find(x => x.homeAway === ha) || {};
    const t = c.team || {};
    return {
      id: String(t.id || ''), name: t.displayName || t.shortDisplayName || '', short: t.shortDisplayName || t.displayName || '',
      abbr: t.abbreviation || '', logo: t.logo || '', score: Number(c.score || 0), form: c.form || '',
      record: (c.records && c.records[0] && c.records[0].summary) || '',
      stats: { possession: stat(c, 'possessionPct'), shots: stat(c, 'totalShots'), onTarget: stat(c, 'shotsOnTarget'), corners: stat(c, 'wonCorners'), fouls: stat(c, 'foulsCommitted') }
    };
  };
  const home = side('home'), away = side('away');
  const teamOf = id => (String(id) === home.id ? 'home' : String(id) === away.id ? 'away' : null);
  const events = (comp.details || []).map(d => ({
    minute: (d.clock && d.clock.displayValue) || '', order: minuteOf(d.clock && d.clock.displayValue),
    side: teamOf(d.team && d.team.id), player: ((d.athletesInvolved || [])[0] || {}).displayName || '',
    goal: !!d.scoringPlay, pen: !!d.penaltyKick, og: !!d.ownGoal, shootout: !!d.shootout,
    yellow: !!d.yellowCard, red: !!d.redCard
  })).filter(e => e.side && !e.shootout).sort((a, b) => a.order - b.order);
  const slug = `${espn.slugify(home.short)}-vs-${espn.slugify(away.short)}-${ev.id}`;
  return {
    id: String(ev.id), slug, date: comp.date || ev.date, league, state: st.state, completed: !!st.completed, detail: st.detail || st.shortDetail || '',
    venue: (comp.venue && comp.venue.fullName) || (ev.venue && ev.venue.displayName) || '',
    city: (comp.venue && comp.venue.address && comp.venue.address.city) || '',
    attendance: comp.attendance || null, stage: comp.altGameNote || '', home, away, events
  };
}

// All matches in the last DAYS days (and today) across the leagues.
async function recentMatches() {
  const dates = []; const now = Date.now();
  for (let i = -1; i < DAYS; i++) dates.push(ymd(new Date(now - i * 864e5)));
  const jobs = [];
  for (const l of espn.LEAGUES) for (const d of dates) jobs.push(espn.rawScoreboard(l, d));
  const seen = new Map();
  for (const list of await Promise.all(jobs)) for (const x of list) if (x.ev && x.ev.id && !seen.has(String(x.ev.id))) seen.set(String(x.ev.id), normalise(x));
  return [...seen.values()];
}

async function reports() {
  return (await recentMatches()).filter(m => m.state === 'post' && m.completed && m.home.name && m.away.name)
    .sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
}

async function findReport(id) { return (await reports()).find(m => m.id === id) || null; }

// ---------- The writer ----------
function write(m) {
  const seed = hash(m.id);
  const H = m.home, A = m.away;
  const draw = H.score === A.score;
  const W = H.score > A.score ? H : A, L = W === H ? A : H;
  const margin = Math.abs(H.score - A.score);
  const total = H.score + A.score;
  const goals = m.events.filter(e => e.goal);
  const scorerOf = e => e.og ? `an own goal by ${e.player || 'a defender'}` : (e.player || (e.side === 'home' ? H.short : A.short));
  const teamName = s => (s === 'home' ? H.short : A.short);
  const where = m.venue ? ` at ${m.venue}${m.city ? ` in ${m.city}` : ''}` : '';
  const comp = m.league.name;

  // Headline
  let headline;
  if (draw && total === 0) headline = choose([`${H.short} and ${A.short} play out goalless draw`, `No way through as ${H.short} and ${A.short} draw 0–0`, `${H.short} 0–0 ${A.short}: honours even in stalemate`], seed);
  else if (draw) headline = choose([`${H.short} and ${A.short} share the points in ${H.score}–${A.score} draw`, `${H.short} ${H.score}–${A.score} ${A.short}: spoils shared`, `${H.short} and ${A.short} settle for ${H.score}–${A.score} draw`], seed);
  else if (margin >= 3) headline = choose([`${W.short} thrash ${L.short} ${W.score}–${L.score}`, `Rampant ${W.short} put ${W.score} past ${L.short}`, `${W.short} run riot in ${W.score}–${L.score} win over ${L.short}`], seed);
  else if (margin === 1 && total >= 5) headline = choose([`${W.short} edge ${L.short} in ${W.score}–${L.score} thriller`, `${W.short} win ${total}-goal thriller against ${L.short}`], seed);
  else if (margin === 1) headline = choose([`${W.short} edge past ${L.short} ${W.score}–${L.score}`, `${W.short} squeeze past ${L.short}`, `${W.short} hold on for ${W.score}–${L.score} win over ${L.short}`], seed);
  else headline = choose([`${W.short} beat ${L.short} ${W.score}–${L.score}`, `${W.short} see off ${L.short} with ${W.score}–${L.score} win`, `${W.short} too strong for ${L.short}`], seed);
  if (!draw && W === A && seed % 3 === 0) headline = `${W.short} win ${W.score}–${L.score} at ${L.short}`;

  const paras = [];
  const dateStr = new Date(m.date).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });

  // Intro
  if (draw) paras.push(`${H.name} and ${A.name} drew ${H.score}–${A.score} in the ${comp}${where} on ${dateStr}.`);
  else if (W === H) paras.push(`${H.name} beat ${A.name} ${H.score}–${A.score} in the ${comp}${where} on ${dateStr}.`);
  else paras.push(`${A.name} won ${A.score}–${H.score} away at ${H.name} in the ${comp}${where} on ${dateStr}.`);
  if (m.attendance) paras[0] += ` The match was watched by a crowd of ${Number(m.attendance).toLocaleString('en-GB')}.`;

  // Goals, in order
  if (goals.length) {
    let h = 0, a = 0; const lines = [];
    goals.forEach((g, i) => {
      const before = [h, a];
      if (g.side === 'home') h++; else a++;
      const forName = teamName(g.side), mine = g.side === 'home' ? h : a, theirs = g.side === 'home' ? a : h;
      const how = g.pen ? ' from the penalty spot' : '';
      const who = scorerOf(g);
      let s;
      if (i === 0) s = choose([`${who} opened the scoring for ${forName}${how} in the ${minuteText(g.minute)}`, `${forName} took the lead in the ${minuteText(g.minute)} through ${who}${how}`], seed + i);
      else if (mine === theirs) s = `${who} levelled for ${forName}${how} in the ${minuteText(g.minute)}`;
      else if (before[0] === before[1] && mine > theirs) s = `${who} put ${forName} ahead${how} in the ${minuteText(g.minute)}`;
      else if (mine > theirs && mine - theirs >= 2) s = `${who} made it ${g.side === 'home' ? h + '–' + a : a + '–' + h} to ${forName}${how} in the ${minuteText(g.minute)}`;
      else if (mine < theirs) s = `${who} pulled one back for ${forName}${how} in the ${minuteText(g.minute)}`;
      else s = `${who} scored for ${forName}${how} in the ${minuteText(g.minute)}`;
      lines.push(s);
    });
    // Join into readable sentences of up to two goals each
    for (let i = 0; i < lines.length; i += 2) paras.push(lines.slice(i, i + 2).join(', and ') + '.');
    const last = goals[goals.length - 1];
    if (!draw && last && last.order >= 80 && margin === 1 && (last.side === 'home') === (W === H)) paras.push(`It proved to be the winner, settling a tight contest late on.`);
    if (draw && last && last.order >= 80) paras.push(`That late goal rescued a point for ${teamName(last.side)}.`);
  } else if (total > 0) {
    paras.push(`${draw ? 'Both sides found the net' : `${W.short} scored ${W.score === 1 ? 'the only goal' : W.score + ' times'}`}, though a full goal timeline is not available for this match.`);
  } else {
    paras.push(choose([`Neither side could find a breakthrough over the 90 minutes.`, `Chances were at a premium and neither goalkeeper was beaten.`], seed));
  }

  // Stats
  const hs = H.stats, as = A.stats;
  if (hs.possession != null && as.possession != null) {
    const pHigh = hs.possession >= as.possession ? H : A, pLow = pHigh === H ? A : H;
    const p = Math.round(pHigh.stats.possession);
    let s = `${pHigh.short} had more of the ball with ${p}% possession`;
    if (!draw && pHigh === L) s = `${L.short} had more of the ball (${p}% possession) but could not turn it into ${L.score > 0 ? 'enough goals' : 'a goal'}`;
    if (hs.shots != null && as.shots != null) s += `, and the shot count finished ${H.short} ${hs.shots}–${as.shots} ${A.short}`;
    if (hs.onTarget != null && as.onTarget != null) s += ` (${hs.onTarget}–${as.onTarget} on target)`;
    paras.push(s + '.');
    if (hs.corners != null && as.corners != null && hs.corners + as.corners > 0) paras.push(`${hs.corners >= as.corners ? H.short : A.short} won the corner count ${Math.max(hs.corners, as.corners)}–${Math.min(hs.corners, as.corners)}.`);
  }

  // Discipline
  const reds = m.events.filter(e => e.red), yel = m.events.filter(e => e.yellow && !e.red);
  if (reds.length) paras.push(reds.map(r => `${r.player || 'A player'} was sent off for ${teamName(r.side)} in the ${minuteText(r.minute)}`).join(', and ') + '.');
  if (yel.length) {
    const hy = yel.filter(e => e.side === 'home').length, ay = yel.filter(e => e.side === 'away').length;
    paras.push(`The referee showed ${yel.length} yellow card${yel.length > 1 ? 's' : ''}: ${hy} to ${H.short} and ${ay} to ${A.short}.`);
  }

  // Form
  const formLine = t => t.form ? `${t.short}'s recent form reads ${t.form.split('').join('-')}` : '';
  const f = [formLine(H), formLine(A)].filter(Boolean);
  if (f.length) paras.push(f.join(', while ') + '.');

  const scorers = side => goals.filter(g => g.side === side).map(g => `${g.og ? (g.player || 'Own goal') + ' (og)' : g.player}${g.pen ? ' (pen)' : ''} ${g.minute}`);
  const summary = paras[0];
  return { headline, paras, summary, scorers: { home: scorers('home'), away: scorers('away') } };
}

module.exports = { reports, findReport, write, recentMatches };
