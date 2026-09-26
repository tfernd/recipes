// ============================================================================
// Timer engine. No page access in this file: only data in, data out.
//
// THE RULE: a timer is a deadline, not a countdown. A running timer stores the
// moment it ends (endsAt). Nothing counts down in memory. Every paint computes
// endsAt - now. A reload, a sleeping phone or a throttled tab can delay a paint,
// but the time is right the moment the page is looked at. Do not "fix" this into
// a setInterval that subtracts a second.
//
// Every function takes the timers map and a clock value `now` (milliseconds) and
// returns a new map. Pass a fake clock to test. timerSelfTest() does exactly that:
// run it in the browser console, like validateRecipes().
//
//   key   "<recipeId>:<stepIndex>"
//   value { recipeId, step, durationMs, status: "running" | "paused" | "done",
//           endsAt, remainingMs, doneAt }
//   and, only for a repeating timer (all optional, old saved timers have none):
//         { everyMs, nudged, rounds, round, roundMs }
//
// Repeating timers. A NUDGE is a reminder inside the wait ("stir"): nudge k is due
// after k * everyMs of elapsed time, where elapsed = durationMs - time left, so a
// pause stops the nudges. It never fires within 1 second of the end. A ROUND is the
// whole wait repeated ("fold 4 times, 30 minutes apart"): a finished round stays
// done until the cook asks for the next one. Nothing starts behind the cook's back.
// ============================================================================

const RF_TIMERS_KEY = "rf-recipes:timers:v1";
const RF_SOUND_KEY = "rf-recipes:sound:v1";
const RF_MINUTE_MS = 60 * 1000;
const RF_DONE_KEEP_MS = 6 * 60 * 60 * 1000; // a finished timer nobody acknowledged
const RF_NUDGE_END_GUARD_MS = 1000; // no nudge this close to the end of a round

// localStorage can be missing or throw (private window, blocked site data), so every
// read and write is guarded and falls back to memory for the life of the page.
const rfStore = (() => {
  const memory = new Map();
  return {
    get(key) {
      try {
        const raw = localStorage.getItem(key);
        if (raw !== null) return JSON.parse(raw);
      } catch (_) {
        /* fall through to memory */
      }
      return memory.has(key) ? JSON.parse(memory.get(key)) : null;
    },
    set(key, value) {
      const raw = JSON.stringify(value);
      memory.set(key, raw);
      try {
        localStorage.setItem(key, raw);
      } catch (_) {
        /* memory still has it */
      }
    },
  };
})();

function timerKey(recipeId, step) {
  return `${recipeId}:${step}`;
}

// ---- reading a timer -------------------------------------------------------

// What a paint needs, computed from the stored value and the clock.
//   status      running | paused | done (a running timer past its deadline is done)
//   remainingMs time left (0 when done)
//   overMs      how late, when done
//   progress    0 to 1, how much of the duration has passed
function timerView(t, now) {
  if (t.status === "paused") {
    const remainingMs = Math.max(0, t.remainingMs);
    return {
      status: "paused",
      remainingMs,
      overMs: 0,
      progress: t.durationMs > 0 ? 1 - remainingMs / t.durationMs : 1,
      endsAt: null,
    };
  }
  const left = t.endsAt - now;
  if (t.status === "done" || left <= 0) {
    return {
      status: "done",
      remainingMs: 0,
      overMs: Math.max(0, now - t.endsAt),
      progress: 1,
      endsAt: t.endsAt,
    };
  }
  return {
    status: "running",
    remainingMs: left,
    overMs: 0,
    progress: t.durationMs > 0 ? 1 - left / t.durationMs : 1,
    endsAt: t.endsAt,
  };
}

// 125000 gives "2:05"; an hour or more gives "1:00:00".
function formatClock(ms) {
  const total = Math.max(0, Math.round(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const two = (n) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${two(m)}:${two(s)}` : `${m}:${two(s)}`;
}

// ---- changing the map ------------------------------------------------------

// `options` is optional: { everyMinutes, rounds }. A timer without them is the plain
// one-wait timer, stored exactly as before.
function timerStart(timers, recipeId, step, minutes, now, options = {}) {
  const durationMs = Math.round(minutes * RF_MINUTE_MS);
  const timer = {
    recipeId,
    step,
    durationMs,
    status: "running",
    endsAt: now + durationMs,
    remainingMs: durationMs,
    doneAt: null,
  };
  const everyMs = Math.round((options.everyMinutes || 0) * RF_MINUTE_MS);
  if (everyMs > 0) {
    timer.everyMs = everyMs;
    timer.nudged = 0;
  }
  if (Number.isInteger(options.rounds) && options.rounds > 1) {
    timer.rounds = options.rounds;
    timer.round = 1;
    timer.roundMs = durationMs;
  }
  return { ...timers, [timerKey(recipeId, step)]: timer };
}

// ---- nudges and rounds -----------------------------------------------------

// Time that has passed in the current round. Paused time does not count.
function timerElapsedMs(t, now) {
  return Math.max(0, t.durationMs - timerView(t, now).remainingMs);
}

// How many nudges the current round holds: those due more than a second before the end.
function timerNudgeCount(t) {
  if (!(t.everyMs > 0)) return 0;
  return Math.max(
    0,
    Math.ceil((t.durationMs - RF_NUDGE_END_GUARD_MS) / t.everyMs) - 1,
  );
}

// The next nudge not yet reached: { inMs, index }, or null when there is none left
// (no nudge set, round over, or the rest fall too close to the end).
function timerNextNudge(t, now) {
  if (!(t.everyMs > 0) || timerView(t, now).status === "done") return null;
  const index = Math.floor(timerElapsedMs(t, now) / t.everyMs) + 1;
  if (index > timerNudgeCount(t)) return null;
  return { inMs: index * t.everyMs - timerElapsedMs(t, now), index };
}

// Running timers whose latest nudge passed since the last one reported. After a long
// sleep that is ONE nudge for the latest missed, never a pile. Returns the same map
// when nothing is due.
function timersDueNudges(timers, now) {
  let out = timers;
  const due = [];
  Object.entries(timers).forEach(([key, t]) => {
    if (!(t.everyMs > 0) || t.status !== "running") return;
    if (timerView(t, now).status !== "running") return;
    const latest = Math.min(
      Math.floor(timerElapsedMs(t, now) / t.everyMs),
      timerNudgeCount(t),
    );
    if (latest > (t.nudged || 0)) {
      if (out === timers) out = { ...timers };
      out[key] = { ...t, nudged: latest };
      due.push(key);
    }
  });
  return { timers: out, due };
}

function timerHasNextRound(t) {
  return Boolean(t) && t.rounds > 1 && (t.round || 1) < t.rounds;
}

// On a finished timer with rounds left: start the next round, fresh deadline. Anything
// else: nothing changes (the same map comes back).
function timerNextRound(timers, key, now) {
  const t = timers[key];
  if (!t || !timerHasNextRound(t) || timerView(t, now).status !== "done") {
    return timers;
  }
  const roundMs = t.roundMs || t.durationMs;
  return {
    ...timers,
    [key]: {
      ...t,
      status: "running",
      durationMs: roundMs,
      endsAt: now + roundMs,
      remainingMs: roundMs,
      doneAt: null,
      round: (t.round || 1) + 1,
      nudged: 0,
    },
  };
}

// Writes the finished state into any running timer whose deadline has passed.
function timerSettle(timers, now) {
  const out = {};
  Object.entries(timers).forEach(([key, t]) => {
    out[key] =
      t.status === "running" && t.endsAt <= now
        ? { ...t, status: "done", remainingMs: 0, doneAt: t.endsAt }
        : t;
  });
  return out;
}

// Keys that were running before and are done now: the ones to sound an alarm for.
function timersNewlyDone(before, after) {
  return Object.keys(after).filter(
    (key) =>
      after[key].status === "done" &&
      before[key] &&
      before[key].status === "running",
  );
}

function timerPause(timers, key, now) {
  const t = timers[key];
  if (!t || t.status !== "running" || t.endsAt <= now) return timers;
  return {
    ...timers,
    [key]: {
      ...t,
      status: "paused",
      remainingMs: t.endsAt - now,
      endsAt: null,
    },
  };
}

function timerResume(timers, key, now) {
  const t = timers[key];
  if (!t || t.status !== "paused") return timers;
  return {
    ...timers,
    [key]: { ...t, status: "running", endsAt: now + t.remainingMs },
  };
}

// Cancel, and also "acknowledge" a finished timer.
function timerCancel(timers, key) {
  if (!(key in timers)) return timers;
  const out = { ...timers };
  delete out[key];
  return out;
}

// Whether -1 minute is allowed: never when it would leave less than a second.
function timerCanSubtract(t, now) {
  const v = timerView(t, now);
  return v.status !== "done" && v.remainingMs > RF_MINUTE_MS;
}

// +1 or -1 minute. It moves the deadline and the duration together, so the bar
// stays honest. On a finished timer, +1 starts one more minute: the "not quite
// there" case. -1 under one minute left does nothing.
function timerAdjust(timers, key, deltaMinutes, now) {
  const t = timers[key];
  if (!t) return timers;
  const delta = deltaMinutes * RF_MINUTE_MS;
  const v = timerView(t, now);
  if (v.status === "done") {
    if (delta <= 0) return timers;
    return {
      ...timers,
      [key]: {
        ...t,
        status: "running",
        durationMs: RF_MINUTE_MS,
        endsAt: now + RF_MINUTE_MS,
        remainingMs: RF_MINUTE_MS,
        doneAt: null,
        nudged: 0,
      },
    };
  }
  if (delta < 0 && v.remainingMs <= RF_MINUTE_MS) return timers;
  const durationMs = t.durationMs + delta;
  if (v.status === "paused") {
    return {
      ...timers,
      [key]: { ...t, durationMs, remainingMs: t.remainingMs + delta },
    };
  }
  return { ...timers, [key]: { ...t, durationMs, endsAt: t.endsAt + delta } };
}

// Drops finished timers nobody acknowledged after 6 hours, and any timer whose
// recipe step no longer exists (`known(recipeId, step)` says whether it does).
function timersPrune(timers, now, known) {
  const out = {};
  Object.entries(timers).forEach(([key, t]) => {
    if (known && !known(t.recipeId, t.step)) return;
    const v = timerView(t, now);
    if (v.status === "done" && v.overMs > RF_DONE_KEEP_MS) return;
    out[key] = t;
  });
  return out;
}

// Finished first (most late first), then running by time left, then paused.
function timersSorted(timers, now) {
  const rank = { done: 0, running: 1, paused: 2 };
  return Object.entries(timers)
    .map(([key, t]) => ({ key, t, v: timerView(t, now) }))
    .sort(
      (a, b) =>
        rank[a.v.status] - rank[b.v.status] ||
        (a.v.status === "done"
          ? b.v.overMs - a.v.overMs
          : a.v.remainingMs - b.v.remainingMs) ||
        a.key.localeCompare(b.key),
    );
}

// ---- storage ---------------------------------------------------------------

function timerValid(t) {
  return (
    t &&
    typeof t.recipeId === "string" &&
    Number.isInteger(t.step) &&
    ["running", "paused", "done"].includes(t.status) &&
    typeof t.durationMs === "number" &&
    (t.status === "paused"
      ? typeof t.remainingMs === "number"
      : typeof t.endsAt === "number") &&
    // the repeating fields are optional; when present they must make sense
    (t.everyMs === undefined ||
      (typeof t.everyMs === "number" && t.everyMs > 0)) &&
    (t.nudged === undefined || typeof t.nudged === "number") &&
    (t.rounds === undefined ||
      (Number.isInteger(t.rounds) &&
        t.rounds > 1 &&
        Number.isInteger(t.round) &&
        t.round >= 1 &&
        t.round <= t.rounds &&
        typeof t.roundMs === "number"))
  );
}

function timersLoad() {
  const raw = rfStore.get(RF_TIMERS_KEY);
  const out = {};
  if (raw && typeof raw === "object") {
    Object.entries(raw).forEach(([key, t]) => {
      if (timerValid(t) && key === timerKey(t.recipeId, t.step)) out[key] = t;
    });
  }
  return out;
}

function timersSave(timers) {
  rfStore.set(RF_TIMERS_KEY, timers);
}

// The mute switch for sound. Vibration and the screen carry on when it is true.
function rfSoundMutedLoad() {
  return rfStore.get(RF_SOUND_KEY) === true;
}

function rfSoundMutedSave(muted) {
  rfStore.set(RF_SOUND_KEY, muted === true);
}

// ---- self check ------------------------------------------------------------

// A console check in the spirit of validateRecipes(): fake clock, no page.
// In the browser console: timerSelfTest()
function timerSelfTest({ quiet = false } = {}) {
  const problems = [];
  const check = (name, ok) => {
    if (!ok) problems.push(name);
  };
  const T0 = 1_000_000_000_000;
  const MIN = RF_MINUTE_MS;
  const reload = (timers) => JSON.parse(JSON.stringify(timers));
  const view = (timers, key, now) => timerView(timers[key], now);

  // A timer is a deadline: 10 minutes in, 5 are left, whatever happened between
  let timers = timerStart({}, "pilaf", 4, 15, T0);
  const key = timerKey("pilaf", 4);
  check("starts running", view(timers, key, T0).status === "running");
  check("full time at start", view(timers, key, T0).remainingMs === 15 * MIN);
  timers = reload(timers);
  check(
    "reload keeps the deadline",
    view(timers, key, T0 + 10 * MIN).remainingMs === 5 * MIN,
  );
  check(
    "progress at half",
    Math.abs(view(timers, key, T0 + 7.5 * MIN).progress - 0.5) < 1e-9,
  );

  // Finished while the page was away
  check(
    "done after the deadline",
    view(timers, key, T0 + 16 * MIN).status === "done",
  );
  check("over is counted up", view(timers, key, T0 + 16 * MIN).overMs === MIN);
  const settled = timerSettle(timers, T0 + 16 * MIN);
  check(
    "settle stores done",
    settled[key].status === "done" && settled[key].doneAt === T0 + 15 * MIN,
  );
  check(
    "newly done is reported once",
    timersNewlyDone(timers, settled).length === 1 &&
      timersNewlyDone(settled, settled).length === 0,
  );

  // Two recipes at once
  let two = timerStart({}, "pilaf", 4, 15, T0);
  two = timerStart(two, "baguette", 5, 45, T0 + MIN);
  check("two timers, two keys", Object.keys(two).length === 2);
  check("sorted soonest first", timersSorted(two, T0 + 2 * MIN)[0].key === key);
  two = timerCancel(two, key);
  check(
    "cancel leaves the other",
    Object.keys(two).length === 1 && "baguette:5" in two,
  );
  check(
    "cancel of a missing key is a no-op",
    timerCancel(two, "nope:1") === two,
  );

  // Pause across a reload, then resume
  let p = timerStart({}, "boule", 3, 30, T0);
  p = timerPause(p, "boule:3", T0 + 5 * MIN);
  check(
    "pause keeps what is left",
    view(p, "boule:3", T0 + 5 * MIN).remainingMs === 25 * MIN,
  );
  p = reload(p);
  check(
    "paused time does not move",
    view(p, "boule:3", T0 + 2 * 60 * MIN).remainingMs === 25 * MIN,
  );
  check(
    "paused is not done",
    view(p, "boule:3", T0 + 2 * 60 * MIN).status === "paused",
  );
  p = timerResume(p, "boule:3", T0 + 120 * MIN);
  check("resume sets a new deadline", p["boule:3"].endsAt === T0 + 145 * MIN);

  // +1 / -1 at the edges
  let a = timerStart({}, "x", 1, 3, T0);
  a = timerAdjust(a, "x:1", 1, T0 + MIN);
  check(
    "+1 moves deadline and duration",
    a["x:1"].durationMs === 4 * MIN && a["x:1"].endsAt === T0 + 4 * MIN,
  );
  a = timerAdjust(a, "x:1", -1, T0 + MIN);
  check(
    "-1 moves them back",
    a["x:1"].durationMs === 3 * MIN && a["x:1"].endsAt === T0 + 3 * MIN,
  );
  const before = a;
  a = timerAdjust(a, "x:1", -1, T0 + 2 * MIN);
  check("-1 at one minute left does nothing", a === before);
  check(
    "-1 allowed with more than a minute",
    timerCanSubtract(before["x:1"], T0 + MIN),
  );
  check(
    "-1 not allowed at one minute",
    !timerCanSubtract(before["x:1"], T0 + 2 * MIN),
  );
  const pausedTimer = timerPause(before, "x:1", T0 + MIN);
  check(
    "+1 works while paused",
    timerAdjust(pausedTimer, "x:1", 1, T0 + 9 * MIN)["x:1"].remainingMs ===
      3 * MIN,
  );
  check(
    "-1 works while paused",
    timerAdjust(pausedTimer, "x:1", -1, T0 + 9 * MIN)["x:1"].remainingMs ===
      MIN,
  );

  // A finished timer: +1 starts one more minute, -1 does nothing
  let d = timerStart({}, "x", 2, 1, T0);
  check(
    "-1 on a finished timer does nothing",
    timerAdjust(d, "x:2", -1, T0 + 2 * MIN) === d,
  );
  d = timerAdjust(d, "x:2", 1, T0 + 90 * 1000);
  check(
    "+1 on a finished timer restarts",
    view(d, "x:2", T0 + 90 * 1000).status === "running" &&
      view(d, "x:2", T0 + 90 * 1000).remainingMs === MIN,
  );

  // Pruning
  let old = timerStart({}, "pilaf", 4, 1, T0);
  check(
    "a fresh finished timer is kept",
    "pilaf:4" in timersPrune(old, T0 + 2 * MIN),
  );
  check(
    "a finished timer is dropped after 6 hours",
    !("pilaf:4" in timersPrune(old, T0 + 7 * 60 * MIN)),
  );
  check(
    "a timer for a missing step is dropped",
    Object.keys(timersPrune(old, T0, () => false)).length === 0,
  );

  // Reading back bad data
  check(
    "a clock shows minutes and seconds",
    formatClock(125000) === "2:05" &&
      formatClock(0) === "0:00" &&
      formatClock(59000) === "0:59",
  );
  check(
    "a clock shows hours",
    formatClock(3600000) === "1:00:00" && formatClock(7325000) === "2:02:05",
  );
  check(
    "timerValid rejects junk",
    !timerValid({}) &&
      !timerValid(null) &&
      timerValid(timerStart({}, "a", 1, 1, T0)["a:1"]),
  );

  // Nudges: stir every 4 minutes inside a 20-minute wait
  const sec = 1000;
  const nudgeKey = "chili:3";
  let n = timerStart({}, "chili", 3, 20, T0, { everyMinutes: 4 });
  check(
    "a nudge timer stores everyMs",
    n[nudgeKey].everyMs === 4 * MIN && n[nudgeKey].nudged === 0,
  );
  check("four nudges in 20 min every 4", timerNudgeCount(n[nudgeKey]) === 4);
  const next0 = timerNextNudge(n[nudgeKey], T0);
  check(
    "first nudge is 4 min away",
    next0 && next0.inMs === 4 * MIN && next0.index === 1,
  );
  const fired = [];
  let clock = T0;
  for (let s = 0; s <= 21 * 60; s++) {
    clock = T0 + s * sec;
    const r = timersDueNudges(n, clock);
    if (r.due.length) {
      fired.push(s / 60);
      n = r.timers;
    }
    n = timerSettle(n, clock);
  }
  check(
    "nudges fire at 4, 8, 12 and 16 minutes only",
    fired.join() === "4,8,12,16",
  );
  check(
    "no nudge once the round is done",
    timerNextNudge(n[nudgeKey], T0 + 21 * MIN) === null,
  );

  // Asleep from minute 3 to minute 13: one nudge, the latest missed (index 3)
  let sleepy = timerStart({}, "chili", 3, 20, T0, { everyMinutes: 4 });
  let r = timersDueNudges(sleepy, T0 + 13 * MIN);
  check("a long sleep reports one nudge", r.due.length === 1);
  check("it is the latest missed one", r.timers[nudgeKey].nudged === 3);
  check(
    "reported once only",
    timersDueNudges(r.timers, T0 + 13 * MIN).due.length === 0 &&
      timersDueNudges(r.timers, T0 + 13 * MIN).timers === r.timers,
  );
  check(
    "nothing due changes nothing",
    timersDueNudges(sleepy, T0 + MIN).timers === sleepy,
  );

  // Pause stops the nudges; resume continues from elapsed time
  let pz = timerStart({}, "chili", 3, 20, T0, { everyMinutes: 4 });
  pz = timerPause(pz, nudgeKey, T0 + 3 * MIN);
  check(
    "no nudge while paused",
    timersDueNudges(pz, T0 + 90 * MIN).due.length === 0,
  );
  pz = timerResume(pz, nudgeKey, T0 + 90 * MIN);
  check(
    "after resume the nudge comes at 4 min of elapsed time",
    timersDueNudges(pz, T0 + 90 * MIN + 30 * sec).due.length === 0 &&
      timersDueNudges(pz, T0 + 91 * MIN).due.length === 1,
  );
  const nextAfter = timerNextNudge(pz[nudgeKey], T0 + 90 * MIN);
  check(
    "next nudge counts from elapsed time",
    nextAfter && nextAfter.inMs === MIN,
  );

  // Not within 1 second of the end: the nudge due at 6:00 of a 6:00 wait is dropped
  let edge = timerStart({}, "e", 1, 6, T0, { everyMinutes: 3 });
  check(
    "a nudge at the very end is dropped",
    timerNudgeCount(edge["e:1"]) === 1,
  );
  let edge2 = timerStart({}, "e", 1, 6 + 1 / 60 + 1 / 6000, T0, {
    everyMinutes: 3,
  });
  check(
    "a nudge just over a second from the end counts",
    timerNudgeCount(edge2["e:1"]) === 2,
  );
  const tight = timerStart({}, "e", 1, 6 + 0.5 / 60, T0, { everyMinutes: 3 });
  tight["e:1"].nudged = 1; // nudge 1 (3:00) was reported; nudge 2 falls 0.5 s before the end
  check(
    "a nudge within a second of the end does not fire",
    timersDueNudges(tight, T0 + 6 * MIN + 100).due.length === 0,
  );

  // +1 minute extends the nudges
  let ext = timerStart({}, "e", 2, 4, T0, { everyMinutes: 2 });
  check("4 min every 2 holds one nudge", timerNudgeCount(ext["e:2"]) === 1);
  ext = timerAdjust(ext, "e:2", 1, T0 + MIN);
  check("+1 min makes it two", timerNudgeCount(ext["e:2"]) === 2);
  ext = timerAdjust(ext, "e:2", -1, T0 + MIN);
  check("-1 min takes it back", timerNudgeCount(ext["e:2"]) === 1);
  const late = timerStart({}, "e", 3, 4, T0, { everyMinutes: 2 });
  check(
    "after +1 on a done timer, nudge counting restarts",
    timerAdjust(late, "e:3", 1, T0 + 5 * MIN)["e:3"].nudged === 0,
  );

  // Rounds: fold 4 times, 30 minutes apart
  const rk = "boule:3";
  let rd = timerStart({}, "boule", 3, 30, T0, { rounds: 4 });
  check(
    "a rounds timer starts at round 1 of 4",
    rd[rk].round === 1 && rd[rk].rounds === 4 && rd[rk].roundMs === 30 * MIN,
  );
  check(
    "next round does nothing while running",
    timerNextRound(rd, rk, T0 + 5 * MIN) === rd,
  );
  rd = timerSettle(rd, T0 + 31 * MIN);
  check("round 1 ends done", view(rd, rk, T0 + 31 * MIN).status === "done");
  check(
    "done stays done without a tap",
    view(rd, rk, T0 + 500 * MIN).status === "done",
  );
  rd = timerNextRound(rd, rk, T0 + 35 * MIN);
  check(
    "next round runs a fresh deadline",
    rd[rk].round === 2 &&
      rd[rk].nudged === 0 &&
      view(rd, rk, T0 + 35 * MIN).status === "running" &&
      view(rd, rk, T0 + 35 * MIN).remainingMs === 30 * MIN,
  );
  rd = reload(rd);
  check(
    "round survives a reload",
    view(rd, rk, T0 + 50 * MIN).remainingMs === 15 * MIN && rd[rk].round === 2,
  );
  rd = timerSettle(rd, T0 + 70 * MIN);
  rd = timerNextRound(rd, rk, T0 + 70 * MIN);
  rd = timerSettle(rd, T0 + 101 * MIN);
  rd = timerNextRound(rd, rk, T0 + 101 * MIN);
  check("round 4 is reached", rd[rk].round === 4);
  rd = timerSettle(rd, T0 + 140 * MIN);
  check(
    "the last round does not advance",
    timerNextRound(rd, rk, T0 + 140 * MIN) === rd && !timerHasNextRound(rd[rk]),
  );

  // Nudges restart with each round
  let both = timerStart({}, "x", 9, 10, T0, { everyMinutes: 4, rounds: 2 });
  both = timersDueNudges(both, T0 + 9 * MIN).timers;
  check("round 1 reached nudge 2", both["x:9"].nudged === 2);
  both = timerNextRound(timerSettle(both, T0 + 11 * MIN), "x:9", T0 + 11 * MIN);
  check(
    "round 2 starts with nudges reset",
    both["x:9"].nudged === 0 &&
      timerNextNudge(both["x:9"], T0 + 11 * MIN).inMs === 4 * MIN,
  );

  // Old saved timers (none of the new fields) load and behave as today
  const oldTimer = {
    recipeId: "pilaf",
    step: 4,
    durationMs: 15 * MIN,
    status: "running",
    endsAt: T0 + 15 * MIN,
    remainingMs: 15 * MIN,
    doneAt: null,
  };
  check("an old timer is valid", timerValid(oldTimer));
  check(
    "an old timer has no nudge and no rounds",
    timerNextNudge(oldTimer, T0) === null &&
      timerNudgeCount(oldTimer) === 0 &&
      !timerHasNextRound(oldTimer) &&
      timersDueNudges({ "pilaf:4": oldTimer }, T0 + 5 * MIN).due.length === 0,
  );
  check(
    "next round on an old done timer does nothing",
    (() => {
      const m = { "pilaf:4": oldTimer };
      return timerNextRound(m, "pilaf:4", T0 + 20 * MIN) === m;
    })(),
  );
  check(
    "nonsense in the new fields is rejected",
    !timerValid({ ...oldTimer, everyMs: "soon" }) &&
      !timerValid({ ...oldTimer, rounds: 4, round: 9, roundMs: 1 }) &&
      timerValid(
        timerStart({}, "a", 1, 5, T0, { everyMinutes: 1, rounds: 3 })["a:1"],
      ),
  );

  // The mute switch reads and writes a boolean
  rfSoundMutedSave(true);
  check("mute is remembered", rfSoundMutedLoad() === true);
  rfSoundMutedSave(false);
  check("unmute is remembered", rfSoundMutedLoad() === false);

  if (!quiet) {
    if (problems.length === 0) console.info("timerSelfTest: all checks passed");
    else {
      console.warn(`timerSelfTest: ${problems.length} check(s) failed`);
      console.table(problems.map((name) => ({ failed: name })));
    }
  }
  return problems;
}

// Lets the same file run under Node for the repo's tests. The browser ignores this.
if (typeof module !== "undefined" && module.exports) {
  module.exports = { timerSelfTest };
}
