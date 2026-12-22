import test from "node:test";
import assert from "node:assert/strict";
import { GameEngine } from "../../js/mechanics/gameEngine.js";
import { RULES, TUNING } from "../../js/mechanics/shiftConfig.js";
import { INCIDENT_CODES } from "../../js/copy.js";

test("v1.3 regression: heavy RESET_STEP drops first swipe after 800ms with no strike", () => {
  const eng = new GameEngine({ seed: 1, manualThreats: true, manualChute: true });
  eng.selectShift(3);
  eng.startShift();
  eng.dropGarment({
    id: 1, type: "HEAVY_WORK_PANTS", contaminated: false,
    steps: [{ shown: "UP", required: "UP", modifier: "HEAVY", swipesRequired: 2 }],
  });
  eng.drain();

  eng.swipeDir("UP");
  assert.equal(eng.active.stepSwipes, 1);
  eng.update(TUNING.heavyMaxGapMs + 50);
  eng.swipeDir("UP");
  const evs = eng.drain();
  assert.equal(eng.active.stepSwipes, 0);
  assert.equal(eng.snapshot().strikes, 0);
  assert.ok(!evs.some((e) => e.type === "WRONG_SWIPE"));
});

test("v1.3 regression: inert controls emit LATCH_IGNORED / PULL_CHAIN_IGNORED on Shift 1 before 3AM", () => {
  const eng = new GameEngine({ seed: 1, manualThreats: true, manualChute: true });
  eng.bootComplete();
  eng.startShift();
  eng.drain();

  assert.deepEqual(eng.controlStates(), { latch: "DISABLED", chain: "DISABLED" });
  eng.setLatchHeld(true);
  eng.pullChainKey();
  const evs = eng.drain();
  assert.ok(evs.some((e) => e.type === "LATCH_IGNORED" && e.reason === "DISABLED"));
  assert.ok(evs.some((e) => e.type === "THREAT" && e.event.type === "PULL_CHAIN_IGNORED"));
});

test("Flow Relief +8s lamp stabilization still delays lamp flicker", () => {
  const eng = new GameEngine({ seed: 1, manualThreats: true, manualChute: true });
  eng.selectShift(2);
  eng.startShift();
  eng.threats.forceLampFlicker();
  eng.drain();

  for (let i = 0; i < RULES.flowReliefStreak; i++) {
    eng.dropGarment({ id: i + 1, type: "GRIMY_TSHIRT", contaminated: false, steps: [{ shown: "RIGHT", required: "RIGHT", modifier: "NONE", swipesRequired: 1 }] });
    eng.swipeDir("RIGHT");
  }
  const evs = eng.drain();
  const fr = evs.find((e) => e.type === "FLOW_RELIEF");
  assert.ok(fr && fr.lampStabilized && fr.lampDelayMs === RULES.flowReliefLampDelayMs);
  assert.equal(eng.snapshot().lamp, "LIT");
});

test("INCIDENT_CODES mapping covers WATCHER, CHUTE_CRAWLER, QUOTA_MISSED, LIGHTS_OUT, DEFAULT", () => {
  const eng = new GameEngine({ seed: 1, manualThreats: true, manualChute: true });
  assert.equal(eng.resolveIncidentCode("WATCHER"), INCIDENT_CODES.WATCHER);
  assert.equal(eng.resolveIncidentCode("CHUTE_CRAWLER"), INCIDENT_CODES.CHUTE_CRAWLER);
  assert.equal(eng.resolveIncidentCode("QUOTA_MISSED"), INCIDENT_CODES.QUOTA_MISSED);
  assert.equal(eng.resolveIncidentCode("LIGHTS_OUT"), INCIDENT_CODES.LIGHTS_OUT);
  assert.equal(eng.resolveIncidentCode("THREE_STRIKES"), INCIDENT_CODES.DEFAULT);
});
