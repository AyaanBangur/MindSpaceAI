// Checks for assets/progress-calc.js (the numbers behind the History charts).
// Run by tests/test_progress.py under two time zones. Exit code 0 = all passed.
// The expected values below were worked out by hand from the dataset, not by
// running the code.
'use strict';
const path = require('path');
const { compute } = require(path.join(__dirname, '..', '..', 'assets', 'progress-calc.js'));

let passed = 0;
function check(name, actual, expected) {
  const same = JSON.stringify(actual) === JSON.stringify(expected);
  if (!same) {
    console.error(`FAIL ${name}\n  expected ${JSON.stringify(expected)}\n  actual   ${JSON.stringify(actual)}`);
    process.exitCode = 1;
  } else passed += 1;
}
const near = (name, actual, expected) => check(name, Math.abs(actual - expected) < 1e-9, true) || (Math.abs(actual - expected) >= 1e-9 && console.error(`  ${name}: got ${actual}, wanted ${expected}`));

const NOON = 12 * 3600e3;
// A check-in `ago` whole days before `now`, at noon UTC.
const day0 = (now) => Date.UTC(new Date(now).getUTCFullYear(), new Date(now).getUTCMonth(), new Date(now).getUTCDate());
const entry = (now, ago, score, feelings = []) => ({ score, feelings, at: (day0(now) + NOON - ago * 86400e3) / 1000 });

// ---------------------------------------------------------------- the main dataset (UTC only)
if (process.env.TZ === 'UTC') {
  const now = Date.UTC(2026, 11, 24, 12, 0, 0); // Thursday 24 Dec 2026, noon
  const moods = [
    entry(now, 0, 4, ['Calm']), entry(now, 0, 2, ['Stressed', 'Tired']),
    { score: 3, feelings: [], at: (now + 14 * 3600e3) / 1000 },     // "tomorrow": a clock difference, counts as today
    entry(now, 1, 5, ['Happy']), entry(now, 3, 4), entry(now, 8, 3, ['Tired']),
    entry(now, 15, 2, ['Stressed']), entry(now, 16, 2, ['Stressed', 'Anxious']),
    entry(now, 20, 3), entry(now, 27, 1, ['Sad']),
    entry(now, 40, 5, ['Happy']),                                     // outside 30 days
    // rubbish that must be ignored
    { score: 6, feelings: [], at: now / 1000 }, { score: 0, feelings: [], at: now / 1000 }, { score: 3 }, null,
  ];
  const r = compute(moods, now);

  check('total counts only valid entries', r.total, 11);
  check('check-ins in the last 30 days', r.checkins30, 10);
  near('average of the last 30 days', r.avg30, 2.9);
  near('average of the last 2 weeks', r.recentAvg, 3.5);
  near('average of the 2 weeks before', r.beforeAvg, 2.0);
  near('difference', r.delta, 1.5);
  check('direction is up', r.direction, 'up');
  check('days with a check-in', r.daysTracked, 8);
  check('brighter days (average 4 or more)', r.brightDays, 2);

  check('30 daily buckets', r.days.length, 30);
  check('today is last', r.days[29].ago, 0);
  near('today averages its three entries (one from a skewed clock)', r.days[29].avg, 3);
  check('today has three', r.days[29].n, 3);
  near('yesterday', r.days[28].avg, 5);
  check('a quiet day is null, not zero', r.days[27].avg, null);
  near('27 days ago', r.days[2].avg, 1);
  near('7-day trend today', r.days[29].trend, 3.6);
  check('trend is null where a whole week is empty (29-35 days ago)', r.days[0].trend, null);
  check('trend at 27 days ago looks back a week and finds that day', r.days[2].trend, 1);

  check('8 weekly buckets', r.weeks.length, 8);
  check('weeks run oldest to newest', r.weeks.map((w) => w.weeksAgo), [7, 6, 5, 4, 3, 2, 1, 0]);
  check('weekly averages',
    r.weeks.map((w) => (w.avg == null ? null : Math.round(w.avg * 1000) / 1000)),
    [null, null, 5, null, 1, 2.333, 3, 3.6]);
  check('weekly counts', r.weeks.map((w) => w.n), [0, 0, 1, 0, 1, 3, 1, 5]);

  check('weekday counts add up', r.weekdays.reduce((s, x) => s + x.n, 0), 11);
  check('Monday is first (21 Dec was a Monday)', r.weekdays[0], { avg: 4, n: 1 });
  near('Thursday (3 entries today)', r.weekdays[3].avg, 3);
  check('enough data for the weekday chart', r.weekdayEnough, true);

  check('top feelings (ties alphabetical, outside-window ones left out)', r.feelings,
    [{ label: 'Stressed', count: 3 }, { label: 'Tired', count: 2 }, { label: 'Anxious', count: 1 },
      { label: 'Calm', count: 1 }, { label: 'Happy', count: 1 }, { label: 'Sad', count: 1 }]);

  // ---- no data
  const none = compute([], now);
  check('empty: hasData', none.hasData, false);
  check('empty: average is null', none.avg30, null);
  check('empty: no direction', none.direction, null);
  check('empty: no weekday chart', none.weekdayEnough, false);
  check('empty: still 30 days and 8 weeks', [none.days.length, none.weeks.length], [30, 8]);
  check('null input is fine', compute(null, now).total, 0);

  // ---- comparison rules
  const mk = (recent, before) => compute([
    ...recent.map((s, i) => entry(now, i, s)), ...before.map((s, i) => entry(now, 14 + i, s)),
  ], now);
  check('a small change reads as about the same', mk([3, 3], [3.5, 3]).direction, 'same');
  check('a quarter point rise is still about the same', mk([3, 3, 3, 4], [3, 3, 3, 3]).direction, 'same');
  check('half a point up is up', mk([3, 4], [3, 3]).direction, 'up');
  check('a drop reads as down', mk([2, 2], [4, 4]).direction, 'down');
  check('one check-in in a period is not compared', mk([5], [1, 1]).direction, null);
  check('and says so', mk([5], [1, 1]).canCompare, false);
}

// ---------------------------------------------------------------- daylight saving (any zone)
// Daily check-ins at noon UTC across the US clock change on 8 March 2026: each
// must land on its own day, no day skipped or doubled.
{
  const now = Date.UTC(2026, 2, 10, 12, 0, 0);
  const moods = [];
  for (let i = 0; i < 10; i++) moods.push(entry(now, i, (i % 5) + 1));
  const r = compute(moods, now);
  for (let i = 0; i < 10; i++) {
    check(`DST: ${i} days ago has exactly its own entry`, [r.days[29 - i].avg, r.days[29 - i].n], [(i % 5) + 1, 1]);
  }
  check('DST: 10 days tracked', r.daysTracked, 10);
}

console.log(`${passed} checks passed`);
