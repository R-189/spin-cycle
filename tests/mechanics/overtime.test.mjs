import test from "node:test";
import assert from "node:assert/strict";
import { GameEngine } from "../../js/mechanics/gameEngine.js";
import { RULES, TUNING } from "../../js/mechanics/shiftConfig.js";

function foldActive(eng) {
  for (const step of eng.active.garment.steps) {
    for (let i = 0; i < step.swipesRequired; i++) eng.swipeDir(step.required);
  }
}

test("N2: overtime starts once, timer waits for first swipe, timeout drops unpaid without strike, full bin pauses chute", () => {
  const eng = new GameEngine({ seed: 11, manualThreats: true, manualChute: true });
  eng.bootComplete();
  eng.startShift();
  eng.drain();

  let otStarts = 0;
  for (let i = 0; i < 15; i++) {
    eng.dropGarment({ id: i + 1, type: "GRIMY_TSHIRT", contaminated: false, steps: [{ shown: "UP", required: "UP", modifier: "NONE", swipesRequired: 1 }] });
    foldActive(eng);
    for (const e of eng.drain()) if (e.type === "OVERTIME_STARTED") otStarts++;
  }
  assert.equal(otStarts, 1);
  assert.equal(eng.snapshot().overtimeActive, true);

  // Untouched garment in overtime never times out
  eng.dropGarment({ id: 50, type: "GRIMY_TSHIRT", contaminated: false, steps: [{ shown: "UP", required: "UP", modifier: "NONE", swipesRequired: 1 }, { shown: "DOWN", required: "DOWN", modifier: "NONE", swipesRequired: 1 }] });
  eng.drain();
  eng.update(30000);
  assert.ok(eng.active, "untouched garment should remain on table");
  assert.equal(eng.snapshot().strikes, 0);

  // First swipe starts the timer; letting it expire drops it with no strike and no pay
  eng.swipeDir("UP");
  eng.drain();
  eng.update(7000);
  const evs = eng.drain();
  assert.ok(evs.some((e) => e.type === "GARMENT_DROPPED" && e.garmentId === 50));
  assert.equal(eng.snapshot().strikes, 0);
  assert.equal(eng.active, null);

  // Full bin pauses chute without overflow strike
  eng.dropGarment({ id: 60, type: "GRIMY_TSHIRT", contaminated: false, steps: [{ shown: "UP", required: "UP", modifier: "NONE", swipesRequired: 1 }] });
  for (let i = 0; i < RULES.intakeBinCapacity; i++) {
    eng.dropGarment({ id: 61 + i, type: "GRIMY_TSHIRT", contaminated: false, steps: [{ shown: "UP", required: "UP", modifier: "NONE", swipesRequired: 1 }] });
  }
  assert.equal(eng.binCount, RULES.intakeBinCapacity);
  assert.equal(eng.snapshot().chutePausedFull, true);
  eng.drain();
  eng.dropGarment({ id: 99, type: "GRIMY_TSHIRT", contaminated: false, steps: [{ shown: "UP", required: "UP", modifier: "NONE", swipesRequired: 1 }] });
  const overEvs = eng.drain();
  assert.ok(!overEvs.some((e) => e.type === "CHUTE_OVERFLOW" || e.type === "STRIKE"));
  assert.equal(eng.snapshot().strikes, 0);

  // Mid-fold garment at 6:00 AM is discarded unpaid and shift clears
  eng.swipeDir("UP"); // completes id 60 -> +1.80 OT, pulls id 61
  eng.drain();
  const netBeforeSix = eng.snapshot().pay.net;
  eng.update(125000); // push past 150000ms S1 duration
  const endEvs = eng.drain();
  assert.equal(eng.state, "SHIFT_CLEAR");
  assert.ok(endEvs.some((e) => e.type === "SHIFT_CLEARED"));
  assert.equal(eng.snapshot().pay.net, netBeforeSix);
});

test("S1 early drop spawns within emptyTableDropMs when table & bin are empty, and trap tension is gone", () => {
  const eng = new GameEngine({ seed: 3, manualThreats: true, manualChute: false });
  eng.bootComplete();
  eng.startShift();
  eng.drain();

  assert.equal("trapTension" in eng.snapshot(), false);
  foldActive(eng);
  eng.drain();
  assert.equal(eng.active, null);
  assert.equal(eng.binCount, 0);

  eng.update(TUNING.emptyTableDropMs + 20);
  assert.ok(eng.active, "expected early drop within emptyTableDropMs");
  const evs = eng.drain();
  assert.ok(!evs.some((e) => e.type === "TENSION_CHANGED"));
});

test("Graveyard Shift (Endless) has no overtime and emits GRAVEYARD_LEVEL every 10 folds", () => {
  const eng = new GameEngine({ seed: 5, manualThreats: true, manualChute: true });
  eng.selectShift(6);
  eng.startOvertime();
  eng.drain();

  let sawOt = false;
  let sawLevel2 = false;
  for (let i = 0; i < 10; i++) {
    eng.dropGarment({ id: i + 1, type: "LAB_COAT", contaminated: false, steps: [{ shown: "UP", required: "UP", modifier: "NONE", swipesRequired: 1 }] });
    foldActive(eng);
    for (const e of eng.drain()) {
      if (e.type === "OVERTIME_STARTED") sawOt = true;
      if (e.type === "GRAVEYARD_LEVEL" && e.level === 2) sawLevel2 = true;
    }
  }
  assert.equal(sawOt, false);
  assert.equal(sawLevel2, true);
  assert.equal(eng.snapshot().graveyardLevel, 2);
});
