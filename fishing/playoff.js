"use strict";
// NFL playoff picture for one team: where it stands in its conference, what it needs, and what this
// week's games do to it. Seeds come from ESPN's standings (which already apply the real tiebreakers).
// The what-ifs re-rank by winning percentage and fall back to ESPN's current order for ties,
// so they're a good guide but not exact. Seven teams per conference make it: four division
// winners (seeds 1-4) and three wild cards (5-7).

const Playoff = (() => {
  const SEASON = 17;
  const get = async url => { const r = await fetch(url); if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); };

  async function load() {
    const [st, sb] = await Promise.all([get("https://site.api.espn.com/apis/v2/sports/football/nfl/standings?level=3"),
      get("https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard")]);
    const teams = {};
    for (const conf of st.children || []) for (const div of conf.children || []) for (const e of (div.standings || {}).entries || []) {
      const s = {}; for (const x of e.stats || []) s[x.name] = x;
      const n = k => +((s[k] || {}).value || 0);
      teams[e.team.id] = { id: e.team.id, abbr: e.team.abbreviation, name: e.team.name || e.team.displayName, conf: conf.abbreviation, div: div.name,
        w: n("wins"), l: n("losses"), t: n("ties"), seed: n("playoffSeed") || 99, clinch: (s.clincher || {}).displayValue || "",
        clinchText: (s.clincher || {}).description || "" };
    }
    const games = (sb.events || []).map(ev => {
      const c = (ev.competitions || [])[0] || {}, cs = c.competitors || [], st2 = ((c.status || {}).type) || {};
      const side = x => ({ id: (x.team || {}).id, score: +(x.score || 0), winner: x.winner });
      const away = side(cs.find(x => x.homeAway === "away") || cs[0] || {}), home = side(cs.find(x => x.homeAway === "home") || cs[1] || {});
      return { id: ev.id, state: st2.state || "pre", detail: st2.shortDetail || "", startMs: Date.parse(ev.date), away, home };
    });
    return { teams, games, week: (sb.week || {}).number || "" };
  }

  const pct = t => { const g = t.w + t.l + t.t; return g ? (t.w + t.t / 2) / g : 0; };
  /** Seeds for one conference after applying results ({gameId: winnerId}): [{...team, newSeed}] best first. */
  function seed(all, conf, results, games) {
    const ts = Object.values(all).filter(t => t.conf === conf).map(t => ({ ...t }));
    const by = Object.fromEntries(ts.map(t => [t.id, t]));
    for (const g of games) {
      const win = results[g.id]; if (!win) continue;
      const lose = win === g.home.id ? g.away.id : g.home.id;
      if (by[win]) by[win].w++; if (by[lose]) by[lose].l++;
    }
    const cmp = (a, b) => pct(b) - pct(a) || a.seed - b.seed;
    const divs = {}; for (const t of ts) (divs[t.div] = divs[t.div] || []).push(t);
    const winners = Object.values(divs).map(d => d.sort(cmp)[0]).sort(cmp);
    const rest = ts.filter(t => !winners.includes(t)).sort(cmp);
    return [...winners, ...rest].map((t, i) => ({ ...t, newSeed: i + 1 }));
  }
  const gamesBack = (a, b) => ((a.w - b.w) + (b.l - a.l)) / 2; // how far b is behind a

  /** Everything the team page shows. */
  function picture(data, id) {
    const { teams, games } = data, me = teams[id]; if (!me) return null;
    const conf = Object.values(teams).filter(t => t.conf === me.conf).sort((a, b) => a.seed - b.seed);
    const left = t => Math.max(0, SEASON - t.w - t.l - t.t);
    // This week's games in the conference race that aren't counted in the standings yet (not final).
    const open = games.filter(g => g.state !== "post");
    const asNow = {}; for (const g of open) if (g.state === "in" && g.home.score !== g.away.score) asNow[g.id] = g.home.score > g.away.score ? g.home.id : g.away.id;
    const mine = open.find(g => g.home.id == id || g.away.id == id);
    const done = games.find(g => g.state === "post" && (g.home.id == id || g.away.id == id));
    const seedOf = res => seed(teams, me.conf, res, open).find(t => t.id == id);
    const out = { me, conf, left: left(me), mine, done, week: data.week };
    // Where they are
    const divLead = conf.filter(t => t.div === me.div).sort((a, b) => pct(b) - pct(a) || a.seed - b.seed)[0];
    out.divLeader = divLead; out.divBack = divLead.id === me.id ? 0 : gamesBack(divLead, me);
    const seventh = conf.find(t => t.seed === 7), eighth = conf.find(t => t.seed === 8);
    // What they need (rough magic numbers: any mix of their wins and the other team's losses; ties count as losing the tiebreaker)
    if (me.clinch === "e") out.need = { kind: "out" };
    else if (["x", "y", "z", "*"].includes(me.clinch)) out.need = { kind: "in" };
    else if (me.seed <= 7) {
      const chasers = conf.filter(t => t.seed > 7 && t.clinch !== "e");
      const worst = chasers.map(c => ({ c, m: SEASON + 1 - me.w - c.l })).sort((a, b) => b.m - a.m)[0];
      out.need = { kind: "holding", magic: worst ? worst.m : 0, vs: worst ? worst.c : null, ahead: eighth ? gamesBack(me, eighth) : 0, eighth };
    } else {
      out.need = { kind: "chasing", seventh, back: seventh ? gamesBack(seventh, me) : 0, elim: seventh ? SEASON + 1 - seventh.w - me.l : 0, maxWins: me.w + left(me) };
    }
    if (me.clinch !== "e" && me.seed !== 1) {
      const top = conf[0]; out.topBack = gamesBack(top, me); out.top = top;
    }
    // This week
    if (mine && me.clinch !== "e") {
      const opp = mine.home.id == id ? mine.away.id : mine.home.id;
      const other = { ...asNow }; delete other[mine.id];
      out.ifWin = seedOf({ ...other, [mine.id]: id }).newSeed;
      out.ifLose = seedOf({ ...other, [mine.id]: opp }).newSeed;
      out.opp = teams[opp];
    }
    // Other games this week that move their seed: try both results, the rest as they stand now.
    const base = { ...asNow };
    if (mine) delete base[mine.id];
    const score = res => { const s = seed(teams, me.conf, res, open), t = s.find(x => x.id == id), line = s.find(x => x.newSeed === (t.newSeed <= 7 ? 8 : 7));
      return -t.newSeed * 100 + (line ? (t.newSeed <= 7 ? gamesBack(t, line) : -gamesBack(line, t)) : 0); };
    out.root = [];
    if (me.clinch !== "e") for (const g of open) {
      if (g === mine) continue;
      const a = teams[g.away.id], h = teams[g.home.id]; if (!a || !h) continue;
      if (a.conf !== me.conf && h.conf !== me.conf) continue;
      const sa = score({ ...base, [g.id]: a.id }), sh = score({ ...base, [g.id]: h.id });
      if (sa === sh) continue;
      const pick = sa > sh ? a : h, against = pick === a ? h : a;
      const seedChange = seedOf({ ...base, [g.id]: pick.id }).newSeed !== seedOf({ ...base, [g.id]: against.id }).newSeed;
      out.root.push({ g, pick, against, big: seedChange });
    }
    out.root.sort((x, y) => (y.big - x.big) || (x.g.startMs - y.g.startMs));
    return out;
  }

  return { load, picture, gamesBack };
})();
