// SPIN CYCLE audio checks (no browser needed): node tests/audio/cue-overlap.test.mjs
// Mocks Web Audio, then checks band separation, cue catalogue integrity and v1.4 routing.
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import path from "node:path";

const P = () => ({ value: 1, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {}, cancelScheduledValues() {} });
const N = () => ({ connect() {}, disconnect() {}, gain: P(), frequency: P(), Q: P(), pan: P(), playbackRate: P(), start() {}, stop() {}, type: "", buffer: null, threshold: P(), knee: P(), ratio: P(), attack: P(), release: P() });
const ctx = { currentTime: 1, sampleRate: 8000, destination: N(), state: "running", createGain: N, createOscillator: N, createBiquadFilter: N, createBufferSource: N, createStereoPanner: N, createDynamicsCompressor: N, createBuffer: (c, l) => ({ getChannelData: () => new Float32Array(l) }) };

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const m = await import(path.join(root, "js/audio/index.js"));
const sc = await import(path.join(root, "js/audio/soundscape.js"));
let fails = 0;
const test = (name, fn) => {
  try { fn(); console.log("ok   " + name); } catch (e) { fails++; console.log("FAIL " + name + "\n     " + e.message); }
};
const fresh = () => {
  const s = new m.SoundscapeEngine(ctx);
  const h = new m.HapticsEngine();
  const r = new m.SpinCycleAudioRouter({ soundscape: s, haptics: h });
  return { s, h, r };
};
const cuesOf = (r) => r.log.flatMap((x) => x.cues);

test("no overlaps between separated threat bands", () => {
  assert.deepEqual(sc.findBandOverlaps(), []);
});
test("Lint Widow band is 1300–1750 Hz and separated", () => {
  assert.equal(sc.SOUND_BANDS.THREAT_WIDOW.lowHz, 1300);
  assert.equal(sc.SOUND_BANDS.THREAT_WIDOW.highHz, 1750);
  assert.ok(sc.SEPARATED_THREAT_BANDS.includes("THREAT_WIDOW"));
});
test("every cue's band exists in SOUND_BANDS", () => {
  for (const [cue, info] of Object.entries(sc.CUE_INFO)) if (info.band) assert.ok(sc.SOUND_BANDS[info.band], cue + " -> " + info.band);
});
test("every death cause maps to a defined jumpscare cue", () => {
  for (const [cause, cue] of Object.entries(sc.JUMPSCARE_BY_CAUSE)) assert.ok(sc.CUE_INFO[cue], cause + " -> " + cue);
  assert.equal(sc.JUMPSCARE_BY_CAUSE.LIGHTS_OUT, "JUMPSCARE_LIGHTS_OUT");
});
test("every cue plays without throwing", () => {
  const { s } = fresh();
  for (const cue of Object.keys(sc.CUE_INFO)) s.play(cue);
});
test("A1: correct heavy swipe is CLOTH_SNAP, not WRONG_SWIPE", () => {
  const { r } = fresh();
  r.handle([{ type: "FOLD_STEP_OK", pitchStep: 0, heavy: true, t: 0 }]);
  assert.ok(cuesOf(r).includes("CLOTH_SNAP"));
  assert.ok(!cuesOf(r).includes("WRONG_SWIPE"));
});
test("N2: GARMENT_DROPPED plays CLOTH_SLUMP, never WRONG_SWIPE/STRIKE", () => {
  const { r } = fresh();
  r.handle([{ type: "GARMENT_DROPPED", t: 0 }]);
  assert.deepEqual(cuesOf(r), ["CLOTH_SLUMP"]);
});
test("pay events: PAY_EARNED silent, PAY_DOCKED plays WAGE_DOCK", () => {
  const { r } = fresh();
  r.handle([{ type: "PAY_EARNED", amount: 1, t: 0 }]);
  assert.deepEqual(cuesOf(r), []);
  r.handle([{ type: "PAY_DOCKED", amount: 5, reason: "STRIKE", t: 0 }]);
  assert.deepEqual(cuesOf(r), ["WAGE_DOCK"]);
});
test("overtime: bell, washer ×0.9 (clamped), hum +20%, cleared on shift start", () => {
  const { s, r } = fresh();
  const base = s.washerPeriodS;
  r.handle([{ type: "OVERTIME_STARTED", t: 0 }]);
  assert.ok(cuesOf(r).includes("QUOTA_MET_BELL"));
  assert.ok(s.overtime);
  assert.ok(Math.abs(s.washerPeriodS - Math.max(sc.BED_TUNING.washerMinPeriodS, base * 0.9)) < 1e-9);
  assert.ok(Math.abs(s.humMult - 1.2) < 1e-9);
  s.setTension(100); s.setSurge(true);
  assert.ok(s.washerPeriodS >= sc.BED_TUNING.washerMinPeriodS);
  r.handle([{ type: "STATE_CHANGED", from: "SHIFT_BRIEFING", to: "SHIFT_ACTIVE", t: 0 }]);
  assert.equal(s.overtime, false);
});
test("N3: Widow stage 1 drag, stage 2 breath, relight scuttle, LIGHTS_OUT death sting", () => {
  const { r } = fresh();
  r.handle([{ type: "THREAT", event: { type: "WIDOW_STAGE", stage: 1 }, t: 0 }]);
  r.handle([{ type: "THREAT", event: { type: "WIDOW_STAGE", stage: 2 }, t: 0 }]);
  r.handle([{ type: "THREAT", event: { type: "WIDOW_RETREAT" }, t: 0 }]);
  r.handle([{ type: "THREAT", event: { type: "WIDOW_JUMPSCARE" }, t: 0 }, { type: "DEATH", cause: "LIGHTS_OUT", t: 0 }]);
  const c = cuesOf(r);
  for (const want of ["WIDOW_DRAG", "WIDOW_BREATH", "WIDOW_RETREAT_SCUTTLE", "JUMPSCARE_LIGHTS_OUT"]) assert.ok(c.includes(want), want + " in " + c);
  assert.equal(c.filter((x) => x === "JUMPSCARE_LIGHTS_OUT").length, 1);
});
test("Widow visual cue is right side, haptic WIDOW_CRAWL exists", () => {
  assert.equal(m.VISUAL_CUE_MAP.WIDOW.edge, "right");
  const { r } = fresh();
  r.handle([{ type: "THREAT", event: { type: "WIDOW_STAGE", stage: 1 }, t: 0 }]);
  assert.ok(r.log.flatMap((x) => x.haptics).includes("WIDOW_CRAWL"));
});
test("stingers and menu ambience", () => {
  const { s, r } = fresh();
  r.handle([{ type: "STATE_CHANGED", from: "BOOT_CRT", to: "SHIFT_BRIEFING", t: 0 }]);
  assert.ok(s.menuAmbienceActive);
  r.handle([{ type: "STATE_CHANGED", from: "SHIFT_BRIEFING", to: "SHIFT_ACTIVE", t: 0 }]);
  assert.ok(!s.menuAmbienceActive);
  assert.ok(cuesOf(r).includes("SHIFT_START_STINGER"));
  const before = s.history.filter((x) => x.cue === "SURGE_STINGER").length;
  r.setShiftClock("5:00 AM"); r.setShiftClock("5:10 AM");
  assert.equal(s.history.filter((x) => x.cue === "SURGE_STINGER").length, before + 1);
});
test("per-shift bed variation speeds washer on later shifts", () => {
  const { s } = fresh();
  s.setShift(1); const p1 = s.washerPeriodS;
  s.setShift(5); const p5 = s.washerPeriodS;
  assert.ok(p5 < p1);
});

test("Build 3: WATCHER_STAGE3_WARNING plays the pre-freeze tell", () => {
  const { r } = fresh();
  r.handle([{ type: "THREAT", event: { type: "WATCHER_STAGE3_WARNING", leadMs: 1000 }, t: 0 }]);
  assert.ok(cuesOf(r).includes("WATCHER_PRE_FREEZE"));
});
test("Build 3: washer speeds up with the shift clock, no TENSION_CHANGED", () => {
  const { s, r } = fresh();
  r.setShiftClock("12:00 AM"); const p0 = s.washerPeriodS;
  r.setShiftClock("4:30 AM"); const p1 = s.washerPeriodS;
  assert.ok(p1 < p0);
  r.handle([{ type: "TENSION_CHANGED", tension: 0, t: 0 }]);
  assert.ok(s.washerPeriodS === p1);
});

test("Build 4: PAY_BANKED and CAREER_MEMO_UNLOCKED cues", () => {
  const { r } = fresh();
  r.handle([{ type: "PAY_BANKED", amount: 12, level: 2, t: 0 }, { type: "CAREER_MEMO_UNLOCKED", milestone: 100, t: 0 }]);
  assert.deepEqual(cuesOf(r), ["PAY_BANKED", "MEMO_UNLOCK"]);
});
test("Build 4: Widow stage cue follows durationMs (750 ms missed-flicker stages)", () => {
  const { s, r } = fresh();
  r.handle([{ type: "WIDOW_STAGE", stage: 1, durationMs: 750, t: 0 }]);
  const h = s.history.filter((x) => x.cue === "WIDOW_DRAG").pop();
  assert.equal(h.duration, 0.75);
});

console.log(fails ? `\n${fails} failing` : "\nall audio checks passed");
process.exit(fails ? 1 : 0);
