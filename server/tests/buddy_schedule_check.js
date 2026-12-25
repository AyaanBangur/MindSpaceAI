// Checks for assets/buddy-schedule.js (when the desktop buddy asks "how are you?").
// Run by tests/test_buddy_schedule.py under two time zones. Exit code 0 = all passed.
// Expected values were worked out by hand from the rules in that file's header.
'use strict';
const path = require('path');
const S = require(path.join(__dirname, '..', '..', 'assets', 'buddy-schedule.js'));

let passed = 0;
function check(name, actual, expected) {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    console.error(`FAIL ${name}\n  expected ${JSON.stringify(expected)}\n  actual   ${JSON.stringify(actual)}`);
    process.exitCode = 1;
  } else passed += 1;
}

// Thursday 24 Dec 2026 (local time) unless a day is given.
const at = (h, mi = 0, d = 24) => new Date(2026, 11, d, h, mi).getTime();
const mood = (score, h, mi = 0, d = 24) => ({ score, feelings: [], at: at(h, mi, d) / 1000 });
const SET = { setup: true };                       // defaults: nudges on, every 4 h, quiet 22:00-08:00
const seen = (h, mi = 0) => S.normalizeState({}, at(h, mi)); // the buddy first seen at h:mi
const go = (o) => S.decide(Object.assign({ settings: SET, moods: [], trigger: 'tick' }, o));
const act = (o) => { const r = go(o); return [r.action, r.reason]; };

// ---------------------------------------------------------------- quiet hours
check('22:00 is quiet (start included)', S.inQuietHours(at(22, 0), '22:00', '08:00'), true);
check('21:59 is not quiet', S.inQuietHours(at(21, 59), '22:00', '08:00'), false);
check('midnight is quiet', S.inQuietHours(at(0, 0), '22:00', '08:00'), true);
check('07:59 is quiet', S.inQuietHours(at(7, 59), '22:00', '08:00'), true);
check('08:00 is not quiet (end excluded)', S.inQuietHours(at(8, 0), '22:00', '08:00'), false);
check('daytime window starts', S.inQuietHours(at(13, 0), '13:00', '15:00'), true);
check('daytime window, last minute', S.inQuietHours(at(14, 59), '13:00', '15:00'), true);
check('daytime window ends', S.inQuietHours(at(15, 0), '13:00', '15:00'), false);
check('daytime window, before', S.inQuietHours(at(12, 59), '13:00', '15:00'), false);
check('equal times mean no quiet hours', S.inQuietHours(at(3, 0), '09:00', '09:00'), false);
check('bad times mean no quiet hours', S.inQuietHours(at(3, 0), 'x', '08:00'), false);
check('25:00 is not a time', S.parseHM('25:00'), null);
check('7:05 parses', S.parseHM('7:05'), 425);

// ---------------------------------------------------------------- settings
check('defaults need setup', S.normalizeSettings(undefined).setup, false);
check('interval other than 3 becomes 4', S.normalizeSettings({ intervalHours: 7 }).intervalHours, 4);
check('interval 3 is kept', S.normalizeSettings({ intervalHours: '3' }).intervalHours, 3);
check('bad quiet time falls back', S.normalizeSettings({ quietStart: 'nope' }).quietStart, '22:00');

// ---------------------------------------------------------------- the daily check-in (at launch)
check('not set up: nothing', act({ settings: {}, now: at(9), state: seen(9), trigger: 'launch' }), ['none', 'not-set-up']);
check('first start today: asks', act({ now: at(9), state: seen(9), trigger: 'launch' }), ['daily', 'first-start-today']);
check('asked already today: does not ask again',
  act({ now: at(9), state: Object.assign(seen(9), { lastDailyPrompt: '2026-12-24' }), trigger: 'launch' }), ['none', 'daily-already-asked']);
check('asked yesterday: asks today',
  act({ now: at(9), state: Object.assign(seen(9), { lastDailyPrompt: '2026-12-23' }), trigger: 'launch' }), ['daily', 'first-start-today']);
check('already checked in today (website): does not ask',
  act({ now: at(9), state: seen(9), moods: [mood(4, 8, 15)], trigger: 'launch' }), ['none', 'already-checked-in']);
check("yesterday's check-in does not count",
  act({ now: at(9), state: seen(9), moods: [mood(4, 20, 0, 23)], trigger: 'launch' }), ['daily', 'first-start-today']);
check('startup check-in switched off', act({ settings: { setup: true, startupCheckin: false }, now: at(9), state: seen(9), trigger: 'launch' }), ['none', 'startup-checkin-off']);
check('paused: no daily check-in',
  act({ now: at(9, 30), state: S.pause(seen(9), at(9), 60), trigger: 'launch' }), ['none', 'paused']);
check('afterDaily records the day', S.afterDaily(seen(9), at(9)).lastDailyPrompt, '2026-12-24');

// ---------------------------------------------------------------- nudges on a normal day
check('4 h setting: 3 h 59 min after start is too soon', act({ now: at(12, 59), state: seen(9) }), ['none', 'not-yet']);
check('4 h setting: exactly 4 h is due', act({ now: at(13, 0), state: seen(9) }), ['nudge', 'interval']);
check('3 h setting: due after 3 h', act({ settings: { setup: true, intervalHours: 3 }, now: at(12, 0), state: seen(9) }), ['nudge', 'interval']);
check('3 h setting: 2 h 59 min is too soon', act({ settings: { setup: true, intervalHours: 3 }, now: at(11, 59), state: seen(9) }), ['none', 'not-yet']);
{
  const st = S.afterNudge(seen(9), at(13, 0));
  check('afterNudge counts', [st.nudgesToday, st.lastNudgeAt], [1, at(13, 0)]);
  check('clock restarts after a nudge', act({ now: at(16, 59), state: st }), ['none', 'not-yet']);
  check('next nudge 4 h later', act({ now: at(17, 0), state: st }), ['nudge', 'interval']);
}
check('talking to the buddy restarts the clock',
  act({ now: at(13, 0), state: S.afterActive(seen(9), at(11, 0)) }), ['none', 'not-yet']);
check('panel open: never interrupts', act({ now: at(13, 0), state: seen(9), panelOpen: true }), ['none', 'panel-open']);
check('nudges switched off', act({ settings: { setup: true, nudges: false }, now: at(13, 0), state: seen(9) }), ['none', 'nudges-off']);
check('a check-in restarts the clock', act({ now: at(13, 0), state: seen(9), moods: [mood(4, 12, 0)] }), ['none', 'not-yet']);
check('...and the next nudge is 4 h after it', act({ now: at(16, 0), state: seen(9), moods: [mood(4, 12, 0)] }), ['nudge', 'interval']);

// ---------------------------------------------------------------- quiet hours and the new day
{
  const st = { date: '2026-12-24', dayStartedAt: at(9), lastNudgeAt: at(17), nudgesToday: 2 };
  check('21:59: still allowed', act({ now: at(21, 59), state: st }), ['nudge', 'interval']);
  check('22:00: quiet, even though due', act({ now: at(22, 0), state: st }), ['none', 'quiet-hours']);
  const yesterday = { date: '2026-12-24', dayStartedAt: at(9), lastNudgeAt: at(21), nudgesToday: 3 };
  check('03:00 next day: quiet', act({ now: at(3, 0, 25), state: yesterday }), ['none', 'quiet-hours']);
  check('08:00 next day: quiet just ended, not an instant nudge', act({ now: at(8, 0, 25), state: yesterday }), ['none', 'not-yet']);
  // the page saves the refreshed state at every tick, so the 12:00 check starts from the 08:00 one
  check('12:00 next day: due', act({ now: at(12, 0, 25), state: S.normalizeState(yesterday, at(8, 0, 25)) }), ['nudge', 'interval']);
  check('opened at 14:00 after a day off: first nudge is 4 h later, not at once', act({ now: at(14, 0, 25), state: yesterday }), ['none', 'not-yet']);
  check("a new day resets yesterday's count", S.normalizeState(yesterday, at(9, 0, 25)).nudgesToday, 0);
}

// ---------------------------------------------------------------- a rough start
check('a 2 first thing is a rough day', S.roughDay([mood(2, 8, 30)], at(9)), true);
check('a 1 then a 1 is rough', S.roughDay([mood(1, 8), mood(1, 9)], at(10)), true);
check('2 then 3 is still rough', S.roughDay([mood(2, 8), mood(3, 9)], at(10)), true);
check('2 then 4 is not rough (feeling better)', S.roughDay([mood(2, 8), mood(4, 9)], at(10)), false);
check('a 3 first is not rough', S.roughDay([mood(3, 8)], at(9)), false);
check('5 then 2 is not a rough start', S.roughDay([mood(5, 8), mood(2, 9)], at(10)), false);
check('no check-in: not rough', S.roughDay([], at(10)), false);
check("yesterday's rough check-in does not count", S.roughDay([mood(1, 22, 0, 23)], at(10)), false);
check('invalid entries are ignored',
  S.roughDay([{ score: 0, at: at(8) / 1000 }, { score: 6, at: at(8) / 1000 }, { score: NaN, at: at(8) / 1000 }, { score: 2 }, null], at(9)), false);
{
  const moods = [mood(2, 8, 30)];
  const st = seen(8, 30);
  check('rough: 2 h 59 min after the check-in is too soon', act({ now: at(10, 29), state: st, moods }), ['none', 'not-yet']);
  check('rough: first nudge 2 h after the check-in', act({ now: at(10, 30), state: st, moods }), ['nudge', 'rough-day']);
  const after = S.afterNudge(st, at(10, 30));
  check('rough: then every 3 h, not 4', act({ now: at(13, 29), state: after, moods }), ['none', 'not-yet']);
  check('rough: 3 h later is due', act({ now: at(13, 30), state: after, moods }), ['nudge', 'rough-day']);
  check('rough day allows more nudges (4 is fine)', act({ now: at(13, 30), state: Object.assign({}, after, { nudgesToday: 4 }), moods }), ['nudge', 'rough-day']);
  check('rough day still has a limit (6)', act({ now: at(13, 30), state: Object.assign({}, after, { nudgesToday: 6 }), moods }), ['none', 'daily-limit']);
  check('normal day limit is 4', act({ now: at(13, 0), state: Object.assign(seen(9), { nudgesToday: 4 }) }), ['none', 'daily-limit']);
}

// ---------------------------------------------------------------- pausing
check('pause for 60 minutes', S.pause(seen(9), at(9, 0), 60).pausedUntil, at(10, 0));
check('paused: no nudge even when due', act({ now: at(13, 0), state: S.pause(seen(9), at(12, 0), 90) }), ['none', 'paused']);
check('pause ends', act({ now: at(13, 31), state: S.pause(seen(9), at(12, 0), 90) }), ['nudge', 'interval']);
check('pause for the rest of today ends at midnight', S.pause(seen(9), at(14, 0), 'today').pausedUntil, new Date(2026, 11, 25).getTime());
check('resume clears it', S.pause(S.pause(seen(9), at(9), 60), at(9, 5), 0).pausedUntil, 0);

// ---------------------------------------------------------------- a whole stretch, minute by minute
function simulate(label, startAt, days, settings, moodsFor, expectedDayOne) {
  let state = S.normalizeState({}, startAt);
  const nudges = [];
  for (let t = startAt; t < startAt + days * 86400e3; t += 60e3) {
    state = S.normalizeState(state, t);                    // the page stores this every tick
    const input = { now: t, settings, state, moods: moodsFor(t) };
    const r = S.decide(input);
    if (r.action === 'nudge') {
      check(`${label}: a nudge is never inside quiet hours (${new Date(t).toString()})`, S.inQuietHours(t, settings.quietStart || '22:00', settings.quietEnd || '08:00'), false);
      check(`${label}: mightBeDue never rules out a real nudge`, S.mightBeDue(t, settings, state), true);
      nudges.push(t);
      state = S.afterNudge(state, t);
    }
  }
  const perDay = {};
  nudges.forEach((t) => { const k = S.ymd(t); perDay[k] = (perDay[k] || 0) + 1; });
  const cap = Math.max(...Object.values(perDay));
  check(`${label}: never above the limit`, cap <= S.CAP_ROUGH, true);
  const dayOne = nudges.filter((t) => S.ymd(t) === S.ymd(startAt)).map((t) => `${String(new Date(t).getHours()).padStart(2, '0')}:${String(new Date(t).getMinutes()).padStart(2, '0')}`);
  check(`${label}: the first day's nudge times`, dayOne, expectedDayOne);
  check(`${label}: same pattern on later days`, nudges.filter((t) => S.ymd(t) === S.ymd(startAt + 86400e3 * 2)).length, expectedDayOne.length);
}
const SIM = { setup: true, nudges: true, intervalHours: 4, quietStart: '22:00', quietEnd: '08:00', startupCheckin: true };
simulate('normal days', at(8, 0), 3, SIM, () => [], ['12:00', '16:00', '20:00']);
simulate('3-hour setting', at(8, 0), 3, Object.assign({}, SIM, { intervalHours: 3 }), () => [], ['11:00', '14:00', '17:00', '20:00']);
// A 2 at 08:30 every day: first nudge 10:30, then every 3 h while allowed.
simulate('rough days', at(8, 30), 3, SIM, (t) => [mood(2, 8, 30, new Date(t).getDate())].map((m) => ({ score: 2, feelings: [], at: new Date(new Date(t).getFullYear(), new Date(t).getMonth(), new Date(t).getDate(), 8, 30).getTime() / 1000 })), ['10:30', '13:30', '16:30', '19:30']);

console.log(`${passed} checks passed`);
