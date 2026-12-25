// MindSpace buddy — when to ask "how are you doing?".
//
// Pure functions: no page, no network, no clock of its own. The desktop buddy
// (buddy.html) feeds in the current time, the person's settings, a little saved
// state and today's mood check-ins; this says whether to do nothing, show the
// daily check-in, or send a gentle nudge. It is tested under Node
// (server/tests/buddy_schedule_check.js) because a reminder that fires at 3 a.m.,
// or ten times in a row, would be worse than none.
//
// The rules, in plain words:
//   * Nothing happens until the person has finished the one-time setup.
//   * Daily check-in: the first time the buddy starts each day, it asks how
//     they're doing, unless they already checked in today (on the website, say).
//   * Nudges: every 4 hours (or 3, their choice) after the last time they
//     talked to the buddy, were nudged, or checked in.
//   * A rough start (the first check-in today is 1 or 2, and the latest is not
//     better than 3): nudges come every 3 hours at most, the first one 2 hours
//     after that check-in, and the daily limit is higher.
//   * Never inside quiet hours, never while paused, never while the panel is
//     already open, never more than the daily limit.
(function (root) {
  'use strict';
  const HOUR = 3600000;
  const MIN = 60000;

  const ROUGH_AT_OR_BELOW = 2;   // first check-in of the day
  const ROUGH_STILL_BELOW = 3;   // latest check-in must be no better than this
  const ROUGH_FIRST_DELAY_H = 2; // first nudge after a rough check-in
  const ROUGH_INTERVAL_H = 3;
  const CAP_NORMAL = 4;
  const CAP_ROUGH = 6;
  const MIN_DELAY_MS = ROUGH_FIRST_DELAY_H * HOUR; // shortest wait there ever is

  const DEFAULT_SETTINGS = Object.freeze({
    setup: false,          // false until the person has chosen (the buddy asks once)
    nudges: true,
    intervalHours: 4,      // 3 or 4
    quietStart: '22:00',
    quietEnd: '08:00',
    startupCheckin: true,
  });

  // ------------------------------------------------------------ time helpers (local time)
  const pad = (n) => String(n).padStart(2, '0');
  function ymd(ms) {
    const d = new Date(ms);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }
  function startOfDay(ms) {
    const d = new Date(ms);
    return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  }
  function minutesOfDay(ms) {
    const d = new Date(ms);
    return d.getHours() * 60 + d.getMinutes();
  }
  // "22:30" -> 1350, anything else -> null
  function parseHM(s) {
    const m = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(String(s == null ? '' : s).trim());
    return m ? Number(m[1]) * 60 + Number(m[2]) : null;
  }
  // Quiet hours may run past midnight (22:00 to 08:00). Equal times mean "none".
  function inQuietHours(ms, start, end) {
    const a = parseHM(start);
    const b = parseHM(end);
    if (a === null || b === null || a === b) return false;
    const now = minutesOfDay(ms);
    return a < b ? now >= a && now < b : now >= a || now < b;
  }

  // ------------------------------------------------------------ settings and state
  function normalizeSettings(s) {
    const o = Object.assign({}, DEFAULT_SETTINGS, s && typeof s === 'object' ? s : {});
    o.setup = o.setup === true;
    o.nudges = o.nudges !== false;
    o.startupCheckin = o.startupCheckin !== false;
    o.intervalHours = Number(o.intervalHours) === 3 ? 3 : 4;
    if (parseHM(o.quietStart) === null) o.quietStart = DEFAULT_SETTINGS.quietStart;
    if (parseHM(o.quietEnd) === null) o.quietEnd = DEFAULT_SETTINGS.quietEnd;
    return o;
  }

  const num = (v) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : 0);

  // The saved state, brought up to "today": the daily counters start over, and
  // the first time the buddy is seen today is remembered (the waiting clock
  // starts there, not at midnight).
  function normalizeState(s, now) {
    const o = s && typeof s === 'object' ? s : {};
    const today = ymd(now);
    const fresh = o.date === today;
    return {
      date: today,
      nudgesToday: fresh ? Math.max(0, Math.floor(num(o.nudgesToday))) : 0,
      lastNudgeAt: fresh ? num(o.lastNudgeAt) : 0,
      lastActiveAt: fresh ? num(o.lastActiveAt) : 0,
      dayStartedAt: fresh && num(o.dayStartedAt) ? num(o.dayStartedAt) : now,
      lastDailyPrompt: typeof o.lastDailyPrompt === 'string' ? o.lastDailyPrompt : '',
      pausedUntil: num(o.pausedUntil),
    };
  }

  // ------------------------------------------------------------ moods
  // Today's check-ins (score 1-5, `at` in unix seconds), oldest first.
  function todayMoods(moods, now) {
    const today = ymd(now);
    return (Array.isArray(moods) ? moods : [])
      .filter((m) => m && Number.isFinite(m.score) && m.score >= 1 && m.score <= 5 && Number.isFinite(m.at) && ymd(m.at * 1000) === today)
      .sort((a, b) => a.at - b.at);
  }
  // "Started the day off bad": the first check-in today was 1 or 2, and the
  // latest isn't better than 3 (someone who has since said 4 or 5 is doing better).
  function roughDay(moods, now) {
    const t = todayMoods(moods, now);
    if (!t.length) return false;
    return t[0].score <= ROUGH_AT_OR_BELOW && t[t.length - 1].score <= ROUGH_STILL_BELOW;
  }

  // ------------------------------------------------------------ the waiting clock
  function sameDayOrZero(ms, now) { return ms && ymd(ms) === ymd(now) ? ms : 0; }
  // When quiet hours last ended (0 when there are none). The waiting clock never
  // starts earlier than that, so the first nudge of the day is never right at
  // the moment quiet hours end.
  function lastQuietEnd(now, settings) {
    const a = parseHM(settings.quietStart);
    const b = parseHM(settings.quietEnd);
    if (a === null || b === null || a === b) return 0;
    const d = new Date(now);
    const at = (dayOffset) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + dayOffset, Math.floor(b / 60), b % 60).getTime();
    return at(0) > now ? at(-1) : at(0);
  }
  function anchor(now, state, settings, lastMoodAt) {
    return Math.max(
      state.dayStartedAt, sameDayOrZero(state.lastNudgeAt, now), sameDayOrZero(state.lastActiveAt, now),
      lastMoodAt || 0, lastQuietEnd(now, settings),
    );
  }
  function blocked(now, settings, state) {
    if (!settings.setup) return 'not-set-up';
    if (now < state.pausedUntil) return 'paused';
    return null;
  }

  // Cheap test that needs no mood data: false means a nudge is certainly not due,
  // so the page does not need to ask the server for today's check-ins at all.
  function mightBeDue(now, settingsIn, stateIn) {
    const settings = normalizeSettings(settingsIn);
    const state = normalizeState(stateIn, now);
    if (blocked(now, settings, state)) return false;
    if (!settings.nudges) return false;
    if (inQuietHours(now, settings.quietStart, settings.quietEnd)) return false;
    if (state.nudgesToday >= CAP_ROUGH) return false;
    return now - anchor(now, state, settings, 0) >= MIN_DELAY_MS;
  }

  // What to do now. `trigger` is 'launch' when the buddy has just started,
  // 'tick' otherwise. `panelOpen` is true while the person has the buddy open.
  function decide(input) {
    const now = input.now;
    const settings = normalizeSettings(input.settings);
    const state = normalizeState(input.state, now);
    const moods = todayMoods(input.moods, now);
    const rough = roughDay(input.moods, now);
    const done = (action, reason) => ({ action, reason, rough });

    const why = blocked(now, settings, state);
    if (why) return done('none', why);

    if (input.trigger === 'launch') {
      if (!settings.startupCheckin) return done('none', 'startup-checkin-off');
      if (state.lastDailyPrompt === state.date) return done('none', 'daily-already-asked');
      if (moods.length) return done('none', 'already-checked-in');
      return done('daily', 'first-start-today');
    }

    if (!settings.nudges) return done('none', 'nudges-off');
    if (input.panelOpen) return done('none', 'panel-open');
    if (inQuietHours(now, settings.quietStart, settings.quietEnd)) return done('none', 'quiet-hours');
    if (state.nudgesToday >= (rough ? CAP_ROUGH : CAP_NORMAL)) return done('none', 'daily-limit');

    const lastMoodAt = moods.length ? moods[moods.length - 1].at * 1000 : 0;
    const wait = rough
      ? (state.nudgesToday === 0 ? ROUGH_FIRST_DELAY_H : Math.min(settings.intervalHours, ROUGH_INTERVAL_H)) * HOUR
      : settings.intervalHours * HOUR;
    if (now - anchor(now, state, settings, lastMoodAt) < wait) return done('none', 'not-yet');
    return done('nudge', rough ? 'rough-day' : 'interval');
  }

  // ------------------------------------------------------------ state updates (return a new state)
  const withState = (s, now, patch) => Object.assign(normalizeState(s, now), patch);
  const afterNudge = (s, now) => {
    const n = normalizeState(s, now);
    return Object.assign(n, { nudgesToday: n.nudgesToday + 1, lastNudgeAt: now });
  };
  const afterDaily = (s, now) => withState(s, now, { lastDailyPrompt: ymd(now), lastActiveAt: now });
  const afterActive = (s, now) => withState(s, now, { lastActiveAt: now });
  // minutes, or 'today' = until the next local midnight; 0 resumes.
  function pause(s, now, how) {
    const d = new Date(now);
    // the next local midnight (a day is 23 or 25 hours long when the clocks change)
    const midnight = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime();
    const until = how === 'today' ? midnight : how > 0 ? now + how * MIN : 0;
    return withState(s, now, { pausedUntil: until });
  }

  const api = {
    DEFAULT_SETTINGS, CAP_NORMAL, CAP_ROUGH, MIN_DELAY_MS,
    ymd, startOfDay, parseHM, inQuietHours, normalizeSettings, normalizeState,
    todayMoods, roughDay, mightBeDue, decide, afterNudge, afterDaily, afterActive, pause,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.MindspaceBuddySchedule = api;
})(typeof window !== 'undefined' ? window : globalThis);
