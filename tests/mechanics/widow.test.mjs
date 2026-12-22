import test from "node:test";
import assert from "node:assert/strict";
import { GameEngine } from "../../js/mechanics/gameEngine.js";
import { RULES } from "../../js/mechanics/shiftConfig.js";

// Build 4: these tests cover the grace path, so pin shift.threats.widowOnMissedFlicker off (content may default it on).
function gracePath(eng) {
  eng.threats.shift = { ...eng.threats.shift, threats: { ...eng.threats.shift.threats, widowOnMissedFlicker: false } };
}

import { INCIDENT_CODES } from "../../js/copy.js";

test("N3: Lint Widow blackout grace -> STAGE1 -> STAGE2 -> LIGHTS_OUT death (top-level events)", () => {
  const eng = new GameEngine({ seed: 1, manualThreats: true, manualChute: true });
  eng.selectShift(2);
  eng.startShift();
  gracePath(eng);
  eng.drain();

  eng.threats.forceLampFlicker();
  eng.update(RULES.lampFlickerMs);
  eng.drain();
  assert.equal(eng.snapshot().lamp, "BLACKOUT");
  assert.equal(eng.snapshot().widow, "BLACKOUT_GRACE");

  const grace = eng.shift.threats.blackoutGraceMs;
  eng.update(grace);
  let evs = eng.drain();
  assert.ok(evs.some((e) => e.type === "WIDOW_STAGE" && e.stage === 1), "expected top-level WIDOW_STAGE 1");
  assert.equal(eng.snapshot().widow, "STAGE1");

  eng.update(RULES.blackoutStageMs);
  evs = eng.drain();
  assert.ok(evs.some((e) => e.type === "WIDOW_STAGE" && e.stage === 2), "expected top-level WIDOW_STAGE 2");
  assert.equal(eng.snapshot().widow, "STAGE2");

  eng.update(RULES.blackoutStageMs);
  evs = eng.drain();
  assert.ok(evs.some((e) => e.type === "WIDOW_JUMPSCARE"), "expected top-level WIDOW_JUMPSCARE");
  const death = evs.find((e) => e.type === "DEATH");
  assert.equal(death.cause, "LIGHTS_OUT");
  assert.equal(death.incidentCode, INCIDENT_CODES.LIGHTS_OUT);
  assert.equal(eng.state, "JUMPSCARE_DEATH");
});

test("Widow retreat emits WIDOW_RETREAT only past grace, chain pull still advances Watcher, allowed during Watcher Stage 3", () => {
  const eng = new GameEngine({ seed: 2, manualThreats: true, manualChute: true });
  eng.selectShift(2);
  eng.startShift();
  gracePath(eng);
  eng.drain();

  // Relight during grace -> NO WIDOW_RETREAT, Watcher +1
  eng.threats.forceLampFlicker();
  eng.update(RULES.lampFlickerMs + 500);
  eng.drain();
  assert.equal(eng.snapshot().widow, "BLACKOUT_GRACE");
  eng.pullChain();
  let evs = eng.drain();
  assert.ok(!evs.some((e) => e.type === "WIDOW_RETREAT"));
  assert.equal(eng.snapshot().widow, "IDLE");
  assert.equal(eng.snapshot().watcher, 1);

  // Wait for lamp to finish relighting
  eng.update(RULES.lampRelightMs);
  eng.drain();

  // Blackout -> STAGE1 -> Watcher stage 3 -> relight IS allowed (not freeze violation) and emits WIDOW_RETREAT
  eng.threats.forceLampFlicker();
  eng.update(RULES.lampFlickerMs + eng.shift.threats.blackoutGraceMs);
  eng.drain();
  assert.equal(eng.snapshot().widow, "STAGE1");

  eng.threats.forceWatcherStage(3, "AI");
  eng.drain();
  assert.equal(eng.snapshot().watcher, 3);

  eng.pullChain();
  evs = eng.drain();
  assert.ok(evs.some((e) => e.type === "WIDOW_RETREAT" && e.fromStage === 1));
  assert.ok(!evs.some((e) => e.type === "FREEZE_VIOLATION" || e.type === "DEATH"));
  assert.equal(eng.state, "SHIFT_ACTIVE");
  assert.equal(eng.snapshot().widow, "IDLE");
});

test("Widow ATTACK is gated by canEnterLethal against Watcher Stage 3 + buffer", () => {
  const eng = new GameEngine({ seed: 9, manualThreats: true, manualChute: true });
  eng.selectShift(2);
  eng.startShift();
  gracePath(eng);
  eng.drain();

  eng.threats.forceLampFlicker();
  eng.update(RULES.lampFlickerMs + eng.shift.threats.blackoutGraceMs + RULES.blackoutStageMs);
  eng.drain();
  assert.equal(eng.snapshot().widow, "STAGE2");

  // Put Watcher into Stage 3 right before Widow attack would fire
  eng.threats.forceWatcherStage(3, "AI");
  eng.drain();

  // Advance past blackoutStageMs -> must hold in STAGE2 while Watcher is inspecting
  eng.update(RULES.blackoutStageMs + 100);
  assert.equal(eng.state, "SHIFT_ACTIVE");
  assert.equal(eng.snapshot().widow, "STAGE2");

  // Wait until Watcher finishes + buffer (max 3500ms + 2000ms) -> then Widow attacks
  eng.update(6000);
  assert.equal(eng.state, "JUMPSCARE_DEATH");
  assert.equal(eng.deathCause, "LIGHTS_OUT");
});
