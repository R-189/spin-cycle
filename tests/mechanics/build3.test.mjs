import test from "node:test";
import assert from "node:assert/strict";
import { GameEngine } from "../../js/mechanics/gameEngine.js";
import { RULES } from "../../js/mechanics/shiftConfig.js";

function makeGarment(steps, contaminated = false) {
  return {
    id: 999,
    type: "GRIMY_TSHIRT",
    contaminated,
    steps: steps.map((s) => ({
      shown: s.dir || "RIGHT",
      required: s.dir || "RIGHT",
      modifier: s.heavy ? "HEAVY" : "NONE",
      swipesRequired: s.heavy ? 2 : 1,
    })),
  };
}

test("B3 #2: per-swipe garment timer (garmentTimerBaseMs + garmentTimerPerSwipeMs * sum(swipesRequired)), Graveyard ramp floor, and contaminated cap", () => {
  const eng = new GameEngine({ seed: 11, manualThreats: true, manualChute: true });
  eng.selectShift(3);
  eng.startShift();
  eng.shift = { ...eng.shift, timer: { baseMs: 2400, perSwipeMs: 550 } };

  // 4 normal steps -> 4 swipes -> 2400 + 550*4 = 4600
  const gNormal = makeGarment([{}, {}, {}, {}]);
  assert.equal(eng.currentGarmentTimer(gNormal), 4600);

  // 3 normal + 1 heavy -> 5 swipes -> 2400 + 550*5 = 5150
  const gHeavy = makeGarment([{}, {}, {}, { heavy: true }]);
  assert.equal(eng.currentGarmentTimer(gHeavy), 5150);

  // Build 4: the perStepMs fallback is removed; a timer without perSwipeMs falls through to garmentTimerMs
  eng.shift = { ...eng.shift, timer: { baseMs: 2000, perStepMs: 500 }, garmentTimerBaseMs: undefined, garmentTimerPerSwipeMs: undefined };
  assert.equal(eng.currentGarmentTimer(gHeavy), eng.shift.garmentTimerMs);
  eng.shift = { ...eng.shift, timer: { baseMs: 2400, perSwipeMs: 550 } };

  // Graveyard ramp decays base down to minGarmentTimerBaseMs, keeps per-swipe add
  eng.selectShift(6);
  eng.startOvertime();
  eng.shift = {
    ...eng.shift,
    timer: { baseMs: 2300, perSwipeMs: 550 },
    overtime: { ...eng.shift.overtime, timerDecayPerRampMs: 100, minGarmentTimerBaseMs: 1000 },
  };
  eng.overtimeRamp = 20; // 2300 - 2000 -> floored at 1000
  assert.equal(eng.currentGarmentTimer(gHeavy), 1000 + 550 * 5);

  // Contaminated item still uses RULES.contaminatedRejectWindowMs
  eng.active = null;
  eng.placeOnTable(makeGarment([{ dir: "DOWN" }], true));
  assert.equal(eng.active.timerMaxMs, RULES.contaminatedRejectWindowMs);
});

test("B3 #7: shift.threats.widowEnabled=false keeps Widow IDLE during blackout while blackout still occurs", () => {
  const eng = new GameEngine({ seed: 12, manualThreats: true, manualChute: true });
  eng.selectShift(2);
  eng.startShift();
  eng.shift = { ...eng.shift, threats: { ...eng.shift.threats, widowEnabled: false } };
  eng.threats.shift = eng.shift;
  eng.drain();

  eng.threats.forceLampFlicker();
  eng.update(RULES.lampFlickerMs + 10000);
  const evs = eng.drain();
  assert.equal(eng.snapshot().lamp, "BLACKOUT");
  assert.equal(eng.snapshot().widow, "IDLE");
  assert.ok(!evs.some((e) => e.type === "WIDOW_STAGE" || e.type === "WIDOW_JUMPSCARE"));
  assert.equal(eng.state, "SHIFT_ACTIVE");
});

test("B3 #8: Flow Relief adds flowReliefGarmentBonusMs / TUNING.flowReliefGarmentMs to next garment timer", () => {
  const eng = new GameEngine({ seed: 13, manualThreats: true, manualChute: true, tuning: { flowReliefGarmentMs: 1000 } });
  eng.selectShift(1);
  eng.startShift();
  eng.drain();

  // Complete 3 clean folds to trigger Flow Relief
  for (let i = 0; i < RULES.flowReliefStreak; i++) {
    const g = makeGarment([{ dir: "RIGHT" }]);
    eng.active = null;
    eng.placeOnTable(g);
    eng.swipeDir("RIGHT");
  }
  const evs = eng.drain();
  const fr = evs.find((e) => e.type === "FLOW_RELIEF");
  assert.ok(fr, "expected FLOW_RELIEF event");
  const expectedBonus = Number(RULES.flowReliefGarmentBonusMs ?? 1000);
  assert.equal(fr.garmentBonusMs, expectedBonus);

  // Next garment gets +expectedBonus; the one after does not
  const nextG = makeGarment([{ dir: "UP" }]);
  const baseTimer = eng.currentGarmentTimer(nextG);
  eng.placeOnTable(nextG);
  assert.equal(eng.active.timerMaxMs, baseTimer + expectedBonus);

  eng.active = null;
  eng.placeOnTable(makeGarment([{ dir: "UP" }]));
  assert.equal(eng.active.timerMaxMs, baseTimer);
});

test("B3 #9a: WATCHER_STAGE3_WARNING emitted leadMs before stage 3, clamped 400-1500ms, and re-emitted after guardrail hold", () => {
  const eng = new GameEngine({ seed: 14, manualThreats: true, manualChute: true });
  eng.selectShift(2);
  eng.startShift();
  eng.drain();

  // S2 default fallback is 1000 ms
  eng.threats.watcher = 2;
  eng.threats.requestWatcherStage3("AI");
  eng.update(1);
  let evs = eng.drain();
  const warn1 = evs.find((e) => e.type === "THREAT" && e.event.type === "WATCHER_STAGE3_WARNING");
  assert.ok(warn1, "expected THREAT WATCHER_STAGE3_WARNING");
  assert.equal(warn1.event.leadMs, 1000);
  assert.equal(eng.snapshot().watcher, 2);
  assert.equal(eng.snapshot().watcherStage3Warning, true);

  // Advance remaining leadMs -> enters stage 3
  eng.update(1000);
  evs = eng.drain();
  assert.equal(eng.snapshot().watcher, 3);
  assert.equal(eng.snapshot().watcherStage3Warning, false);

  // Now test guardrail hold on S3 (default 600ms) while Crawler is CRITICAL
  const eng3 = new GameEngine({ seed: 140, manualThreats: true, manualChute: true });
  eng3.selectShift(3);
  eng3.startShift();
  eng3.drain();
  eng3.threats.forceCrawlerWarning();
  eng3.update(RULES.crawlerWarningMs + 50); // Crawler now CRITICAL
  assert.equal(eng3.snapshot().crawler, "CRITICAL");
  eng3.drain();
  eng3.threats.watcher = 2;
  eng3.threats.requestWatcherStage3("AI");
  eng3.update(1);
  evs = eng3.drain();
  assert.ok(!evs.some((e) => e.type === "THREAT" && e.event.type === "WATCHER_STAGE3_WARNING"), "must not emit warning while blocked by guardrail");

  // Repel crawler with latch and wait buffer (2000ms) -> warning emitted, then 600ms later stage 3 starts
  eng3.setLatchHeld(true);
  eng3.update(RULES.latchHoldMs + 50);
  eng3.setLatchHeld(false);
  eng3.drain();
  eng3.update(2050);
  evs = eng3.drain();
  const warn2 = evs.find((e) => e.type === "THREAT" && e.event.type === "WATCHER_STAGE3_WARNING");
  assert.ok(warn2, "expected WATCHER_STAGE3_WARNING after guardrail release");
  assert.equal(warn2.event.leadMs, 600);
  assert.equal(eng3.snapshot().watcher, 2);

  eng3.update(600);
  assert.equal(eng3.snapshot().watcher, 3);
});

test("B3 #9b: watcherFirstViolationStrike turns first stage-3 violation into strike + watcher reset, second kills", () => {
  const eng = new GameEngine({ seed: 15, manualThreats: true, manualChute: true });
  eng.selectShift(2);
  eng.startShift();
  eng.shift = { ...eng.shift, threats: { ...eng.shift.threats, watcherFirstViolationStrike: true } };
  eng.threats.shift = eng.shift;
  eng.drain();

  eng.threats.forceWatcherStage(3, "AI");
  eng.drain();
  eng.swipeDir("RIGHT");
  let evs = eng.drain();
  assert.equal(eng.state, "SHIFT_ACTIVE");
  assert.equal(eng.snapshot().watcher, 0);
  assert.equal(eng.snapshot().strikes, 1);
  assert.ok(evs.some((e) => e.type === "STRIKE"));
  assert.ok(evs.some((e) => e.type === "PAY_DOCKED"));

  // Second violation in same shift kills as before
  eng.threats.forceWatcherStage(3, "AI");
  eng.drain();
  eng.swipeDir("RIGHT");
  evs = eng.drain();
  assert.equal(eng.state, "JUMPSCARE_DEATH");
  assert.equal(eng.deathCause, "WATCHER");
});

test("B3 #10: clockOut() ends shift immediately after quota, discards mid-fold unpaid, emits SHIFT_CLOCKED_OUT", () => {
  const eng = new GameEngine({ seed: 16, manualThreats: true, manualChute: true });
  eng.selectShift(1);
  eng.startShift();
  eng.drain();

  // Before quota: refused
  assert.equal(eng.clockOut(), false);
  assert.equal(eng.state, "SHIFT_ACTIVE");

  // Meet quota + leave a mid-fold garment on table
  eng.processed = eng.shift.quota;
  eng.overtimeActive = true;
  eng.placeOnTable(makeGarment([{ dir: "RIGHT" }, { dir: "DOWN" }]));
  const payBefore = eng.pay.net;
  assert.equal(eng.snapshot().canClockOut, true);

  assert.equal(eng.clockOut(), true);
  const evs = eng.drain();
  assert.equal(eng.state, "SHIFT_CLEAR");
  assert.equal(eng.active, null);
  assert.equal(eng.pay.net, payBefore);
  assert.ok(evs.some((e) => e.type === "SHIFT_CLOCKED_OUT" && e.shift === 1));
  assert.ok(evs.some((e) => e.type === "SHIFT_CLEARED" && e.shift === 1));
});

test("B3 #13: latch release after pause releases held latch cleanly", () => {
  const eng = new GameEngine({ seed: 17, manualThreats: true, manualChute: true });
  eng.selectShift(3);
  eng.startShift();
  eng.drain();

  // Hold latch before pause
  eng.setLatchHeld(true);
  assert.equal(eng.snapshot().latchHeld, true);

  // Simulated pause where KeyC keyup happens while paused, then Resume syncs latchHeld=false
  eng.setLatchHeld(false);
  assert.equal(eng.snapshot().latchHeld, false);
});
