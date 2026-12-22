/**
 * SPIN CYCLE — Complete game state machine & simulation engine (v1.4 Night Wages).
 *
 * Pure JS, zero DOM dependencies, deterministic under a seeded RNG, so it runs
 * identically inside Node unit/simulation tests and inside the browser canvas app.
 */

import {
  RULES,
  TUNING,
  WAGES,
  createRng,
  getShiftConfig,
  ENDLESS_OVERTIME,
} from "./shiftConfig.js";
import { INCIDENT_CODES } from "../copy.js";
import { SequenceGenerator } from "./sequenceGenerator.js";
import { ThreatDirector } from "./threatDirector.js";

function roundCents(v) {
  return Math.round(v * 100) / 100;
}

export class GameEngine {
  state = "BOOT_CRT";
  shiftId = 1;
  shift = getShiftConfig(1);
  overtimeUnlocked = false;
  endless = false;

  strikes = 0;
  processed = 0;
  streak = 0;
  active = null;
  bin = [];
  deathCause = null;
  incidentCode = null;
  lastStrikeReason = null;
  finalHourActive = false;
  finalHourThreatTriggered = false;
  overtimeActive = false;
  chutePausedFull = false;
  pay = emptyPay();

  threats;
  swipe;
  gen;
  rng;
  events = [];
  t = 0;
  shiftElapsedMs = 0;
  chuteTimer = 0;
  chutePauseMs = 0;
  foldLockMs = 0;
  watcherGraceMs = 0;
  nextGarmentBonusMs = 0;
  watcherFirstViolationUsed = false;
  deliveredFoldables = 0;
  stats = emptyStats();
  tuning;
  manualThreats;
  manualChute;
  seed;
  overtimeRamp = 0;
  endlessProcessed = 0;
  static runCounter = 0;
  runId = 0; // Build 4 (H): unique per shift run, used to credit career pay once per run
  // Build 4 Graveyard banking: pay already moved to career, and the ledger net at the last bank.
  payBanked = 0;
  netAtLastBank = 0;
  bankCount = 0;
  lastBankCheckProcessed = 0;

  constructor(opts = {}) {
    this.seed = opts.seed ?? 1;
    this.rng = createRng(this.seed);
    this.tuning = { ...TUNING, ...(opts.tuning ?? {}) };
    this.swipe = opts.swipeEngine ?? null;
    if (this.swipe) this.swipe.getControlState = () => this.controlStates();
    this.manualThreats = opts.manualThreats ?? false;
    this.manualChute = opts.manualChute ?? false;
    this.threats = new ThreatDirector(this.shift, { seed: this.seed ^ 0x9e3779b9, manual: this.manualThreats });
    this.gen = new SequenceGenerator(this.shift, { seed: this.seed ^ 0x85ebca6b });
  }

  get now() {
    return this.t;
  }
  get shiftStats() {
    return { ...this.stats, pay: { ...this.pay } };
  }
  get binCount() {
    return this.bin.length;
  }
  /** Garment timer drain multiplier (Watcher inspection pauses it at 0%). */
  get timerScale() {
    return this.threats.watcherStage3Active || this.watcherGraceMs > 1e-9 ? RULES.watcherInspectionTimerScale : 1;
  }

  drain() {
    const e = this.events;
    this.events = [];
    return e;
  }

  // ---- Top-level transitions -------------------------------------------------

  go(to) {
    const from = this.state;
    if (from === to) return;
    this.state = to;
    this.events.push({ type: "STATE_CHANGED", from, to, t: this.t });
  }

  /** Select a specific shift (1–5, or 6 for Graveyard Shift) from BOOT_CRT or RETRY_OR_MENU. */
  selectShift(id) {
    if (this.state !== "BOOT_CRT" && this.state !== "RETRY_OR_MENU") return;
    if (id === 6) {
      this.shiftId = 6;
      this.endless = true;
      this.overtimeUnlocked = true;
      this.go("ENDLESS_OVERTIME");
      return;
    }
    this.shiftId = Math.max(1, Math.min(5, Math.floor(id)));
    this.endless = false;
    this.go("SHIFT_BRIEFING");
  }

  /** BOOT_CRT finished its power-on animation (or player tapped). */
  bootComplete() {
    if (this.state !== "BOOT_CRT") return;
    this.shiftId = 1;
    this.endless = false;
    this.go("SHIFT_BRIEFING");
  }

  /** Player dismissed the Saw-style rule card. */
  startShift() {
    if (this.state !== "SHIFT_BRIEFING") return;
    this.beginShift(this.shiftId);
    this.go("SHIFT_ACTIVE");
    if (!this.manualChute) this.dropGarment(); // first garment drops as the shift begins
  }

  /** SHIFT_CLEAR → next shift briefing, or Graveyard Shift / menu after Shift 5. */
  continueFromClear(choice = "NEXT") {
    if (this.state !== "SHIFT_CLEAR") return;
    if (choice === "MENU") return this.go("RETRY_OR_MENU");
    if (choice === "OVERTIME") {
      if (!this.overtimeUnlocked) return;
      this.shiftId = 6;
      this.endless = true;
      return this.go("ENDLESS_OVERTIME");
    }
    if (this.shiftId >= 5) {
      if (this.overtimeUnlocked) {
        this.shiftId = 6;
        this.endless = true;
        return this.go("ENDLESS_OVERTIME");
      }
      return this.go("RETRY_OR_MENU");
    }
    this.shiftId += 1;
    this.go("SHIFT_BRIEFING");
  }

  /** ENDLESS_OVERTIME (Graveyard Shift) runs SHIFT_ACTIVE rules with no quota. */
  startOvertime() {
    if (this.state !== "ENDLESS_OVERTIME") return;
    this.beginShift(6);
    this.go("SHIFT_ACTIVE");
    if (!this.manualChute) this.dropGarment();
  }

  /** Jumpscare animation finished. */
  jumpscareComplete() {
    if (this.state !== "JUMPSCARE_DEATH") return;
    this.go("RETRY_OR_MENU");
  }

  /** Build 3: voluntary CLOCK OUT once quota is met on S1–5. */
  clockOut() {
    if (this.state !== "SHIFT_ACTIVE" || this.endless || this.processed < this.shift.quota) {
      return false;
    }
    this.active = null;
    this.events.push({ type: "SHIFT_CLOCKED_OUT", shift: this.shift.id, t: this.t });
    this.stats.elapsedMs = this.shiftElapsedMs;
    this.events.push({ type: "SHIFT_CLEARED", shift: this.shift.id, stats: { ...this.stats }, pay: { ...this.pay }, t: this.t });
    this.go("SHIFT_CLEAR");
    return true;
  }

  retry() {
    if (this.state !== "RETRY_OR_MENU") return;
    this.go("SHIFT_BRIEFING");
  }

  /** v1.2 Instant Retry: jump straight back to 12:00 AM SHIFT_ACTIVE (<0.8 s, skips Intake Card & Test Fold). */
  instantRetry() {
    if (this.state !== "RETRY_OR_MENU" && this.state !== "JUMPSCARE_DEATH") return;
    this.beginShift(this.shiftId);
    this.go("SHIFT_ACTIVE");
    if (!this.manualChute) this.dropGarment();
  }

  /** v1.3 pause menu: restart the current shift from 12:00 AM. */
  restartShift() {
    if (this.state !== "SHIFT_ACTIVE") return;
    this.beginShift(this.shiftId);
    if (!this.manualChute) this.dropGarment();
  }

  toMenu() {
    if (this.state !== "RETRY_OR_MENU") return;
    this.shiftId = 1;
    this.endless = false;
    this.go("BOOT_CRT");
  }

  beginShift(id) {
    this.shift = getShiftConfig(id);
    this.rng = createRng(this.seed + id * 7919);
    this.gen = new SequenceGenerator(this.shift, { rng: this.rng });
    this.threats = new ThreatDirector(this.shift, {
      seed: (this.seed + id * 104729) >>> 0,
      manual: this.manualThreats,
    });
    this.strikes = 0;
    this.processed = 0;
    this.streak = 0;
    this.active = null;
    this.bin = [];
    this.deathCause = null;
    this.incidentCode = null;
    this.lastStrikeReason = null;
    this.finalHourActive = false;
    this.finalHourThreatTriggered = false;
    this.overtimeActive = false;
    this.chutePausedFull = false;
    this.pay = emptyPay();
    this.shiftElapsedMs = 0;
    this.chuteTimer = this.shift.chuteIntervalMs;
    this.chutePauseMs = 0;
    this.foldLockMs = 0;
    this.watcherGraceMs = 0;
    this.nextGarmentBonusMs = 0;
    this.watcherFirstViolationUsed = false;
    this.deliveredFoldables = 0;
    this.overtimeRamp = 0;
    this.endlessProcessed = 0;
    this.payBanked = 0;
    this.netAtLastBank = 0;
    this.bankCount = 0;
    this.lastBankCheckProcessed = 0;
    this.stats = emptyStats();
    this.swipe?.reset();
    this.runId = ++GameEngine.runCounter;
  }

  // ---- Simulation ------------------------------------------------------------

  update(dtMs) {
    this.t += dtMs;
    if (this.state !== "SHIFT_ACTIVE") return;
    let remaining = dtMs;
    // Small fixed sub-steps keep timer/threat interactions stable.
    const STEP = 5;
    while (remaining > 1e-9 && this.state === "SHIFT_ACTIVE") {
      const step = Math.min(STEP, remaining);
      remaining -= step;
      this.simStep(step);
    }
    this.pumpSwipe();
  }

  simStep(dt) {
    this.shiftElapsedMs += dt;
    this.stats.elapsedMs = this.shiftElapsedMs;

    if (this.foldLockMs > 0) {
      this.foldLockMs -= dt;
      if (this.foldLockMs <= 1e-9) {
        this.foldLockMs = 0;
        this.swipe?.setInputLocked(false, this.t);
      }
    }

    if (this.watcherGraceMs > 0) {
      this.watcherGraceMs = Math.max(0, this.watcherGraceMs - dt);
    }

    this.chutePausedFull = this.bin.length >= RULES.intakeBinCapacity;

    // v1.1 Queue-gated chute drops + v1.4 overtime uncapped + empty-table early drop
    if (!this.manualChute) {
      const underCap = this.endless || this.overtimeActive || this.deliveredFoldables < this.shift.deliveredCap;
      if (this.chutePauseMs > 0) {
        this.chutePauseMs -= dt;
      } else {
        // v1.4 S1 early drop: when table AND bin are both empty, drop after at most emptyTableDropMs.
        if (!this.active && this.bin.length === 0 && underCap && !this.threats.watcherStage3Active) {
          this.chuteTimer = Math.min(this.chuteTimer, this.tuning.emptyTableDropMs);
        }
        this.chuteTimer -= dt;
        if (this.chuteTimer <= 1e-9) {
          const queueOpen = this.bin.length < RULES.intakeHoldThreshold;
          if (underCap && queueOpen && !this.chutePausedFull && !this.threats.watcherStage3Active) {
            this.dropGarment();
          }
          this.chuteTimer += this.currentChuteInterval();
        }
      }
    }

    // Threats
    this.threats.update(dt);
    this.collectThreatEvents();
    if (this.state !== "SHIFT_ACTIVE") return;

    // Garment timer
    if (this.active) {
      this.active.onTableMs += dt;
      // v1.4 Overtime: untouched garments never time out; timer starts on first swipe.
      const timerActive = !this.overtimeActive || this.active.started;
      if (timerActive) {
        this.active.timerMs -= dt * this.timerScale;
        if (this.active.timerMs <= 1e-9) {
          this.handleGarmentTimeout();
        }
      }
    }

    // v1.2 5:00 AM Final-Hour Sprint & guaranteed climactic threat check
    if (!this.endless && this.state === "SHIFT_ACTIVE") {
      const dur = this.shift.shiftDurationMs;
      if (!this.finalHourActive && this.shiftElapsedMs >= dur * (5 / 6) - 1e-9) {
        this.finalHourActive = true;
        this.events.push({ type: "FINAL_HOUR_SPRINT", t: this.t });
      }
      if (!this.manualThreats && this.finalHourActive && !this.finalHourThreatTriggered) {
        const remainingToSix = dur - this.shiftElapsedMs;
        if (this.shiftElapsedMs >= dur * (5.25 / 6) && remainingToSix >= RULES.finalHourMinRemainingMs) {
          this.triggerFinalHourThreat();
        }
      }
    }

    // v1.1 Shift End Condition: full clock to 6:00 AM
    if (!this.endless && this.state === "SHIFT_ACTIVE" && this.shiftElapsedMs >= this.shift.shiftDurationMs - 1e-9) {
      this.finishShiftAtSixAm();
    }
  }

  handleGarmentTimeout() {
    const g = this.active;
    if (!g) return;
    this.active = null;
    g.hadError = true;
    this.streak = 0;
    if (this.overtimeActive && !this.endless) {
      // v1.4 Overtime: timed-out started garment is DROPPED (no pay, no strike).
      this.events.push({ type: "GARMENT_DROPPED", garmentId: g.garment.id, t: this.t });
    } else if (g.garment.contaminated && !this.tuning.contaminatedTimeoutStrike) {
      this.events.push({ type: "JUICE", cue: "CRT_GLITCH", intensity: 0.5, t: this.t });
    } else {
      this.addStrike(g.garment.contaminated ? "CONTAMINATED_TIMEOUT" : "GARMENT_TIMEOUT");
    }
    this.pullNextFromBin();
  }

  currentChuteInterval() {
    let interval = this.shift.chuteIntervalMs;
    const ot = this.shift.overtime;
    if (ot) interval = Math.max(ot.minChuteIntervalMs, interval - this.overtimeRamp * ot.chuteDecayPerRampMs);
    return interval;
  }

  currentGarmentTimer(garment = null) {
    const steps = garment && Array.isArray(garment.steps) ? garment.steps : [];
    const totalSwipes = steps.reduce((acc, s) => acc + (s.swipesRequired || 1), 0);
    const ot = this.shift.overtime;
    const tCfg = this.shift.timer;
    if (tCfg && typeof tCfg.baseMs === "number" && typeof tCfg.perSwipeMs === "number") {
      let base = tCfg.baseMs;
      if (ot) {
        const minBase = typeof ot.minGarmentTimerBaseMs === "number" ? ot.minGarmentTimerBaseMs : 1000;
        base = Math.max(minBase, base - this.overtimeRamp * (ot.timerDecayPerRampMs || 0));
      }
      return base + tCfg.perSwipeMs * totalSwipes;
    }
    if (typeof this.shift.garmentTimerBaseMs === "number" && typeof this.shift.garmentTimerPerSwipeMs === "number") {
      let base = this.shift.garmentTimerBaseMs;
      if (ot) {
        const minBase = typeof ot.minGarmentTimerBaseMs === "number" ? ot.minGarmentTimerBaseMs : 1000;
        base = Math.max(minBase, base - this.overtimeRamp * (ot.timerDecayPerRampMs || 0));
      }
      return base + this.shift.garmentTimerPerSwipeMs * totalSwipes;
    }
    let timer = this.shift.garmentTimerMs;
    if (ot) timer = Math.max(ot.minGarmentTimerMs, timer - this.overtimeRamp * ot.timerDecayPerRampMs);
    return timer;
  }

  /** Spawn the next garment from the chute (also callable by tests). */
  dropGarment(garment) {
    if (this.state !== "SHIFT_ACTIVE") return;
    if (this.active && this.bin.length >= RULES.intakeBinCapacity) {
      // v1.4: Full bin pauses the chute (no overflow strike).
      this.chutePausedFull = true;
      return;
    }
    const g = garment ?? this.gen.nextGarment();
    if (!g.contaminated) this.deliveredFoldables++;
    if (!this.active) {
      this.events.push({ type: "GARMENT_SPAWNED", garment: g, to: "TABLE", binCount: this.bin.length, t: this.t });
      this.placeOnTable(g);
      return;
    }
    this.bin.push(g);
    this.chutePausedFull = this.bin.length >= RULES.intakeBinCapacity;
    this.events.push({ type: "GARMENT_SPAWNED", garment: g, to: "BIN", binCount: this.bin.length, t: this.t });
  }

  placeOnTable(g) {
    let timer = g.contaminated
      ? Math.min(RULES.contaminatedRejectWindowMs, this.shift.garmentTimerMs)
      : this.currentGarmentTimer(g);
    if (!g.contaminated && this.nextGarmentBonusMs > 0) {
      timer += this.nextGarmentBonusMs;
      this.nextGarmentBonusMs = 0;
    }
    this.active = {
      garment: g,
      stepIndex: 0,
      stepSwipes: 0,
      lastHeavySwipeT: -Infinity,
      timerMs: timer,
      timerMaxMs: timer,
      wrongSwipes: 0,
      hadError: false,
      onTableMs: 0,
      started: false,
    };
    this.events.push({ type: "GARMENT_ON_TABLE", garment: g, timerMs: timer, t: this.t });
  }

  pullNextFromBin() {
    if (this.active || this.state !== "SHIFT_ACTIVE") return;
    const next = this.bin.shift();
    this.chutePausedFull = this.bin.length >= RULES.intakeBinCapacity;
    if (next) this.placeOnTable(next);
  }

  // ---- Input -----------------------------------------------------------------

  /** Pull queued SwipeEngine events into the simulation. */
  pumpSwipe() {
    if (!this.swipe) return;
    for (const e of this.swipe.drain()) this.handleInput(e);
  }

  handleInput(e) {
    this.events.push({ type: "INPUT", event: e, t: this.t });
    if (this.state !== "SHIFT_ACTIVE") return;
    if (this.handleControlEvent(e)) {
      this.collectThreatEvents();
      return;
    }
    switch (e.type) {
      case "SWIPE":
        this.swipeDir(e.direction);
        break;
      case "THREAT_TAP":
        if (e.control === "LAMP_CHAIN") this.pullChain();
        break;
      case "LATCH_HOLD_START":
        if (this.threats.latchControlState === "DISABLED") {
          this.events.push({ type: "LATCH_IGNORED", reason: "DISABLED", t: this.t });
          break;
        }
        this.threats.setLatchHeld(true);
        break;
      case "LATCH_HOLD_END":
        if (!this.swipe?.latchHeld) this.threats.setLatchHeld(false);
        break;
      case "PAD_TOUCH_DOWN":
        // Watcher freeze = hands off the Swipe Pad. A touch resting on the pad breaks the freeze.
        if (this.threats.watcherStage3Active) this.freezeViolation("HANDS_ON_PAD");
        break;
      default:
        break;
    }
    this.collectThreatEvents();
  }

  pullChain() {
    if (this.state !== "SHIFT_ACTIVE") return;
    this.threats.pullChain();
    this.collectThreatEvents();
  }

  /** v1.3 control states: { latch, chain } each "DISABLED" | "IDLE" | "LIVE". */
  controlStates() {
    if (this.state !== "SHIFT_ACTIVE") return { latch: "DISABLED", chain: "DISABLED" };
    return { latch: this.threats.latchControlState, chain: this.threats.chainControlState };
  }

  /** v1.3: route a swipe-engine / app control event. Returns true if handled here. */
  handleControlEvent(e) {
    const cs = this.controlStates();
    switch (e.type) {
      case "CHAIN_PULL_THRESHOLD":
        // Drag passed the threshold. Pull only if the chain is live (lamp FLICKER/BLACKOUT).
        this.events.push({ type: "CHAIN_PULL_THRESHOLD", progress: e.progress ?? 0, t: this.t });
        if (cs.chain === "LIVE") this.threats.pullChain();
        else this.events.push({ type: "THREAT", event: { type: "PULL_CHAIN_IGNORED", t: this.t, reason: cs.chain }, t: this.t });
        return true;
      case "CHAIN_DRAG_PROGRESS":
      case "CHAIN_PULL_CANCELLED":
        this.events.push({ type: e.type, progress: e.progress ?? 0, t: this.t });
        return true;
      case "PULL_CHAIN_IGNORED":
        this.events.push({ type: "THREAT", event: { type: "PULL_CHAIN_IGNORED", t: this.t, reason: e.reason ?? cs.chain }, t: this.t });
        return true;
      case "LATCH_IGNORED":
        this.events.push({ type: "LATCH_IGNORED", reason: e.reason ?? cs.latch, t: this.t });
        return true;
      default:
        return false;
    }
  }

  setLatchHeld(held) {
    if (this.state !== "SHIFT_ACTIVE") return;
    if (held && this.threats.latchControlState === "DISABLED") {
      this.events.push({ type: "LATCH_IGNORED", reason: "DISABLED", t: this.t });
      return;
    }
    this.threats.setLatchHeld(held);
  }

  /** v1.3 keyboard L: instant pull, but inert (DISABLED) chain only emits PULL_CHAIN_IGNORED. */
  pullChainKey() {
    if (this.state !== "SHIFT_ACTIVE") return;
    if (this.threats.chainControlState === "DISABLED") {
      this.events.push({ type: "THREAT", event: { type: "PULL_CHAIN_IGNORED", t: this.t, reason: "DISABLED" }, t: this.t });
      return;
    }
    this.pullChain();
  }

  /** Reject action from an optional Reject pedal (spec lists it as an alternative). */
  rejectPedal() {
    if (this.state !== "SHIFT_ACTIVE" || !this.active) return;
    if (this.threats.watcherStage3Active) return this.freezeViolation("SWIPE");
    if (this.active.garment.contaminated) this.rejectContaminated();
  }

  swipeDir(dir) {
    if (this.state !== "SHIFT_ACTIVE") return;

    // Watcher Stage 3: any swipe = instant jumpscare (spec / Derek brief).
    if (this.threats.watcherStage3Active) return this.freezeViolation("SWIPE");

    const a = this.active;
    if (!a) return; // nothing on the table; swipe ignored

    // v1.4 Overtime: first swipe on an active garment starts its timer.
    a.started = true;

    if (a.garment.contaminated) {
      // Reject = DOWN-OFF-TABLE or off-left (spec). Anything else is a fold attempt.
      if (dir === "DOWN" || dir === "LEFT") this.rejectContaminated();
      else this.foldContaminated();
      return;
    }

    const step = a.garment.steps[a.stepIndex];
    if (!step) return;

    if (dir === step.required) {
      if (step.swipesRequired === 2 && a.stepSwipes === 1) {
        const gap = this.t - a.lastHeavySwipeT;
        if (gap < this.tuning.heavyMinGapMs || gap > this.tuning.heavyMaxGapMs) {
          if (this.tuning.heavyWindowMiss === "IGNORE") return;
          if (this.tuning.heavyWindowMiss === "RESET_STEP") {
            // v1.3: missed heavy window drops the first swipe only; no penalty, no wrong swipe.
            a.stepSwipes = 0;
            return;
          }
          return this.wrongSwipe(dir, step.required);
        }
      }
      a.stepSwipes++;
      a.lastHeavySwipeT = this.t;
      this.events.push({ type: "HAPTIC", pattern: "FOLD_SNAP", t: this.t });
      this.events.push({ type: "JUICE", cue: "CLOTH_FOLEY", intensity: Math.min(1, 0.5 + 0.05 * this.streak), t: this.t });
      this.events.push({
        type: "FOLD_STEP_OK", garmentId: a.garment.id, stepIndex: a.stepIndex,
        swipesDone: a.stepSwipes, swipesRequired: step.swipesRequired, pitchStep: a.stepIndex, t: this.t,
      });
      if (a.stepSwipes < step.swipesRequired) return; // Heavy: needs the second swipe
      this.events.push({ type: "JUICE", cue: "ARROW_ADVANCE", intensity: 1, t: this.t });
      a.stepIndex++;
      a.stepSwipes = 0;
      this.lockFoldInput();
      if (a.stepIndex >= a.garment.steps.length) this.completeGarment(false);
      return;
    }
    this.wrongSwipe(dir, step.required);
  }

  lockFoldInput() {
    if (!this.swipe || this.tuning.foldAnimMs <= 0) return;
    this.foldLockMs = this.tuning.foldAnimMs;
    this.swipe.setInputLocked(true, this.t);
  }

  wrongSwipe(got, expected) {
    const a = this.active;
    a.wrongSwipes++;
    a.hadError = true;
    this.streak = 0;
    this.stats.wrongSwipes++;
    const reset = this.shift.wrongSwipeReset;
    if (reset === "FULL_GARMENT") {
      a.stepIndex = 0;
      a.stepSwipes = 0;
    } else {
      a.stepSwipes = 0; // current step restarts (Heavy partial progress lost)
    }
    this.events.push({ type: "WRONG_SWIPE", garmentId: a.garment.id, expected, got, wrongOnGarment: a.wrongSwipes, reset, t: this.t });
    this.events.push({ type: "JUICE", cue: "RED_FLASH", intensity: 1, t: this.t });
    this.events.push({ type: "JUICE", cue: "SCREEN_SHAKE", intensity: 0.8, t: this.t });
    this.events.push({ type: "JUICE", cue: "ARROW_RESET", intensity: 1, t: this.t });
    this.events.push({ type: "HAPTIC", pattern: "ERROR_DOUBLE_BUZZ", t: this.t });

    a.timerMs -= RULES.wrongSwipeTimerPenaltyMs;

    if (a.wrongSwipes > 0 && a.wrongSwipes % RULES.wrongSwipesPerStrike === 0) {
      this.addStrike("THREE_WRONG_SWIPES");
      if (this.state !== "SHIFT_ACTIVE") return;
    }
    if (this.active && this.active.timerMs <= 1e-9) {
      this.handleGarmentTimeout();
    }
  }

  foldContaminated() {
    const a = this.active;
    this.active = null;
    this.streak = 0;
    this.events.push({ type: "JUICE", cue: "RED_FLASH", intensity: 1, t: this.t });
    this.events.push({ type: "HAPTIC", pattern: "ERROR_DOUBLE_BUZZ", t: this.t });
    this.addStrike("CONTAMINATED_FOLDED");
    this.pullNextFromBin();
    void a;
  }

  recomputeNetPay() {
    this.pay.net = Math.max(
      WAGES.netFloor,
      roundCents(this.pay.base + this.pay.overtime + this.pay.hazard - this.pay.deductions)
    );
  }

  rejectContaminated() {
    const a = this.active;
    this.active = null;
    this.stats.rejected++;
    this.events.push({ type: "HAPTIC", pattern: "REJECT_FLING", t: this.t });
    if (this.tuning.contaminatedRejectCountsForQuota) this.processed++;
    this.events.push({ type: "GARMENT_REJECTED", garmentId: a.garment.id, processed: this.processed, t: this.t });

    // v1.4 Night Wages: hazard pay (×overtimeMult after quota on story shifts)
    const mult = !this.endless && this.overtimeActive ? WAGES.overtimeMult : 1;
    const amount = roundCents(WAGES.hazardPay * mult * this.shiftPayMult());
    this.pay.hazard = roundCents(this.pay.hazard + amount);
    this.recomputeNetPay();
    this.events.push({ type: "PAY_EARNED", amount, reason: "HAZARD", t: this.t });

    this.registerCleanGarment(!a.hadError);
    this.pullNextFromBin();
  }

  completeGarment(rejected) {
    const a = this.active;
    this.active = null;
    const wasOvertime = !this.endless && this.overtimeActive;
    const isHeavy = a.garment.steps.some((s) => s.modifier === "HEAVY");

    this.processed++;
    this.stats.folded++;
    this.events.push({ type: "HAPTIC", pattern: "STACK_THUD", t: this.t });
    this.events.push({ type: "GARMENT_FOLDED", garmentId: a.garment.id, processed: this.processed, quota: this.shift.quota, t: this.t });

    // v1.4 Night Wages: fold pay + heavy bonus, ×overtimeMult after quota
    const baseFold = WAGES.foldPay + (isHeavy ? WAGES.heavyBonus : 0);
    const amount = roundCents(baseFold * (wasOvertime ? WAGES.overtimeMult : 1) * this.shiftPayMult());
    const reason = wasOvertime ? "OVERTIME" : isHeavy ? "HEAVY" : "FOLD";
    if (wasOvertime) this.pay.overtime = roundCents(this.pay.overtime + amount);
    else this.pay.base = roundCents(this.pay.base + amount);
    this.recomputeNetPay();
    this.events.push({ type: "PAY_EARNED", amount, reason, t: this.t });

    // v1.4 Overtime trigger: fires once when story shift quota is met
    if (!this.endless && !this.overtimeActive && this.processed >= this.shift.quota) {
      this.overtimeActive = true;
      this.threats.setPostQuotaScale(this.tuning.postQuotaThreatScale);
      this.events.push({ type: "OVERTIME_STARTED", shift: this.shiftId, t: this.t });
    }

    this.registerCleanGarment(!a.hadError);
    void rejected;
    this.pullNextFromBin();
  }

  registerCleanGarment(clean) {
    if (this.shift.overtime) {
      this.endlessProcessed++;
      const nextRamp = Math.floor(this.endlessProcessed / this.shift.overtime.rampEveryGarments);
      if (nextRamp > this.overtimeRamp) {
        this.overtimeRamp = nextRamp;
        this.events.push({ type: "GRAVEYARD_LEVEL", level: this.overtimeRamp + 1, t: this.t });
      }
    }
    this.maybeBankGraveyardPay();
    this.stats.processed = this.processed;
    if (!clean) {
      this.streak = 0;
      return;
    }
    this.streak++;
    this.stats.maxStreak = Math.max(this.stats.maxStreak, this.streak);
    if (this.streak % RULES.flowReliefStreak === 0) {
      this.chutePauseMs += RULES.flowReliefChutePauseMs;
      this.stats.flowReliefs++;
      const lampRes = this.threats.stabilizeLamp(RULES.flowReliefLampDelayMs);
      const garmentBonusMs = Number(RULES.flowReliefGarmentBonusMs ?? this.tuning.flowReliefGarmentMs) || 0;
      if (garmentBonusMs > 0) this.nextGarmentBonusMs += garmentBonusMs;
      this.events.push({
        type: "FLOW_RELIEF",
        streak: this.streak,
        chutePauseMs: RULES.flowReliefChutePauseMs,
        lampStabilized: lampRes.stabilized,
        lampDelayMs: lampRes.delayMs,
        garmentBonusMs,
        t: this.t,
      });
    }
  }

  /** ENDLESS_OVERTIME.bankEveryItems (fallback 0 = off: Build 3 behaviour, Graveyard pay is never banked and all is lost on death). */
  bankEveryItems() {
    const raw = ENDLESS_OVERTIME?.bankEveryItems ?? 0;
    const n = Math.floor(Number(raw));
    return Number.isFinite(n) && n > 0 ? n : 0;
  }

  /** Pay earned since the last bank (0 when banking is off: nothing is banked, all is lost on death). */
  unbankedPay() {
    if (!this.endless || this.bankEveryItems() === 0) return 0;
    return Math.max(0, roundCents(this.pay.net - this.netAtLastBank));
  }

  maybeBankGraveyardPay() {
    if (!this.endless) return;
    const n = this.bankEveryItems();
    if (this.processed === this.lastBankCheckProcessed) return; // rejects that don't count as processed
    this.lastBankCheckProcessed = this.processed;
    if (n === 0 || this.processed === 0 || this.processed % n !== 0) return;
    const amount = this.unbankedPay();
    this.netAtLastBank = this.pay.net;
    this.bankCount++;
    if (amount <= 0) return;
    this.payBanked = roundCents(this.payBanked + amount);
    this.events.push({
      type: "PAY_BANKED",
      amount,
      level: this.overtimeRamp + 1,
      items: this.processed,
      banked: this.payBanked,
      t: this.t,
    });
  }

  /** Build 4: WAGES.shiftPayMult[shiftId] (6 = Graveyard), fallback 1. Applied to PAY_EARNED only; strike docks are not scaled. */
  shiftPayMult() {
    const v = Number(WAGES.shiftPayMult?.[this.shiftId]);
    return Number.isFinite(v) && v >= 0 ? v : 1;
  }

  finishShiftAtSixAm() {
    if (this.state !== "SHIFT_ACTIVE") return;
    if (this.processed >= this.shift.quota) {
      // v1.4: any mid-fold garment at 6:00 AM is discarded unpaid.
      this.active = null;
      this.stats.strikes = this.strikes;
      this.stats.guardrailDelays = this.threats.guardrailLog.length;
      if (this.shiftId === 5 && !this.overtimeUnlocked) {
        this.overtimeUnlocked = true;
        this.events.push({ type: "OVERTIME_UNLOCKED", t: this.t });
      }
      this.events.push({ type: "SHIFT_CLEARED", shiftId: this.shiftId, stats: { ...this.stats }, pay: { ...this.pay }, t: this.t });
      this.events.push({ type: "JUICE", cue: "CRT_GLITCH", intensity: 0.3, t: this.t });
      this.go("SHIFT_CLEAR");
      return;
    }
    this.die("QUOTA_MISSED");
  }

  freezeViolation(reason) {
    this.events.push({ type: "FREEZE_VIOLATION", t: this.t, reason });
    if (this.shift.threats.watcherFirstViolationStrike && !this.watcherFirstViolationUsed) {
      this.watcherFirstViolationUsed = true;
      this.threats.resetWatcher("VIOLATION_STRIKE");
      this.collectThreatEvents();
      this.addStrike("WATCHER_FREEZE_VIOLATION");
      return;
    }
    this.threats.notifySwipeDuringInspection();
    if (this.tuning.watcherSwipeDuringStage3 === "HEAVY_STRIKE") {
      this.addStrike("WATCHER_HEAVY_STRIKE");
      this.addStrike("WATCHER_HEAVY_STRIKE");
      return;
    }
    this.die("WATCHER");
  }

  addStrike(reason) {
    if (this.state !== "SHIFT_ACTIVE") return;
    this.lastStrikeReason = reason;
    this.strikes++;
    this.stats.strikes = this.strikes;
    this.streak = 0;

    // v1.4 Night Wages: strike docks pay
    const dock = WAGES.strikeDock;
    this.pay.deductions = roundCents(this.pay.deductions + dock);
    this.recomputeNetPay();

    this.events.push({ type: "STRIKE", strikes: this.strikes, reason, t: this.t });
    this.events.push({ type: "PAY_DOCKED", amount: dock, reason: "STRIKE", t: this.t });
    this.events.push({ type: "HAPTIC", pattern: "STRIKE_THUD", t: this.t });
    this.events.push({ type: "JUICE", cue: "CRT_GLITCH", intensity: this.strikes / RULES.strikesToDeath, t: this.t });
    if (this.strikes === 1 || this.strikes === 2) {
      this.events.push({ type: "STRIKE_ESCALATED", strikeLevel: this.strikes, t: this.t });
    }
    if (this.strikes >= RULES.strikesToDeath) this.die("THREE_STRIKES");
  }

  resolveIncidentCode(cause) {
    if (cause && INCIDENT_CODES[cause]) return INCIDENT_CODES[cause];
    if (this.lastStrikeReason && INCIDENT_CODES[this.lastStrikeReason]) return INCIDENT_CODES[this.lastStrikeReason];
    return INCIDENT_CODES.DEFAULT;
  }

  triggerFinalHourThreat() {
    // Shifts 2–5: prefer Watcher Red Bulb (respecting mutual exclusion), fallback to Crawler warning
    if (this.shift.watcherEnabled && this.threats.watcher < 3 && this.threats.canEnterLethal("WATCHER_STAGE3")) {
      // Build 4 (J): go through the stage-3 warning lead instead of entering stage 3 instantly.
      this.threats.requestWatcherStage3("FINAL_HOUR");
      {
        this.finalHourThreatTriggered = true;
        this.collectThreatEvents();
        return;
      }
    }
    if (this.shift.crawlerEnabled && this.threats.crawler === "IDLE") {
      this.threats.forceCrawlerWarning();
      this.finalHourThreatTriggered = true;
      this.collectThreatEvents();
      return;
    }
    if (this.shift.lampEnabled && this.threats.lamp === "LIT") {
      this.threats.forceLampFlicker();
      this.finalHourThreatTriggered = true;
      this.collectThreatEvents();
    }
  }

  die(cause) {
    if (this.state !== "SHIFT_ACTIVE") return;
    this.deathCause = cause;
    this.incidentCode = this.resolveIncidentCode(cause);
    this.events.push({ type: "DEATH", cause, incidentCode: this.incidentCode, t: this.t });
    this.go("JUMPSCARE_DEATH");
  }

  collectThreatEvents() {
    for (const ev of this.threats.drain()) {
      // v1.4 Lint Widow events are emitted at top level (matches Liam's router).
      if (ev.type === "WIDOW_STAGE" || ev.type === "WIDOW_RETREAT" || ev.type === "WIDOW_JUMPSCARE") {
        this.events.push(ev);
        if (ev.type === "WIDOW_JUMPSCARE") this.die("LIGHTS_OUT");
        continue;
      }
      this.events.push({ type: "THREAT", event: ev, t: this.t });
      if (ev.type === "CRAWLER_JUMPSCARE") this.die("CHUTE_CRAWLER");
      if (ev.type === "WATCHER_STAGE" && ev.stage === 3) {
        this.events.push({ type: "HAPTIC", pattern: "WATCHER_HEARTBEAT", t: this.t });
        // Freeze means hands OFF the pad: a finger already resting there when the bulb lights breaks it.
        if (this.swipe?.handsOnPad && this.state === "SHIFT_ACTIVE") this.freezeViolation("HANDS_ON_PAD");
      }
      if (ev.type === "WATCHER_STAGE3_END") this.watcherGraceMs = RULES.watcherPostInspectionGraceMs;
      if (ev.type === "LAMP_BLACKOUT") this.events.push({ type: "JUICE", cue: "BLACKOUT_DIM", intensity: 0.85, t: this.t });
    }
  }

  // ---- Read model for HUD / telemetry ----------------------------------------

  snapshot() {
    return {
      state: this.state,
      runId: this.runId,
      shiftId: this.shiftId,
      strikes: this.strikes,
      processed: this.processed,
      quota: this.shift.quota,
      streak: this.streak,
      binCount: this.bin.length,
      chutePausedFull: this.chutePausedFull,
      latchHeld: this.threats.latchDown,
      overtimeActive: this.overtimeActive,
      graveyardLevel: this.endless ? this.overtimeRamp + 1 : 0,
      pay: { ...this.pay },
      // Build 4 Graveyard banking view: banked = moved to career; lost = pay since the last bank.
      payBanking: {
        enabled: this.endless && this.bankEveryItems() > 0,
        everyItems: this.endless ? this.bankEveryItems() : 0,
        banked: this.payBanked,
        unbanked: this.endless && this.bankEveryItems() > 0 ? this.unbankedPay() : this.pay.net,
        banks: this.bankCount,
      },
      active: this.active
        ? {
            id: this.active.garment.id,
            type: this.active.garment.type,
            contaminated: this.active.garment.contaminated,
            stepIndex: this.active.stepIndex,
            stepSwipes: this.active.stepSwipes,
            steps: this.active.garment.steps,
            timerMs: this.active.timerMs,
            timerMaxMs: this.active.timerMaxMs,
            wrongSwipes: this.active.wrongSwipes,
            started: this.active.started,
          }
        : null,
      lamp: this.threats.lamp,
      darkness: this.threats.darkness,
      watcher: this.threats.watcher,
      watcherStage3Warning: this.threats.watcherStage3Warning,
      canClockOut: this.state === "SHIFT_ACTIVE" && !this.endless && this.processed >= this.shift.quota,
      crawler: this.threats.crawler,
      widow: this.threats.widow,
      latchProgress: this.threats.latchProgress,
      controls: this.controlStates(),
      strikeLevel: Math.min(3, this.strikes),
      finalHourActive: this.finalHourActive,
      deathCause: this.deathCause,
      incidentCode: this.incidentCode,
      overtimeUnlocked: this.overtimeUnlocked,
      watcherGraceMs: this.watcherGraceMs,
      quotaMet: !this.endless && this.processed >= this.shift.quota,
      shiftClock: this.shiftClock(),
    };
  }

  /** Real CRT clock 12:00 AM → 6:00 AM mapped to shiftDurationMs. */
  shiftClock() {
    const estMs = Number.isFinite(this.shift.shiftDurationMs) ? this.shift.shiftDurationMs : 180000;
    const frac = this.endless ? ((this.shiftElapsedMs % estMs) / estMs) : Math.min(1, this.shiftElapsedMs / estMs);
    const mins = Math.floor(frac * 360);
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    const hh = h === 0 ? 12 : h;
    return `${hh}:${String(m).padStart(2, "0")} AM`;
  }
}

function emptyPay() {
  return { base: 0, overtime: 0, hazard: 0, deductions: 0, net: 0 };
}

function emptyStats() {
  return { processed: 0, folded: 0, rejected: 0, wrongSwipes: 0, strikes: 0, maxStreak: 0, flowReliefs: 0, elapsedMs: 0, guardrailDelays: 0 };
}
