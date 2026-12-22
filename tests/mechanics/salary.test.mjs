import test from "node:test";
import assert from "node:assert/strict";
import { GameEngine } from "../../js/mechanics/gameEngine.js";
import { WAGES } from "../../js/mechanics/shiftConfig.js";

// Build 4: PAY_EARNED is scaled by WAGES.shiftPayMult[shiftId] (fallback 1). Docks are not scaled.
const shiftMult = (id) => { const v = Number(WAGES.shiftPayMult?.[id]); return Number.isFinite(v) && v >= 0 ? v : 1; };
const cents = (v) => Math.round(v * 100) / 100;

function foldActive(eng) {
  const a = eng.active;
  assert.ok(a, "expected active garment");
  for (const step of a.garment.steps) {
    for (let i = 0; i < step.swipesRequired; i++) {
      eng.swipeDir(step.required);
    }
  }
}

test("N1: perfect Shift 1 (15 folds) nets $18.00", () => {
  const eng = new GameEngine({ seed: 42, manualThreats: true, manualChute: true });
  eng.bootComplete();
  eng.startShift();
  eng.drain();

  const earned = [];
  for (let i = 0; i < 15; i++) {
    eng.dropGarment();
    foldActive(eng);
    for (const e of eng.drain()) {
      if (e.type === "PAY_EARNED") earned.push(e);
    }
  }

  assert.equal(earned.length, 15);
  assert.ok(earned.every((e) => e.reason === "FOLD" && e.amount === WAGES.foldPay));
  const snap = eng.snapshot();
  assert.equal(snap.processed, 15);
  assert.equal(snap.pay.base, 18);
  assert.equal(snap.pay.overtime, 0);
  assert.equal(snap.pay.hazard, 0);
  assert.equal(snap.pay.deductions, 0);
  assert.equal(snap.pay.net, 18);
});

test("Heavy bonus, hazard pay, overtime multiplier, and strike dock floor", () => {
  const eng = new GameEngine({ seed: 7, manualThreats: true, manualChute: true });
  eng.selectShift(4);
  eng.startShift();
  eng.drain();

  // Strike dock when pay is 0 floors net at 0
  eng.dropGarment({ id: 1, type: "CONTAMINATED_RAG", contaminated: true, steps: [] });
  eng.swipeDir("UP"); // fold contaminated -> strike
  let evs = eng.drain();
  const dock = evs.find((e) => e.type === "PAY_DOCKED");
  assert.deepEqual({ amount: dock.amount, reason: dock.reason }, { amount: 5, reason: "STRIKE" });
  assert.equal(eng.snapshot().pay.deductions, 5);
  assert.equal(eng.snapshot().pay.net, 0);

  // Heavy garment fold -> 1.20 + 0.40 = 1.60, reason HEAVY
  eng.dropGarment({
    id: 2, type: "HEAVY_WORK_PANTS", contaminated: false,
    steps: [{ shown: "RIGHT", required: "RIGHT", modifier: "HEAVY", swipesRequired: 2 }],
  });
  foldActive(eng);
  evs = eng.drain();
  const heavyPay = evs.find((e) => e.type === "PAY_EARNED");
  assert.deepEqual({ amount: heavyPay.amount, reason: heavyPay.reason }, { amount: cents(1.6 * shiftMult(4)), reason: "HEAVY" });

  // Hazard reject -> 0.50, reason HAZARD
  eng.dropGarment({ id: 3, type: "HOSPITAL_GOWN", contaminated: true, steps: [] });
  eng.swipeDir("DOWN");
  evs = eng.drain();
  const hazPay = evs.find((e) => e.type === "PAY_EARNED");
  assert.deepEqual({ amount: hazPay.amount, reason: hazPay.reason }, { amount: cents(0.5 * shiftMult(4)), reason: "HAZARD" });

  // Meet quota (28 on S4), then verify overtime fold & heavy overtime fold & overtime hazard
  for (let i = 0; i < 27; i++) {
    eng.dropGarment({ id: 10 + i, type: "STAINED_WORK_SHIRT", contaminated: false, steps: [{ shown: "UP", required: "UP", modifier: "NONE", swipesRequired: 1 }] });
    foldActive(eng);
    eng.drain();
  }
  assert.equal(eng.snapshot().overtimeActive, true);

  // Overtime normal fold: 1.20 * 1.5 = 1.80
  eng.dropGarment({ id: 100, type: "LAB_COAT", contaminated: false, steps: [{ shown: "LEFT", required: "LEFT", modifier: "NONE", swipesRequired: 1 }] });
  foldActive(eng);
  const otFold = eng.drain().find((e) => e.type === "PAY_EARNED");
  assert.deepEqual({ amount: otFold.amount, reason: otFold.reason }, { amount: cents(1.8 * shiftMult(4)), reason: "OVERTIME" });

  // Overtime heavy fold: (1.20 + 0.40) * 1.5 = 2.40
  eng.dropGarment({ id: 101, type: "HEAVY_WORK_PANTS", contaminated: false, steps: [{ shown: "DOWN", required: "DOWN", modifier: "HEAVY", swipesRequired: 2 }] });
  foldActive(eng);
  const otHeavy = eng.drain().find((e) => e.type === "PAY_EARNED");
  assert.deepEqual({ amount: otHeavy.amount, reason: otHeavy.reason }, { amount: cents(2.4 * shiftMult(4)), reason: "OVERTIME" });

  // Overtime hazard reject: 0.50 * 1.5 = 0.75
  eng.dropGarment({ id: 102, type: "BLOOD_SPECKLED_APRON", contaminated: true, steps: [] });
  eng.swipeDir("LEFT");
  const otHaz = eng.drain().find((e) => e.type === "PAY_EARNED");
  assert.deepEqual({ amount: otHaz.amount, reason: otHaz.reason }, { amount: cents(0.75 * shiftMult(4)), reason: "HAZARD" });
});
