"use strict";
// Holidays for any year, worked out on the phone (a port of the frame's Holidays.kt and Countdowns.kt).
// Jewish, Muslim and Lunar New Year dates come from the browser's own calendars (Intl).

const Holidays = (() => {
  const KINDS = { FEDERAL: "Federal", STATE: "Massachusetts", CHRISTIAN: "Christian", JEWISH: "Jewish", MUSLIM: "Muslim", CULTURAL: "Cultural", FUN: "Fun" };
  const ORDER = Object.keys(KINDS);
  const cache = {};
  const D = (y, m, d) => new Date(y, m - 1, d);
  const add = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
  const key = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  /** n-th weekday (0 = Sunday) of a month. */
  const nth = (y, m, n, dow) => { const f = D(y, m, 1); return D(y, m, 1 + ((dow - f.getDay() + 7) % 7) + (n - 1) * 7); };
  const last = (y, m, dow) => { const l = D(y, m + 1, 0); return add(l, -((l.getDay() - dow + 7) % 7)); };

  function easter(y) {
    const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4;
    const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
    const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
    return D(y, Math.floor((h + l - 7 * m + 114) / 31), (h + l - 7 * m + 114) % 31 + 1);
  }
  function orthodoxEaster(y) {
    const a = y % 4, b = y % 7, c = y % 19, d = (19 * c + 15) % 30, e = (2 * a + 4 * b - d + 34) % 7;
    return add(D(y, Math.floor((d + e + 114) / 31), (d + e + 114) % 31 + 1), 13);
  }

  /** Every day of year y written in the Hebrew, Islamic (Umm al-Qura) and Chinese calendars. */
  function otherCalendars(y) {
    const fmt = cal => { try { return new Intl.DateTimeFormat("en-u-ca-" + cal, { timeZone: "UTC", year: "numeric", month: cal === "hebrew" ? "long" : "numeric", day: "numeric" }); } catch (e) { return null; } };
    const fh = fmt("hebrew"), fi = fmt("islamic-umalqura"), fc = fmt("chinese");
    const out = [];
    for (let d = D(y, 1, 1); d.getFullYear() === y; d = add(d, 1)) {
      const u = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), 12));
      const parts = f => { if (!f) return null; const o = {}; for (const p of f.formatToParts(u)) o[p.type] = p.value; return o; };
      out.push({ date: d, h: parts(fh), i: parts(fi), c: parts(fc) });
    }
    return out;
  }

  const FUN = [["1-4","National Spaghetti Day 🍝"],["1-19","National Popcorn Day 🍿"],["1-21","National Hugging Day 🤗"],["1-23","National Pie Day 🥧"],["1-25","Opposite Day 🙃"],["1-29","National Puzzle Day 🧩"],
    ["2-9","National Pizza Day 🍕"],["2-11","National Inventors' Day 💡"],["2-20","Love Your Pet Day 🐶"],["2-22","National Margarita Day 🍹"],["2-27","National Polar Bear Day 🐻‍❄️"],
    ["3-2","Read Across America Day 📚"],["3-14","Pi Day 🥧"],["3-20","International Day of Happiness 😊"],["3-23","National Puppy Day 🐶"],["3-25","National Waffle Day 🧇"],
    ["4-7","National Beer Day 🍺"],["4-10","National Siblings Day 👫"],["4-12","National Grilled Cheese Day 🧀"],["4-26","National Pretzel Day 🥨"],
    ["5-4","Star Wars Day (May the 4th) 🌌"],["5-15","National Chocolate Chip Day 🍪"],["5-25","National Wine Day 🍷"],["5-28","National Hamburger Day 🍔"],
    ["6-4","National Cheese Day 🧀"],["6-8","National Best Friends Day 👯"],["6-21","National Selfie Day 🤳"],
    ["7-7","World Chocolate Day 🍫"],["7-17","World Emoji Day 😀"],["7-29","National Chicken Wing Day 🍗"],["7-30","International Day of Friendship 🤝"],
    ["8-8","International Cat Day 🐱"],["8-9","National Book Lovers Day 📖"],["8-13","International Left-Handers Day ✍️"],["8-26","National Dog Day 🐕"],
    ["9-12","National Video Games Day 🎮"],["9-13","National Peanut Day 🥜"],["9-18","National Cheeseburger Day 🍔"],["9-19","Talk Like a Pirate Day 🏴‍☠️"],["9-29","National Coffee Day ☕"],
    ["10-4","National Taco Day 🌮"],["10-16","World Food Day 🍽️"],["10-17","National Pasta Day 🍝"],["10-28","National Chocolate Day 🍫"],["10-29","National Cat Day 🐈"],
    ["11-3","National Sandwich Day 🥪"],["11-6","National Nachos Day 🧀"],["11-13","World Kindness Day 💛"],["11-26","National Cake Day 🎂"],
    ["12-4","National Cookie Day 🍪"],["12-13","National Cocoa Day ☕"],["12-18","National Bake Cookies Day 🍪"],["12-21","Winter solstice (shortest day) ❄️"],["12-27","National Fruitcake Day 🍰"]];

  // Published Lunar New Year dates (the browser's Chinese calendar can be a day off, as with Feb 6, 2027).
  const LNY = { 2025: "01-29", 2026: "02-17", 2027: "02-06", 2028: "01-26", 2029: "02-13", 2030: "02-03", 2031: "01-23", 2032: "02-11",
    2033: "01-31", 2034: "02-19", 2035: "02-08", 2036: "01-28", 2037: "02-15", 2038: "02-04", 2039: "01-24", 2040: "02-12" };

  const KWANZAA = ["Umoja (Unity)", "Kujichagulia (Self-Determination)", "Ujima (Collective Work and Responsibility)",
    "Ujamaa (Cooperative Economics)", "Nia (Purpose)", "Kuumba (Creativity)", "Imani (Faith)"];

  function compute(y) {
    const out = [];
    const put = (date, name, kind, emoji, note = "") => { if (date && date.getFullYear() === y) out.push({ date, name, kind, emoji, note }); };
    const F = "FEDERAL", S = "STATE", C = "CHRISTIAN", J = "JEWISH", M = "MUSLIM", CU = "CULTURAL", FN = "FUN";
    const MON = 1, THU = 4, FRI = 5, SUN = 0;
    put(D(y, 1, 1), "New Year's Day", F, "🎉");
    put(nth(y, 1, 3, MON), "Martin Luther King Jr. Day", F, "✊");
    put(nth(y, 2, 3, MON), "Presidents' Day", F, "🇺🇸");
    put(last(y, 5, MON), "Memorial Day", F, "🇺🇸");
    put(D(y, 6, 19), "Juneteenth", F, "✊🏿");
    put(D(y, 7, 4), "Independence Day", F, "🎆");
    put(nth(y, 9, 1, MON), "Labor Day", F, "🛠️");
    put(nth(y, 10, 2, MON), "Columbus Day / Indigenous Peoples' Day", F, "🧭");
    put(D(y, 11, 11), "Veterans Day", F, "🎖️");
    put(nth(y, 11, 4, THU), "Thanksgiving", F, "🦃");
    put(D(y, 12, 25), "Christmas Day", F, "🎄");
    if (y % 2 === 0) put(add(nth(y, 11, 1, MON), 1), "Election Day", F, "🗳️");

    put(nth(y, 4, 3, MON), "Patriots' Day", S, "🏃");
    put(D(y, 3, 17), "Evacuation Day (Suffolk County)", S, "⚓");
    put(D(y, 6, 17), "Bunker Hill Day (Suffolk County)", S, "🏰");

    const e = easter(y);
    put(D(y, 1, 6), "Epiphany", C, "⭐");
    put(add(e, -46), "Ash Wednesday", C, "✝️");
    put(add(e, -7), "Palm Sunday", C, "🌿");
    put(add(e, -3), "Maundy Thursday", C, "🍞");
    put(add(e, -2), "Good Friday", C, "✝️");
    put(e, "Easter Sunday", C, "🐣");
    put(orthodoxEaster(y), "Orthodox Easter", C, "☦️");
    put(add(e, 39), "Ascension Day", C, "☁️");
    put(add(e, 49), "Pentecost", C, "🕊️");
    put(D(y, 11, 1), "All Saints' Day", C, "🕯️");
    const xmas = D(y, 12, 25), prevSun = add(xmas, -(xmas.getDay() === 0 ? 7 : xmas.getDay()));
    put(add(prevSun, -21), "First Sunday of Advent", C, "🕯️");
    put(D(y, 12, 24), "Christmas Eve", C, "🌟");

    const days = otherCalendars(y);
    const sundown = "Begins at sundown the evening before", approx = "Approximate; may shift a day with the moon sighting";
    for (const { date, h, i, c } of days) {
      if (h) {
        const m = h.month, d = +h.day;
        if (m === "Tishri" && d === 1) { put(date, "Rosh Hashanah", J, "🍎", sundown); put(add(date, 1), "Rosh Hashanah (day 2)", J, "🍎"); }
        if (m === "Tishri" && d === 10) put(date, "Yom Kippur", J, "✡️", sundown);
        if (m === "Tishri" && d === 15) put(date, "Sukkot begins", J, "🌿", sundown);
        if (m === "Tishri" && d === 22) put(date, "Shemini Atzeret", J, "✡️", sundown);
        if (m === "Tishri" && d === 23) put(date, "Simchat Torah", J, "📜", sundown);
        if (m === "Kislev" && d === 25) { put(date, "Hanukkah begins", J, "🕎", "First candle the evening before"); for (let k = 1; k <= 7; k++) put(add(date, k), `Hanukkah (day ${k + 1})`, J, "🕎"); }
        if (m === "Shevat" && d === 15) put(date, "Tu BiShvat", J, "🌳", sundown);
        if ((m === "Adar" || m === "Adar II") && d === 14) put(date, "Purim", J, "🎭", sundown);
        if (m === "Nisan" && d === 15) { put(date, "Passover begins", J, "🍷", sundown); put(add(date, 7), "Passover ends", J, "🍷"); }
        if (m === "Nisan" && d === 27) put(date, "Yom HaShoah", J, "🕯️", sundown);
        if (m === "Sivan" && d === 6) put(date, "Shavuot", J, "📜", sundown);
        if (m === "Av" && d === 9) put(date, "Tisha B'Av", J, "✡️", sundown);
      }
      if (i) {
        const m = +i.month, d = +i.day;
        if (m === 9 && d === 1) put(date, "Ramadan begins", M, "🌙", approx);
        if (m === 10 && d === 1) put(date, "Eid al-Fitr", M, "🌙", approx);
        if (m === 12 && d === 10) put(date, "Eid al-Adha", M, "🐑", approx);
        if (m === 1 && d === 1) put(date, "Islamic New Year", M, "🌙", approx);
        if (m === 3 && d === 12) put(date, "Mawlid (Prophet's Birthday)", M, "🌙", approx);
      }
      if (!LNY[y] && c && c.month === "1" && +c.day === 1) put(date, "Lunar New Year", CU, "🧧");
    }

    if (LNY[y]) put(D(y, +LNY[y].slice(0, 2), +LNY[y].slice(3)), "Lunar New Year", CU, "🧧");
    put(D(y, 2, 2), "Groundhog Day", CU, "🦫");
    put(D(y, 2, 14), "Valentine's Day", CU, "❤️");
    put(add(e, -47), "Mardi Gras", CU, "🎭");
    put(D(y, 3, 17), "St. Patrick's Day", CU, "☘️");
    put(D(y, 4, 1), "April Fools' Day", CU, "🤡");
    put(D(y, 4, 22), "Earth Day", CU, "🌎");
    put(last(y, 4, FRI), "Arbor Day", CU, "🌳");
    put(D(y, 5, 5), "Cinco de Mayo", CU, "🇲🇽");
    put(nth(y, 5, 2, SUN), "Mother's Day", CU, "💐");
    put(D(y, 6, 14), "Flag Day", CU, "🇺🇸");
    put(nth(y, 6, 3, SUN), "Father's Day", CU, "👔");
    put(add(nth(y, 9, 1, MON), 6), "Grandparents Day", CU, "👵");
    put(D(y, 9, 11), "Patriot Day", CU, "🇺🇸");
    put(D(y, 10, 31), "Halloween", CU, "🎃");
    put(D(y, 12, 7), "Pearl Harbor Remembrance Day", CU, "⚓");
    // Kwanzaa: Dec 26 - Jan 1, one principle (Nguzo Saba) a day. Jan 1 is day 7 of the previous year's Kwanzaa.
    KWANZAA.forEach((pr, i) => put(i < 6 ? D(y, 12, 26 + i) : D(y, 1, 1), "Kwanzaa: " + pr, CU, "🕯️", `Day ${i + 1} of 7` + (i === 5 ? " · Karamu feast" : "")));
    put(D(y, 12, 31), "New Year's Eve", CU, "🥂");
    put(nth(y, 3, 2, SUN), "Daylight saving time begins", CU, "⏰", "Clocks spring forward 1 hour");
    put(nth(y, 11, 1, SUN), "Daylight saving time ends", CU, "⏰", "Clocks fall back 1 hour");
    put(add(nth(y, 11, 4, THU), 1), "Black Friday", CU, "🛍️");

    for (const [md, label] of FUN) {
      const [m, d] = md.split("-").map(Number), sp = label.lastIndexOf(" ");
      put(D(y, m, d), label.slice(0, sp), FN, label.slice(sp + 1));
    }
    put(nth(y, 6, 1, FRI), "National Donut Day", FN, "🍩");
    put(nth(y, 7, 3, SUN), "National Ice Cream Day", FN, "🍦");
    put(nth(y, 12, 3, FRI), "National Ugly Sweater Day", FN, "🧶");
    put(add(e, -47), "Pancake Day (Shrove Tuesday)", FN, "🥞");
    return out;
  }

  const forYear = y => cache[y] || (cache[y] = compute(y));
  /** Holidays from one date to another (both included), by date then kind. */
  function between(from, to) {
    const out = [];
    for (let y = from.getFullYear(); y <= to.getFullYear(); y++) out.push(...forYear(y));
    const a = +new Date(from.getFullYear(), from.getMonth(), from.getDate()), b = +new Date(to.getFullYear(), to.getMonth(), to.getDate());
    return out.filter(h => +h.date >= a && +h.date <= b).sort((p, q) => p.date - q.date || ORDER.indexOf(p.kind) - ORDER.indexOf(q.kind));
  }

  // Countdowns.kt: the big holidays that get a countdown, by their short name.
  const BIG = { "Christmas Day": "Christmas", "New Year's Day": "New Year's", "Thanksgiving": "Thanksgiving", "Halloween": "Halloween",
    "Easter Sunday": "Easter", "Independence Day": "the 4th of July", "Valentine's Day": "Valentine's Day", "Mother's Day": "Mother's Day",
    "Father's Day": "Father's Day", "Hanukkah begins": "Hanukkah", "Memorial Day": "Memorial Day", "Labor Day": "Labor Day" };
  const daysTo = (d, today = new Date()) => Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - new Date(today.getFullYear(), today.getMonth(), today.getDate())) / 864e5);
  function countdownText(c, today) {
    const n = daysTo(c.date, today);
    return n === 0 ? `${c.title.charAt(0).toUpperCase() + c.title.slice(1)} is today!` : n === 1 ? `1 day to ${c.title}` : `${n} days to ${c.title}`;
  }
  /** Big holidays in the next 60 days, nearest first (the frame's holiday countdowns). */
  function countdowns(today = new Date(), max = 4) {
    const seen = new Set();
    return between(today, add(today, 120)).filter(h => BIG[h.name] && !seen.has(h.name) && seen.add(h.name))
      .map(h => ({ title: BIG[h.name], date: h.date, emoji: h.emoji })).filter(c => daysTo(c.date, today) <= 60).slice(0, max);
  }
  return { KINDS, ORDER, between, forYear, countdowns, countdownText, daysTo, easter, key };
})();
if (typeof module !== "undefined") module.exports = Holidays;
