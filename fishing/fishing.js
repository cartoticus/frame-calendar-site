// Fishing logic, ported line for line from the frame app (Astro.kt, Fishing.kt, RiverStats.kt)
// so the phone and the frame give the same answers.
"use strict";

const Astro = (() => {
  const PI = Math.PI, RAD = PI / 180, J1970 = 2440588, J2000 = 2451545, E = RAD * 23.4397;
  const toDays = ms => ms / 86400000 - 0.5 + J1970 - J2000;
  const ra = (l, b) => Math.atan2(Math.sin(l) * Math.cos(E) - Math.tan(b) * Math.sin(E), Math.cos(l));
  const dec = (l, b) => Math.asin(Math.sin(b) * Math.cos(E) + Math.cos(b) * Math.sin(E) * Math.sin(l));
  const altitude = (h, phi, d) => Math.asin(Math.sin(phi) * Math.sin(d) + Math.cos(phi) * Math.cos(d) * Math.cos(h));
  const sidereal = (d, lw) => RAD * (280.16 + 360.9856235 * d) - lw;

  function sun(d) {
    const m = RAD * (357.5291 + 0.98560028 * d);
    const c = RAD * (1.9148 * Math.sin(m) + 0.02 * Math.sin(2 * m) + 0.0003 * Math.sin(3 * m));
    const l = m + c + RAD * 102.9372 + PI;
    return { ra: ra(l, 0), dec: dec(l, 0) };
  }
  function moon(d) {
    const l0 = RAD * (218.316 + 13.176396 * d), m = RAD * (134.963 + 13.064993 * d), f = RAD * (93.272 + 13.229350 * d);
    const l = l0 + RAD * 6.289 * Math.sin(m), b = RAD * 5.128 * Math.sin(f);
    return { ra: ra(l, b), dec: dec(l, b), dist: 385001 - 20905 * Math.cos(m) };
  }
  function position(ms, lat, lon, isMoon) {
    const d = toDays(ms);
    const c = isMoon ? moon(d) : sun(d);
    let h = sidereal(d, RAD * -lon) - c.ra;
    h = ((h + PI) % (2 * PI) + 2 * PI) % (2 * PI) - PI;
    return [altitude(h, RAD * lat, c.dec) / RAD, h];
  }
  /** [phase 0..1 (0 new, .5 full), lit fraction 0..1] */
  function moonPhase(ms) {
    const d = toDays(ms), s = sun(d), m = moon(d), sdist = 149598000;
    const phi = Math.acos(Math.sin(s.dec) * Math.sin(m.dec) + Math.cos(s.dec) * Math.cos(m.dec) * Math.cos(s.ra - m.ra));
    const inc = Math.atan2(sdist * Math.sin(phi), m.dist - sdist * Math.cos(phi));
    const angle = Math.atan2(Math.cos(s.dec) * Math.sin(s.ra - m.ra),
      Math.sin(s.dec) * Math.cos(m.dec) - Math.cos(s.dec) * Math.sin(m.dec) * Math.cos(s.ra - m.ra));
    return [0.5 + 0.5 * inc * (angle < 0 ? -1 : 1) / PI, (1 + Math.cos(inc)) / 2];
  }
  function phaseName(p) {
    if (p < 0.03 || p > 0.97) return ["🌑", "New moon"];
    if (p < 0.22) return ["🌒", "Waxing crescent"];
    if (p < 0.28) return ["🌓", "First quarter"];
    if (p < 0.47) return ["🌔", "Waxing gibbous"];
    if (p < 0.53) return ["🌕", "Full moon"];
    if (p < 0.72) return ["🌖", "Waning gibbous"];
    if (p < 0.78) return ["🌗", "Last quarter"];
    return ["🌘", "Waning crescent"];
  }
  /** Rise, set, transit and underfoot of sun or moon on the local day starting at `day` (a Date at local midnight). */
  function events(day, lat, lon, isMoon) {
    const start = day.getTime(), step = 5 * 60000, h0 = isMoon ? 0.133 : -0.833;
    let rise = null, set = null, transit = null, under = null;
    let [prevAlt, prevH] = position(start, lat, lon, isMoon);
    for (let t = start + step; t <= start + 86400000; t += step) {
      const [alt, h] = position(t, lat, lon, isMoon);
      const interp = (a, b, target) => t - step + Math.trunc((target - a) / (b - a) * step);
      if (prevAlt < h0 && alt >= h0 && rise == null) rise = interp(prevAlt, alt, h0);
      if (prevAlt >= h0 && alt < h0 && set == null) set = interp(prevAlt, alt, h0);
      if (prevH < 0 && h >= 0 && Math.abs(h - prevH) < 1 && transit == null) transit = interp(prevH, h, 0);
      if (prevH > 2 && h < -2 && under == null) under = t - step / 2;
      prevAlt = alt; prevH = h;
    }
    const D = ms => ms == null ? null : new Date(ms);
    return { rise: D(rise), set: D(set), transit: D(transit), underfoot: D(under) };
  }
  return { moonPhase, phaseName, events };
})();

const MIN = 60000, HOUR = 3600000;
const midnight = d => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const sameDay = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

/** Hourly series from an Open-Meteo answer: [[Date, value], ...]. Times are local wall-clock strings. */
function hourly(w, key) {
  const h = w && w.hourly; if (!h || !h.time || !h[key]) return [];
  const out = [];
  h.time.forEach((t, i) => { if (h[key][i] != null) out.push([new Date(t), h[key][i]]); });
  return out;
}

const Fishing = {
  trendWord(change) {
    if (change <= -3) return "falling fast";
    if (change <= -1) return "falling";
    if (change >= 3) return "rising fast";
    if (change >= 1) return "rising";
    return "steady";
  },
  pressureZone(inHg) {
    if (inHg < 29.60) return "Low";
    if (inHg < 29.80) return "Low-normal";
    if (inHg <= 30.20) return "Normal";
    if (inHg <= 30.50) return "High-normal";
    return "High";
  },
  pressureVerdict(inHg, change) {
    const trend = this.trendWord(change), zone = this.pressureZone(inHg);
    if (trend === "rising fast") return ["Poor", "Sharp rise after a front: fish tend to go deep and stop feeding"];
    if (zone === "High") return ["Poor", "High pressure, clear skies: fish slow and deep"];
    if (trend === "falling fast") return ["Best", "Falling fast ahead of a front: often a feeding burst"];
    if (trend === "falling" && zone !== "Low") return ["Best", "Slowly falling: fish usually feed actively"];
    if (zone === "Normal" && trend === "steady") return ["Good", "Normal and steady: good, normal fishing"];
    if (zone === "Low") return ["Fair", "Low pressure (stormy): fish can be sluggish"];
    if (trend === "rising") return ["Fair", "Rising slowly: fishing slows down"];
    return ["Fair", "Fair pressure for fishing"];
  },
  /** hPa change: today = last 6 hours up to now; other days = 6 AM to 8 PM. Negative = falling. */
  pressureChange(w, date) {
    const p = hourly(w, "pressure_msl");
    const now = new Date();
    if (sameDay(date, now)) {
      const lastIdx = lim => { for (let k = p.length - 1; k >= 0; k--) if (p[k][0] <= lim) return k; return -1; };
      const i = lastIdx(now), j = lastIdx(new Date(now.getTime() - 6 * HOUR));
      return (i < 0 || j < 0 || i === j) ? null : p[i][1] - p[j][1];
    }
    const d = p.filter(([t]) => sameDay(t, date) && t.getHours() >= 6 && t.getHours() <= 20);
    return d.length < 6 ? null : d[d.length - 1][1] - d[0][1];
  },
  maxWind(w, date) {
    const v = hourly(w, "wind_speed_10m").filter(([t]) => sameDay(t, date)).map(x => x[1]);
    return v.length ? Math.round(Math.max(...v)) : null;
  },
  conditionsNow(w) {
    try {
      const now = new Date();
      const p = hourly(w, "pressure_msl");
      let i = -1; for (let k = p.length - 1; k >= 0; k--) if (p[k][0] <= now) { i = k; break; }
      i = Math.max(i, 0);
      const at = key => { const s = hourly(w, key).filter(([t]) => t <= now); return s.length ? s[s.length - 1][1] : 0; };
      return { pressureHpa: p[i][1], trend: this.pressureChange(w, now) ?? 0, windMph: Math.round(at("wind_speed_10m")),
        airF: Math.round(at("temperature_2m")), cloud: Math.round(at("cloud_cover")) };
    } catch (e) { return null; }
  },
  /** What the last 6 hours of pressure change does to fishing: [word, effect], effect "good", "neutral", "slow" or "poor". */
  trendEffect(change) {
    const w = this.trendWord(change);
    return [w, { "falling fast": "good", "falling": "good", "steady": "neutral", "rising": "slow", "rising fast": "poor" }[w]];
  },
  /**
   * Is now a good time to fish? Starts from the day's rating (1 to 4 fish) and adjusts for this moment:
   * +1 inside a major period, +0.5 inside a minor one, +0.5 within an hour of sunrise or sunset,
   * -1 when it's dark (more than an hour after sunset or before sunrise), +1 when the pressure verdict is Best,
   * -1 when it's Poor, -1 for wind of 20 mph or more, -1 when the river is much above normal (high, muddy water),
   * -0.5 when it is much below normal (low, clear water). 4 or more = Good, 2.5 or more = Fair, below = Poor.
   * c = conditionsNow (or null), river = River.classify text for the picked gauge (or null).
   */
  nowVerdict(day, c, river, now = new Date()) {
    let score = day.rating;
    const plus = [], minus = [];
    const p = day.periods.find(x => now >= x.start && now < x.end);
    if (p && p.major) { score += 1; plus.push("Inside a major feeding period"); }
    else if (p) { score += 0.5; plus.push("Inside a minor feeding period"); }
    const near = [day.sunrise, day.sunset].filter(Boolean).some(t => Math.abs(now - t) <= HOUR);
    const dark = day.sunrise && day.sunset && (now < +day.sunrise - HOUR || now > +day.sunset + HOUR);
    if (near) { score += 0.5; plus.push("Close to sunrise or sunset"); }
    if (dark) { score -= 1; minus.push("It's dark"); }
    if (c) {
      const inHg = c.pressureHpa * 0.02953, [verdict, why] = this.pressureVerdict(inHg, c.trend);
      if (verdict === "Best") { score += 1; plus.push(why); }
      if (verdict === "Poor") { score -= 1; minus.push(why); }
      if (c.windMph >= 20) { score -= 1; minus.push(`Windy (${c.windMph} mph)`); }
    }
    if (river === "Much above normal") { score -= 1; minus.push("River much above normal: high, muddy water (try lakes or slack water)"); }
    if (river === "Much below normal") { score -= 0.5; minus.push("River much below normal: low, clear water makes fish spooky"); }
    const word = score >= 4 ? "Good" : score >= 2.5 ? "Fair" : "Poor";
    return { word, score, plus, minus, dark };
  },
  /** Rating 1..4 with reasons, moon, sun and solunar periods for a local date. */
  day(date, place, weather) {
    date = midnight(date);
    const sun = Astro.events(date, place.lat, place.lon, false);
    const moon = Astro.events(date, place.lat, place.lon, true);
    const noon = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12).getTime();
    const [phase, lit] = Astro.moonPhase(noon);
    const [emoji, name] = Astro.phaseName(phase);

    const periods = [];
    for (const t of [moon.transit, moon.underfoot]) if (t) periods.push({ start: new Date(+t - 60 * MIN), end: new Date(+t + 60 * MIN), major: true });
    for (const t of [moon.rise, moon.set]) if (t) periods.push({ start: new Date(+t - 30 * MIN), end: new Date(+t + 30 * MIN), major: false });
    periods.sort((a, b) => a.start - b.start);

    let score = 0;
    const reasons = [];
    const fromNewOrFull = Math.min(phase, 1 - phase, Math.abs(phase - 0.5)) * 29.53;
    if (fromNewOrFull <= 1.5) { score += 2; reasons.push(`Near ${Math.abs(phase - 0.5) < 0.25 ? "full" : "new"} moon (strong feeding)`); }
    else if (fromNewOrFull <= 3.5) { score += 1; reasons.push("Within a few days of a new or full moon"); }
    const dawnDusk = [sun.rise, sun.set].filter(Boolean);
    if (periods.some(p => p.major && dawnDusk.some(t => +t >= +p.start - 60 * MIN && +t <= +p.end + 60 * MIN))) {
      score += 1; reasons.push("A major period lines up with sunrise or sunset");
    }
    let change = null, wind = null;
    if (weather) {
      change = this.pressureChange(weather, date);
      if (change != null) {
        const word = this.trendWord(change);
        score += (word === "falling fast" || word === "falling") ? 1 : word === "rising fast" ? -1 : 0;
        reasons.push("Pressure " + word);
      }
      wind = this.maxWind(weather, date);
      if (wind != null && wind >= 20) { score -= 1; reasons.push(`Windy (gusts to ${wind} mph)`); }
    }
    return { date, rating: Math.min(4, Math.max(1, 1 + score)), reasons, moonEmoji: emoji, moonName: name, phase,
      daysFromNewOrFull: fromNewOrFull, illumination: Math.round(lit * 100), sunrise: sun.rise, sunset: sun.set,
      moonrise: moon.rise, moonset: moon.set, periods, pressureChange: change, maxWind: wind };
  },
};

// ---- USGS river history (same rules as RiverStats.kt) ----
const River = {
  classify(v, n) {
    if (v < n.p10) return "Much below normal";
    if (v < n.p25) return "Below normal";
    if (v <= n.p75) return "Normal";
    if (v <= n.p90) return "Above normal";
    return "Much above normal";
  },
  /** USGS daily statistics (rdb) -> {type:"stat", days:{"12-18":[p10,p25,p50,p75,p90]}, years} */
  parseStat(text) {
    const lines = text.split("\n").map(l => l.replace(/\r$/, "")).filter(l => l.trim() && !l.startsWith("#"));
    if (lines.length < 3) return null;
    const head = lines[0].split("\t"), col = n => head.indexOf(n);
    const iM = col("month_nu"), iD = col("day_nu");
    const cols = ["p10_va", "p25_va", "p50_va", "p75_va", "p90_va"].map(col);
    if (iM < 0 || cols.some(c => c < 0)) return null;
    const days = {}; let begin = Infinity, end = 0;
    for (const l of lines.slice(2)) {
      const c = l.split("\t");
      const vals = cols.map(i => { const x = parseFloat(c[i]); return isNaN(x) ? null : x; });
      if (vals.some(v => v == null)) continue;
      days[`${c[iM]}-${c[iD]}`] = vals;
      const b = parseInt(c[col("begin_yr")]), e = parseInt(c[col("end_yr")]);
      if (!isNaN(b)) begin = Math.min(begin, b);
      if (!isNaN(e)) end = Math.max(end, e);
    }
    if (!Object.keys(days).length) return null;
    return { type: "stat", days, years: end > 0 ? `${begin}–${end}` : "" };
  },
  /** USGS daily values JSON -> {type:"dv", values:[["2020-12-18",3.1],...]} */
  parseDv(j) {
    const series = j.value.timeSeries;
    if (!series.length) return null;
    const out = [];
    for (const v of series[0].values[0].value) {
      const x = parseFloat(v.value);
      if (!isNaN(x) && x > -999) out.push([v.dateTime.slice(0, 10), x]);
    }
    return out.length < 60 ? null : { type: "dv", values: out };
  },
  forDate(j, date) {
    if (!j) return null;
    if (j.type === "stat") {
      const a = j.days[`${date.getMonth() + 1}-${date.getDate()}`];
      return a ? { p10: a[0], p25: a[1], p50: a[2], p75: a[3], p90: a[4], years: j.years || "" } : null;
    }
    if (j.type === "dv") {
      const m = date.getMonth(), dom = date.getDate();
      const win = [];
      for (const [ds, x] of j.values) {
        const y = +ds.slice(0, 4), d = new Date(y, +ds.slice(5, 7) - 1, +ds.slice(8, 10));
        let same = new Date(y, m, dom);
        if (same.getMonth() !== m) same = new Date(y, m + 1, 0); // Feb 29 in a non-leap year -> Feb 28
        const diff = Math.abs(Math.round((d - same) / 86400000));
        if (diff <= 14 || diff >= 351) win.push(x);
      }
      if (win.length < 20) return null;
      win.sort((a, b) => a - b);
      const pct = p => win[Math.floor((win.length - 1) * p)];
      const years = j.values[0][0].slice(0, 4) + "–" + j.values[j.values.length - 1][0].slice(0, 4);
      return { p10: pct(0.1), p25: pct(0.25), p50: pct(0.5), p75: pct(0.75), p90: pct(0.9), years };
    }
    return null;
  },
  parseIv(j, order) {
    const bySite = new Map();
    for (const s of j.value.timeSeries) {
      const site = s.sourceInfo.siteCode[0].value;
      if (!bySite.has(site)) bySite.set(site, { site, name: "", flow: null, temp: null, height: null, at: "" });
      const acc = bySite.get(site);
      acc.name = s.sourceInfo.siteName || "";
      const code = s.variable.variableCode[0].value;
      const vals = s.values[0].value;
      if (!vals.length) continue;
      const last = vals[vals.length - 1];
      const v = parseFloat(last.value);
      if (isNaN(v) || v <= -999) continue;
      acc.at = last.dateTime;
      if (code === "00060") acc.flow = v; else if (code === "00010") acc.temp = v * 9 / 5 + 32; else if (code === "00065") acc.height = v;
    }
    const rank = s => { const i = order.indexOf(s); return i < 0 ? 99 : i; };
    return [...bySite.values()].sort((a, b) => rank(a.site) - rank(b.site));
  },
};

if (typeof module !== "undefined") module.exports = { Astro, Fishing, River };
