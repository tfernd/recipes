// ============================================================================
// Sounds for the timers, made with Web Audio. No audio file in the page.
//
// This file touches no page global. Every function that makes noise is handed an
// AudioContext (`ctx`); the page creates or resumes it on the Start tap, which is a
// user gesture. The tables below are plain data, so a test can read them.
//
// Three sounds, all soft:
//   nudge  a two-note ding-dong (E5 then B4)
//   done   a rising bell arpeggio (C5 E5 G5 C6), repeated by the page every 8 s
//          with a slight crescendo until the cook taps OK
//   tick   a very short soft click for start, +1 and -1
//
// Each note is a small bell: a sine fundamental plus quieter partials, a 5 ms
// attack and an exponential decay, through one master gain and a compressor so it
// does not clip on a phone speaker.
// ============================================================================

const SOUND_MASTER_GAIN = 0.25;
const SOUND_ATTACK_S = 0.005;

// Partial ratios and their gains, loudest first. 4.2 is not a whole number on
// purpose: the slightly off partial is what makes a bell sound like a bell.
const SOUND_PARTIALS = [
  { ratio: 1, gain: 1 },
  { ratio: 2, gain: 0.4 },
  { ratio: 3, gain: 0.18 },
  { ratio: 4.2, gain: 0.08 },
];

// at = seconds after the start of the sound; decay = seconds to fade out
const SOUND_NOTES = {
  nudge: [
    { freq: 659.25, at: 0, decay: 1.0 }, // E5
    { freq: 493.88, at: 0.18, decay: 1.2 }, // B4
  ],
  done: [
    { freq: 523.25, at: 0, decay: 1.2 }, // C5
    { freq: 659.25, at: 0.14, decay: 1.2 }, // E5
    { freq: 783.99, at: 0.28, decay: 1.3 }, // G5
    { freq: 1046.5, at: 0.42, decay: 1.4 }, // C6
  ],
};

const SOUND_TICK = { freq: 1400, at: 0, decay: 0.05, gain: 0.5 };

// The done sound repeats every 8 seconds until it is acknowledged.
const SOUND_DONE_REPEAT_MS = 8000;

// Vibration, in milliseconds: on, off, on...
const SOUND_VIBRATION = {
  nudge: [90, 70, 90],
  done: [300, 150, 300, 150, 600],
};

// Loudness of repeat number `repeat` (0 for the first ring): a slight crescendo,
// capped at a modest level.
function soundLevel(repeat) {
  const n = Math.max(0, Math.floor(Number(repeat) || 0));
  return Math.min(1, 0.6 + 0.1 * n);
}

// One master gain and one compressor per AudioContext, made on first use.
const soundChains = new WeakMap();

function soundChain(ctx) {
  let chain = soundChains.get(ctx);
  if (chain) return chain;
  const master = ctx.createGain();
  master.gain.value = SOUND_MASTER_GAIN;
  const compressor = ctx.createDynamicsCompressor();
  compressor.threshold.value = -18;
  compressor.knee.value = 24;
  compressor.ratio.value = 6;
  compressor.attack.value = 0.003;
  compressor.release.value = 0.25;
  master.connect(compressor);
  compressor.connect(ctx.destination);
  chain = { input: master };
  soundChains.set(ctx, chain);
  return chain;
}

// One bell note: sine partials, each with its own attack and falling gain. Higher
// partials fade faster, as they do on a real bell.
function soundBell(ctx, note, start, level) {
  const out = soundChain(ctx).input;
  SOUND_PARTIALS.forEach((partial, i) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const peak = Math.max(0.0002, partial.gain * level * (note.gain || 1));
    const decay = note.decay / (1 + i * 0.5);
    osc.type = "sine";
    osc.frequency.value = note.freq * partial.ratio;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(peak, start + SOUND_ATTACK_S);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + decay);
    osc.connect(gain);
    gain.connect(out);
    osc.start(start);
    osc.stop(start + decay + 0.05);
  });
}

function soundPlay(ctx, notes, level) {
  if (!ctx) return;
  const start = ctx.currentTime + 0.03;
  notes.forEach((note) => soundBell(ctx, note, start + note.at, level));
}

function soundNudge(ctx) {
  soundPlay(ctx, SOUND_NOTES.nudge, 1);
}

// `repeat` is how many times the alarm has already rung: 0 the first time.
function soundDone(ctx, repeat = 0) {
  soundPlay(ctx, SOUND_NOTES.done, soundLevel(repeat));
}

// A single sine with no extra partials: a soft click, not a bell.
function soundTick(ctx) {
  if (!ctx) return;
  const out = soundChain(ctx).input;
  const start = ctx.currentTime + 0.01;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "sine";
  osc.frequency.value = SOUND_TICK.freq;
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(
    SOUND_TICK.gain,
    start + SOUND_ATTACK_S,
  );
  gain.gain.exponentialRampToValueAtTime(0.0001, start + SOUND_TICK.decay);
  osc.connect(gain);
  gain.connect(out);
  osc.start(start);
  osc.stop(start + SOUND_TICK.decay + 0.03);
}

// Lets the same file run under Node for the repo's tests. The browser ignores this.
if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    SOUND_NOTES,
    SOUND_PARTIALS,
    SOUND_VIBRATION,
    SOUND_TICK,
    SOUND_MASTER_GAIN,
    SOUND_DONE_REPEAT_MS,
    soundLevel,
    soundNudge,
    soundDone,
    soundTick,
  };
}
