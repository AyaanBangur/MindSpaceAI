// MindSpace — the numbers behind the History page's charts.
//
// Pure functions: no page, no network. Input is the person's own mood
// check-ins ({ score 1-5, feelings, at: unix seconds }); everything is grouped
// by the person's local calendar days. It is tested under Node
// (server/tests/progress_check.js) because a chart that quietly shows the
// wrong average would be worse than no chart.
(function (root) {
  'use strict';
  const DAY = 86400000;
  // A change smaller than this is called "about the same": one rough day should
  // not read as a trend.
  const SAME_BAND = 0.3;
  // Fewer check-ins than this in a period and it is not compared.
  const MIN_FOR_COMPARE = 2;

  const startOfDay = (ms) => { const d = new Date(ms); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); };
  const daysBetween = (fromMs, toMs) => Math.round((startOfDay(toMs) - startOfDay(fromMs)) / DAY);
  const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;

  function compute(moods, nowMs) {
    const list = (moods || [])
      .filter((m) => m && Number.isFinite(m.score) && m.score >= 1 && m.score <= 5 && Number.isFinite(m.at))
      .map((m) => ({
        score: m.score,
        feelings: Array.isArray(m.feelings) ? m.feelings : [],
        ms: m.at * 1000,
        // days ago; a time slightly in the future (clock difference) counts as today
        ago: Math.max(0, daysBetween(m.at * 1000, nowMs)),
      }));

    const within = (from, to) => list.filter((m) => m.ago >= from && m.ago <= to);
    const avgOf = (arr) => (arr.length ? mean(arr.map((m) => m.score)) : null);

    // The last 30 days, oldest first, plus a 7-day rolling average for the trend line.
    const days = [];
    for (let i = 29; i >= 0; i--) {
      const here = within(i, i);
      const date = new Date(startOfDay(nowMs));
      date.setDate(date.getDate() - i);
      days.push({ ago: i, date, avg: avgOf(here), n: here.length, trend: avgOf(within(i, i + 6)) });
    }

    // Eight 7-day periods ending today, oldest first (the last one is "this week").
    const weeks = [];
    for (let w = 7; w >= 0; w--) {
      const here = within(w * 7, w * 7 + 6);
      weeks.push({ weeksAgo: w, avg: avgOf(here), n: here.length });
    }

    const last30 = within(0, 29);
    const recent = within(0, 13);   // the last two weeks
    const before = within(14, 27);  // the two weeks before that
    const recentAvg = avgOf(recent);
    const beforeAvg = avgOf(before);
    const canCompare = recent.length >= MIN_FOR_COMPARE && before.length >= MIN_FOR_COMPARE;
    const delta = canCompare ? recentAvg - beforeAvg : null;
    const direction = delta == null ? null : delta > SAME_BAND ? 'up' : delta < -SAME_BAND ? 'down' : 'same';

    const checkedDays = days.filter((d) => d.n > 0);
    const brightDays = checkedDays.filter((d) => d.avg >= 4).length;

    // Average by weekday (Monday first), over everything given.
    const wd = Array.from({ length: 7 }, () => ({ sum: 0, n: 0 }));
    list.forEach((m) => { const i = (new Date(m.ms).getDay() + 6) % 7; wd[i].sum += m.score; wd[i].n += 1; });
    const weekdays = wd.map((x) => ({ avg: x.n ? x.sum / x.n : null, n: x.n }));
    const weekdayEnough = list.length >= 6 && weekdays.filter((x) => x.n > 0).length >= 3;

    // The feelings picked most often in the last 30 days.
    const counts = {};
    last30.forEach((m) => m.feelings.forEach((f) => { counts[f] = (counts[f] || 0) + 1; }));
    const feelings = Object.keys(counts)
      .sort((a, b) => counts[b] - counts[a] || a.localeCompare(b))
      .slice(0, 6)
      .map((label) => ({ label, count: counts[label] }));

    return {
      total: list.length,
      hasData: list.length > 0,
      checkins30: last30.length,
      avg30: avgOf(last30),
      recentAvg, beforeAvg, delta, direction, canCompare,
      brightDays, daysTracked: checkedDays.length,
      days, weeks, weekdays, weekdayEnough, feelings,
    };
  }

  const api = { compute, SAME_BAND, MIN_FOR_COMPARE };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.MindspaceProgress = api;
})(typeof window !== 'undefined' ? window : globalThis);
