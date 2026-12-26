"use strict";
// Scores and standings from ESPN's public scoreboard feed (free, no key, unofficial), the same feed the
// frame's Sports page uses (a port of Scores.kt). Followed teams look like "NFL:Patriots", as on the frame.

const Sports = (() => {
  const LEAGUES = [["NFL", "🏈", "football/nfl"], ["MLB", "⚾", "baseball/mlb"]];
  const TEAMS = {
    NFL: ["Cardinals", "Falcons", "Ravens", "Bills", "Panthers", "Bears", "Bengals", "Browns", "Cowboys", "Broncos", "Lions", "Packers", "Texans", "Colts", "Jaguars", "Chiefs", "Raiders", "Chargers", "Rams", "Dolphins", "Vikings", "Patriots", "Saints", "Giants", "Jets", "Eagles", "Steelers", "49ers", "Seahawks", "Buccaneers", "Titans", "Commanders"],
    MLB: ["Diamondbacks", "Athletics", "Braves", "Orioles", "Red Sox", "Cubs", "White Sox", "Reds", "Guardians", "Rockies", "Tigers", "Astros", "Royals", "Angels", "Dodgers", "Marlins", "Brewers", "Twins", "Mets", "Yankees", "Phillies", "Pirates", "Padres", "Giants", "Mariners", "Cardinals", "Rays", "Rangers", "Blue Jays", "Nationals"],
  };
  const BASE = "https://site.api.espn.com/apis/site/v2/sports/";
  const get = async url => { const r = await fetch(url); if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); };
  const startOf = iso => { const t = Date.parse(/T\d\d:\d\dZ$/.test(iso) ? iso.slice(0, -1) + ":00Z" : iso); return isNaN(t) ? null : t; };
  const dayOf = ms => { const d = new Date(ms); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); };

  function parse(league, emoji, path, ev) {
    const comp = (ev.competitions || [])[0]; if (!comp) return null;
    const cs = comp.competitors || []; if (cs.length < 2) return null;
    const status = ((comp.status || ev.status) || {}).type || {};
    const startMs = startOf(ev.date || ""); if (startMs == null) return null;
    const side = c => { const t = c.team || {}; return { id: t.id, abbr: t.abbreviation || "", name: t.name || "", fullName: t.displayName || "", score: c.score || "",
      record: ((c.records || [])[0] || {}).summary || "", winner: !!c.winner, logo: t.logo || "" }; };
    const away = side(cs.find(c => c.homeAway === "away") || cs[0]), home = side(cs.find(c => c.homeAway === "home") || cs[1]);
    const sit = comp.situation;
    let situation = "";
    if (sit && sit.downDistanceText) situation = sit.downDistanceText;
    else if (sit && "balls" in sit) {
      const on = [["onFirst", "1st"], ["onSecond", "2nd"], ["onThird", "3rd"]].filter(x => sit[x[0]]).map(x => x[1]);
      situation = `${sit.balls}-${sit.strikes}, ${sit.outs} out` + (on.length ? ", on " + on.join(" & ") : "");
    }
    const leaders = [];
    const addLeaders = arr => (arr || []).forEach(cat => {
      const top = (cat.leaders || [])[0]; const a = top && top.athlete; if (!a) return;
      leaders.push(`${cat.shortDisplayName || cat.displayName}: ${a.shortName || a.displayName} ${top.displayValue}`);
    });
    addLeaders(comp.leaders); if (!leaders.length) cs.forEach(c => addLeaders(c.leaders));
    const tv = (((comp.broadcasts || [])[0] || {}).names || [])[0] || "";
    const g = { league, emoji, path, id: ev.id, state: status.state || "pre", startMs, detail: (status.shortDetail || "").replace(" - ", " "),
      away, home, situation, lastPlay: (sit && sit.lastPlay && sit.lastPlay.text) || "", leaders: leaders.slice(0, 4), tv,
      venue: (comp.venue || {}).fullName || "", note: ((comp.notes || [])[0] || {}).headline || "" };
    g.live = g.state === "in";
    g.day = dayOf(startMs);
    g.status = g.state === "post" ? g.detail + " · " + g.day.toLocaleDateString("en-US", { weekday: "short", month: "numeric", day: "numeric" }) : g.detail;
    g.line = g.state === "pre" ? `${emoji} ${away.abbr} @ ${home.abbr} · ${g.detail}` : `${emoji} ${away.abbr} ${away.score}  ${home.abbr} ${home.score} · ${g.status}`;
    return g;
  }

  /** Upcoming games always; live always; finals for about 36 hours (as on the frame). */
  const keep = g => g.state !== "post" || Date.now() - g.startMs <= 40 * 3600e3;
  const isFollowed = (g, followed) => followed.includes(`${g.league}:${g.away.name}`) || followed.includes(`${g.league}:${g.home.name}`);

  /** This week's board plus yesterday's, for both leagues. */
  async function games() {
    const y = new Date(Date.now() - 864e5), ymd = `${y.getFullYear()}${String(y.getMonth() + 1).padStart(2, "0")}${String(y.getDate()).padStart(2, "0")}`;
    const out = [], now = Date.now();
    await Promise.all(LEAGUES.map(async ([league, emoji, path]) => {
      const seen = new Set();
      for (const q of ["", "?dates=" + ymd]) {
        try {
          const j = await get(BASE + path + "/scoreboard" + q);
          for (const ev of j.events || []) {
            if (seen.has(ev.id)) continue; seen.add(ev.id);
            const g = parse(league, emoji, path, ev); if (!g) continue;
            if (g.state === "pre" && g.startMs - now > 7 * 864e5) continue;
            if (keep(g)) out.push(g);
          }
        } catch (e) { /* that league is unavailable right now */ }
      }
    }));
    return out;
  }
  /** Live first, then recent finals, then upcoming (followed teams first in each). */
  function sorted(list, followed) {
    const rank = g => g.live ? 0 : g.state === "post" ? 1 : 2;
    return list.slice().sort((a, b) => rank(a) - rank(b) || (isFollowed(b, followed) - isFollowed(a, followed)) ||
      (rank(a) === 1 ? b.startMs - a.startMs : a.startMs - b.startMs));
  }

  /** Game details: win chances, betting line, last plays and box score. */
  async function summary(g) {
    const j = await get(`${BASE}${g.path}/summary?event=${g.id}`);
    const out = { predictor: null, line: "", plays: [], teams: [] };
    const p = j.predictor;
    if (p && p.homeTeam && p.awayTeam) out.predictor = { home: +p.homeTeam.gameProjection || 0, away: +p.awayTeam.gameProjection || 0 };
    const wp = (j.winprobability || []).slice(-1)[0];
    if (wp && wp.homeWinPercentage != null) out.predictor = { home: wp.homeWinPercentage * 100, away: (1 - wp.homeWinPercentage - (wp.tiePercentage || 0)) * 100 };
    const pc = (j.pickcenter || [])[0];
    if (pc) out.line = [pc.details, pc.overUnder ? "O/U " + pc.overUnder : ""].filter(Boolean).join(" · ");
    if (j.drives && j.drives.previous) out.plays = j.drives.previous.slice(-4).reverse().map(d => [(d.team || {}).abbreviation, d.displayResult || d.result, d.description].filter(Boolean).join(" · "));
    else if (j.plays) out.plays = j.plays.filter(x => x.scoringPlay || x.type && /end|home run/i.test(x.type.text || "")).slice(-5).reverse().map(x => x.text);
    const WANT = ["totalYards", "netPassingYards", "rushingYards", "turnovers", "possessionTime", "thirdDownEff", "hits", "errors", "homeRuns", "strikeouts"];
    for (const t of ((j.boxscore || {}).teams || [])) {
      const st = t.statistics || [], pick = WANT.map(n => st.find(x => x.name === n)).filter(Boolean);
      out.teams.push({ abbr: (t.team || {}).abbreviation, stats: (pick.length ? pick : st.slice(0, 6)).map(x => `${x.label || x.name}: ${x.displayValue}`) });
    }
    return out;
  }

  /** Division standings: [{ name, teams: [{ name, abbr, record, gb, streak, seed, clinch }] }]. */
  async function standings(path) {
    const j = await get(`https://site.api.espn.com/apis/v2/sports/${path}/standings?level=3`);
    const out = [], key = {};
    for (const conf of j.children || []) for (const div of conf.children || []) {
      const teams = ((div.standings || {}).entries || []).map(e => {
        const s = {}; for (const x of e.stats || []) { s[x.name] = x.displayValue; if (x.name === "clincher" && x.displayValue) key[x.displayValue] = x.description || ""; }
        return { id: e.team.id, name: e.team.name || e.team.displayName, abbr: e.team.abbreviation, record: s.overall || `${s.wins}-${s.losses}`, gb: s.gamesBehind || "", streak: s.streak || "", seed: s.playoffSeed || "", clinch: s.clincher || "", pct: +(s.winPercent || 0) };
      }).sort((a, b) => b.pct - a.pct);
      out.push({ name: div.name, teams });
    }
    out.key = key; // the letters ESPN puts before team names, e.g. { z: "Clinched Division" }
    return out;
  }

  // Depth charts from sources that allow browser requests (CORS). Same shape as ESPN's: [{ name, spots: [{ pos, players }] }].
  const NFL_ORDER = [["Offense", ["QB", "RB", "LWR", "RWR", "SWR", "TE", "LT", "LG", "C", "RG", "RT"]],
    ["Defense", ["LDE", "LDT", "NT", "RDT", "RDE", "LOLB", "LILB", "MLB", "RILB", "ROLB", "WLB", "SLB", "LCB", "RCB", "NB", "FS", "SS", "WS"]],
    ["Special teams", ["K", "P", "LS", "KR", "PR"]]];
  const NFL_FIX = { WSH: "WAS" }, MLB_FIX = { CHW: "CWS", ARI: "AZ" };
  async function sleeperDepth() {
    const old = cfgGet("sleeperDepth");
    if (old && Date.now() - old.at < 12 * 3600000) return old.teams;
    // About 2.5 MB once every 12 hours; only the depth chart is kept.
    const all = await get("https://api.sleeper.app/v1/players/nfl"), teams = {};
    for (const p of Object.values(all)) {
      if (!p.team || p.depth_chart_order == null || !p.depth_chart_position) continue;
      ((teams[p.team] = teams[p.team] || {})[p.depth_chart_position] = teams[p.team][p.depth_chart_position] || [])
        .push([p.depth_chart_order, p.full_name || `${p.first_name} ${p.last_name}`, p.injury_status || ""]);
    }
    cfgSet("sleeperDepth", { at: Date.now(), teams });
    return teams;
  }
  async function altDepth(path, abbr) {
    if (!abbr) return null;
    if (path.includes("nfl")) {
      const t = (await sleeperDepth())[NFL_FIX[abbr] || abbr]; if (!t) return null;
      return NFL_ORDER.map(([name, poss]) => ({ name, spots: poss.filter(p => t[p]).map(p => ({ pos: p.replace(/^[LRS](WR)$/, "WR"),
        players: t[p].sort((a, b) => a[0] - b[0]).map(x => x[1]), hurt: Object.fromEntries(t[p].filter(x => x[2]).map(x => [x[1], x[2]])) })) })).filter(d => d.spots.length);
    }
    if (path.includes("mlb")) {
      const teams = cfgGet("mlbTeams") || (await get("https://statsapi.mlb.com/api/v1/teams?sportId=1")).teams.map(t => [t.abbreviation, t.id]);
      cfgSet("mlbTeams", teams);
      const hit = teams.find(t => t[0] === (MLB_FIX[abbr] || abbr)); if (!hit) return null;
      const j = await get(`https://statsapi.mlb.com/api/v1/teams/${hit[1]}/roster/depthChart`), by = {};
      for (const r of j.roster || []) { let pos = (r.position || {}).abbreviation || "?"; if (pos === "CP") pos = "CL"; if (pos === "P") pos = "RP"; (by[pos] = by[pos] || []).push(r.person.fullName); }
      const ORDER = ["SP", "RP", "CL", "C", "1B", "2B", "3B", "SS", "LF", "CF", "RF", "DH"];
      return [{ name: "Depth chart", spots: ORDER.filter(p => by[p]).map(p => ({ pos: p, players: by[p] })) }];
    }
    return null;
  }
  function cfgGet(k) { try { return JSON.parse(localStorage.getItem("frame." + k) || "null"); } catch (e) { return null; } }
  function cfgSet(k, v) { try { localStorage.setItem("frame." + k, JSON.stringify(v)); } catch (e) { /* full */ } }

  /** Everything for one team's page: info, schedule, roster (with injuries), depth chart, season stats, news. */
  async function team(path, id) {
    const base = `${BASE}${path}/teams/${id}`, opt = p => p.catch(() => null);
    // Every part is optional: ESPN doesn't send the browser permission (CORS) for /teams/{id} or /depthcharts,
    // so the team's name, record and logo come from /schedule, which does.
    const [info, sched, roster, depth, stats, news] = await Promise.all([opt(get(base)), opt(get(base + "/schedule")), opt(get(base + "/roster")),
      opt(get(base + "/depthcharts")), opt(get(base + "/statistics")), opt(get(`${BASE}${path}/news?team=${id}&limit=8`))]);
    if (!info && !sched && !roster) throw new Error("ESPN didn't answer");
    const t = (info && info.team) || {}, st = (sched && sched.team) || {}, rt = (roster && roster.team) || {};
    const out = { id, path, name: t.displayName || st.displayName || rt.displayName || "", short: t.name || st.name || rt.name || t.shortDisplayName || "",
      abbr: t.abbreviation || st.abbreviation || rt.abbreviation || "", logo: ((t.logos || [])[0] || {}).href || st.logo || rt.logo || "",
      color: (t.color || st.color || rt.color) ? "#" + (t.color || st.color || rt.color) : "",
      record: (((t.record || {}).items || [])[0] || {}).summary || st.recordSummary || rt.recordSummary || "", standing: t.standingSummary || st.standingSummary || rt.standingSummary || "",
      web: ((t.links || []).find(l => (l.rel || []).includes("clubhouse")) || {}).href || st.clubhouse || rt.clubhouse || "" };
    // schedule
    out.games = ((sched && sched.events) || []).map(e => {
      const c = (e.competitions || [])[0] || {}, cs = c.competitors || [];
      const me = cs.find(x => x.team && x.team.id == id) || {}, them = cs.find(x => x !== me) || {};
      const sc = x => (x.score && typeof x.score === "object" ? x.score.displayValue : x.score) || "";
      const st = ((c.status || {}).type) || {};
      return { id: e.id, date: startOf(e.date || ""), week: path.includes("nfl") ? (e.week || {}).text || "" : "", state: st.state || "pre", detail: st.shortDetail || "",
        home: me.homeAway === "home", opp: (them.team || {}).abbreviation || "", oppName: (them.team || {}).displayName || "",
        my: sc(me), their: sc(them), win: me.winner, tv: (((c.broadcasts || [])[0] || {}).media || {}).shortName || "",
        probables: cs.map(x => ((x.probables || [])[0] || {}).athlete).filter(Boolean).map(a => a.displayName) };
    }).sort((a, b) => a.date - b.date);
    // roster and injuries
    out.injuries = [];
    for (const g of (roster && roster.athletes) || []) for (const a of g.items || []) {
      const inj = (a.injuries || [])[0], st = (a.status || {}).type;
      if (g.position === "practiceSquad" || /practice/i.test((a.status || {}).name || "")) continue;
      if (inj || g.position === "injuredReserveOrOut" || (st && st !== "active"))
        out.injuries.push({ name: a.displayName, pos: (a.position || {}).abbreviation || "", status: inj ? inj.status : (a.status || {}).name || "Out" });
    }
    out.coach = (((roster && roster.coach) || [])[0] || {});
    out.roster = {};
    for (const g of (roster && roster.athletes) || []) for (const a of g.items || []) {
      if (g.position === "practiceSquad") continue;
      const pos = (a.position || {}).abbreviation || ""; (out.roster[pos] = out.roster[pos] || []).push(a.displayName);
    }
    // depth chart: starter and backups at each spot
    out.depth = ((depth && depth.depthchart) || []).map(dc => ({ name: dc.name,
      spots: Object.values(dc.positions || {}).map(v => ({ pos: (v.position || {}).abbreviation || "", players: (v.athletes || []).map(a => a.displayName) })) }));
    // season stats, a few that matter per category
    const WANT = ["totalPointsPerGame", "totalPoints", "netPassingYards", "passingTouchdowns", "interceptions", "rushingYards", "rushingTouchdowns", "sacks",
      "totalTakeaways", "fumblesLost", "avg", "homeRuns", "runs", "RBIs", "OPS", "stolenBases", "ERA", "wins", "saves", "strikeouts", "WHIP", "errors", "fieldingPct"];
    const shown = new Set();
    out.stats = (((stats && stats.results && stats.results.stats) || {}).categories || []).map(c => {
      const picked = WANT.map(n => (c.stats || []).find(x => x.name === n)).filter(x => x && !shown.has(x.name) && shown.add(x.name));
      return { name: c.displayName || c.name, stats: picked.map(x => ({ label: x.displayName || x.name, value: x.displayValue, rank: x.rankDisplayValue || "" })) };
    }).filter(c => c.stats.length);
    // ESPN's depth chart is blocked in browsers: use Sleeper (NFL) or MLB's own stats service instead.
    out.depthSource = out.depth.length ? "ESPN" : "";
    if (!out.depth.length) {
      const alt = await altDepth(path, out.abbr).catch(() => null);
      if (alt && alt.length) { out.depth = alt; out.depthSource = path.includes("nfl") ? "Sleeper" : "MLB"; }
    }
    // Still none: for football, show who played QB in the last game (from that game's box score).
    out.lastQB = null;
    const last = out.games.filter(g => g.state === "post").pop();
    if (!out.depth.length && path.includes("nfl") && last) {
      const box = await opt(get(`${BASE}${path}/summary?event=${last.id}`));
      const mine = (((box || {}).boxscore || {}).players || []).find(x => x.team && x.team.id == id);
      const pass = ((mine || {}).statistics || []).find(x => x.name === "passing");
      if (pass && pass.athletes && pass.athletes.length) {
        const lab = pass.labels || [], v = (a, k) => a.stats[lab.indexOf(k)] || "";
        out.lastQB = { opp: last.opp, home: last.home, players: pass.athletes.map(a => ({ name: a.athlete.displayName, line: `${v(a, "C/ATT")}, ${v(a, "YDS")} yds` })) };
      }
    }
    out.news = ((news && news.articles) || []).map(a => ({ title: a.headline, url: ((a.links || {}).web || {}).href || "", at: a.published ? new Date(a.published) : null }));
    return out;
  }

  return { LEAGUES, TEAMS, games, sorted, isFollowed, summary, standings, team };
})();
