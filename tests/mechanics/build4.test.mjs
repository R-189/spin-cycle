import test from "node:test";
import assert from "node:assert/strict";
import { GameEngine } from "../../js/mechanics/gameEngine.js";
import { RULES, WAGES, ENDLESS_OVERTIME } from "../../js/mechanics/shiftConfig.js";
import { FLOATER_COPY, money } from "../../js/copy.js";
import { readFileSync } from "node:fs";

const UP = { shown: "UP", required: "UP", modifier: "NONE", swipesRequired: 1 };
function foldActive(eng) {
  for (const step of eng.active.garment.steps) for (let i = 0; i < step.swipesRequired; i++) eng.swipeDir(step.required);
}
function foldN(eng, n, startId = 1) {
  for (let i = 0; i < n; i++) {
    eng.dropGarment({ id: startId + i, type: "LAB_COAT", contaminated: false, steps: [UP] });
    foldActive(eng);
  }
}
const mult = (id) => { const v = Number(WAGES.shiftPayMult?.[id]); return Number.isFinite(v) ? v : 1; };

test("B4 B: currentGarmentTimer has no perStepMs fallback", () => {
  const src = readFileSync(new URL("../../js/mechanics/gameEngine.js", import.meta.url), "utf8");
  assert.ok(!src.includes("perStepMs"));
});

test("B4 C: widowOnMissedFlicker=false keeps the blackout grace", () => {
  const eng = new GameEngine({ seed: 3, manualThreats: true, manualChute: true });
  eng.selectShift(2);
  eng.startShift();
  eng.threats.shift = { ...eng.shift, threats: { ...eng.shift.threats, widowOnMissedFlicker: false } };
  eng.threats.forceLampFlicker();
  eng.update(RULES.lampFlickerMs);
  eng.drain();
  assert.equal(eng.snapshot().lamp, "BLACKOUT");
  assert.equal(eng.snapshot().widow, "BLACKOUT_GRACE");
  eng.update(eng.shift.threats.blackoutGraceMs - 10);
  assert.equal(eng.snapshot().widow, "BLACKOUT_GRACE");
  eng.update(20);
  assert.equal(eng.snapshot().widow, "STAGE1");
});

test("B4 C: widowOnMissedFlicker=true -> missed flicker blackout starts STAGE1 at once, stages at missedFlickerStageMs", () => {
  const eng = new GameEngine({ seed: 3, manualThreats: true, manualChute: true });
  eng.selectShift(2);
  eng.startShift();
  eng.threats.shift = { ...eng.shift, threats: { ...eng.shift.threats, widowOnMissedFlicker: true } };
  eng.threats.forceLampFlicker();
  eng.update(RULES.lampFlickerMs);
  let evs = eng.drain();
  assert.equal(eng.snapshot().lamp, "BLACKOUT");
  assert.equal(eng.snapshot().widow, "STAGE1");
  assert.ok(evs.some((e) => e.type === "WIDOW_STAGE" && e.stage === 1));
  const stageMs = RULES.missedFlickerStageMs ?? 750;
  eng.update(stageMs - 20);
  assert.equal(eng.snapshot().widow, "STAGE1");
  eng.update(25);
  assert.equal(eng.snapshot().widow, "STAGE2");
  eng.update(stageMs + 5);
  evs = eng.drain();
  assert.ok(evs.some((e) => e.type === "WIDOW_JUMPSCARE"));
  assert.equal(eng.deathCause, "LIGHTS_OUT");
});

test("B4 C: answering the flicker (chain pull during FLICKER) means no blackout, so no skipped grace", () => {
  const eng = new GameEngine({ seed: 3, manualThreats: true, manualChute: true });
  eng.selectShift(2);
  eng.startShift();
  eng.threats.shift = { ...eng.shift, threats: { ...eng.shift.threats, widowOnMissedFlicker: true } };
  eng.threats.forceLampFlicker();
  eng.update(500);
  eng.threats.pullChain();
  eng.update(RULES.lampRelightMs + 10);
  assert.equal(eng.snapshot().lamp, "LIT");
  assert.equal(eng.snapshot().widow, "IDLE");
});

test("B4 D: WAGES.shiftPayMult scales PAY_EARNED (fold + hazard), strike dock unscaled", () => {
  const eng = new GameEngine({ seed: 4, manualThreats: true, manualChute: true });
  eng.selectShift(3);
  eng.startShift();
  eng.dropGarment({ id: 1, type: "STAINED_WORK_SHIRT", contaminated: false, steps: [UP] });
  eng.drain();
  foldActive(eng);
  const fold = eng.drain().find((e) => e.type === "PAY_EARNED");
  assert.equal(fold.amount, Math.round(WAGES.foldPay * mult(3) * 100) / 100);
  eng.dropGarment({ id: 2, type: "HOSPITAL_GOWN", contaminated: true, steps: [UP] });
  eng.swipeDir("DOWN");
  const haz = eng.drain().find((e) => e.type === "PAY_EARNED");
  assert.equal(haz.reason, "HAZARD");
  assert.equal(haz.amount, Math.round(WAGES.hazardPay * mult(3) * 100) / 100);
  eng.swipeDir("DOWN"); eng.swipeDir("DOWN"); eng.swipeDir("DOWN");
  const dock = eng.drain().find((e) => e.type === "PAY_DOCKED");
  if (dock) assert.equal(dock.amount, WAGES.strikeDock);
});

test("B4 D: Graveyard banking off by default key missing keeps pay unbanked", () => {
  if (ENDLESS_OVERTIME.bankEveryItems) return; // key present in merged content
  const eng = new GameEngine({ seed: 5, manualThreats: true, manualChute: true });
  eng.selectShift(6);
  eng.startOvertime();
  foldN(eng, 12);
  assert.ok(!eng.drain().some((e) => e.type === "PAY_BANKED"));
  assert.equal(eng.snapshot().payBanking.enabled, false);
});

test("B4 D: Graveyard banks every ENDLESS_OVERTIME.bankEveryItems processed items; death loses only unbanked", () => {
  const n = Math.floor(Number(ENDLESS_OVERTIME.bankEveryItems ?? 0));
  if (!(n > 0)) return;
  const eng = new GameEngine({ seed: 5, manualThreats: true, manualChute: true });
  eng.selectShift(6);
  eng.startOvertime();
  eng.drain();
  const banked = [];
  for (let i = 0; i < n + 3; i++) {
    eng.dropGarment({ id: i + 1, type: "LAB_COAT", contaminated: false, steps: [UP] });
    foldActive(eng);
    for (const e of eng.drain()) if (e.type === "PAY_BANKED") banked.push(e);
  }
  assert.equal(banked.length, 1);
  const per = Math.round(WAGES.foldPay * mult(6) * 100) / 100;
  assert.equal(banked[0].amount, Math.round(per * n * 100) / 100);
  assert.equal(typeof banked[0].level, "number");
  const pb = eng.snapshot().payBanking;
  assert.equal(pb.banked, banked[0].amount);
  assert.equal(pb.unbanked, Math.round(per * 3 * 100) / 100);
});

test("B4 D/E: pay floater copy templates format raw numbers (no NaN)", () => {
  for (const [k, arg] of [["GARMENT_FOLDED_PAID", 1.2], ["GARMENT_REJECTED_PAID", 0.5], ["STRIKE_DOCKED", 5], ["PAY_BANKED", 12]]) {
    const e = FLOATER_COPY[k];
    if (!e) continue;
    const out = typeof e === "function" ? e(arg) : e;
    assert.ok(!String(out.text).includes("NaN"), k + " -> " + out.text);
  }
  const app = readFileSync(new URL("../../js/app.js", import.meta.url), "utf8");
  assert.ok(!/addFloaterKey\("(GARMENT_FOLDED_PAID|GARMENT_REJECTED_PAID|STRIKE_DOCKED)",\s*money\(/.test(app));
  void money;
});

test("B4 J: final-hour threat uses the WATCHER_STAGE3_WARNING lead before stage 3", () => {
  const eng = new GameEngine({ seed: 1, manualChute: true });
  eng.selectShift(2);
  eng.startShift();
  eng.drain();
  eng.triggerFinalHourThreat();
  let evs = eng.drain();
  const warn = evs.find((e) => e.type === "THREAT" && e.event.type === "WATCHER_STAGE3_WARNING");
  assert.ok(warn, "expected WATCHER_STAGE3_WARNING");
  assert.notEqual(eng.snapshot().watcher, 3);
  eng.update(warn.event.leadMs + 5);
  evs = eng.drain();
  assert.equal(eng.snapshot().watcher, 3);
});

test("B4 K: S1 first lamp flicker is about 30 s (idle timer runs from shift start, clamped to lampStartAfterMs)", () => {
  for (const seed of [1, 2, 3, 1234]) {
    const eng = new GameEngine({ seed, manualChute: true });
    eng.selectShift(1);
    eng.startShift();
    let first = null;
    for (let t = 0; t < 120000 && first === null; t += 50) {
      eng.update(50);
      for (const e of eng.drain()) if (e.type === "THREAT" && e.event.type === "LAMP_FLICKER") first = e.event.t;
    }
    const start = eng.shift.threats.lampStartAfterMs ?? 0;
    if (start >= 30000) assert.ok(first >= 29999 && first <= 34000, `seed ${seed}: first flicker ${first}`);
    else assert.ok(first >= start && first <= 34000, `seed ${seed}: first flicker ${first}`);
  }
});

test("B4: WIDOW_STAGE events carry durationMs (blackoutStageMs, or missedFlickerStageMs after a missed flicker)", () => {
  for (const flag of [false, true]) {
    const eng = new GameEngine({ seed: 3, manualThreats: true, manualChute: true });
    eng.selectShift(2);
    eng.startShift();
    eng.threats.shift = { ...eng.shift, threats: { ...eng.shift.threats, widowOnMissedFlicker: flag } };
    eng.threats.forceLampFlicker();
    eng.update(RULES.lampFlickerMs);
    const stages = [];
    for (let i = 0; i < 400 && eng.state === "SHIFT_ACTIVE"; i++) {
      eng.update(50);
      for (const e of eng.drain()) if (e.type === "WIDOW_STAGE") stages.push(e);
    }
    assert.ok(stages.length >= 2, "expected stage 1 and 2");
    const expected = flag ? (RULES.missedFlickerStageMs ?? 750) : RULES.blackoutStageMs;
    for (const s of stages) assert.equal(s.durationMs, expected);
  }
});

test("B4 H: app credits clear career pay once per run (creditedRunId guard)", () => {
  const app = readFileSync(new URL("../../js/app.js", import.meta.url), "utf8");
  assert.ok(app.includes("creditClearCareerPay(snap, pay.net)"));
  assert.ok(!app.includes("const careerTotal = addCareerPay(pay.net)"));
});
