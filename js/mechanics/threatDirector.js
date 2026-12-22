/**
 * SPIN CYCLE — FNAF-style threat AI state machines + Fair-Play Guardrail.
 *
 *   Overhead Cage Lamp : LIT → FLICKER (2.0 s) → BLACKOUT → (Pull-Chain) → RELIGHTING (0.6 s) → LIT
 *                        Pulling the chain makes a loud CLACK → Watcher +1 stage.
 *   The Lint Widow     : IDLE → BLACKOUT_GRACE (blackoutGraceMs) → STAGE1 (1.5 s) → STAGE2 (1.5 s) → ATTACK
 *                        Relighting at any state resets the Widow (emits WIDOW_RETREAT if past grace).
 *                        ATTACK is gated by canEnterLethal against Watcher Stage 3 and Crawler CRITICAL.
 *   The Watcher        : 0 GONE → 1 SHADOW → 2 GLASS_TAP → 3 RED_INSPECTION (2.5–3.5 s) → 0
 *                        Stage 3: player must keep hands off the Swipe Pad; any swipe = jumpscare.
 *   The Chute Crawler  : IDLE → WARNING (3.0 s) → CRITICAL (2.5 s) → jumpscare if ignored.
 *                        Holding the Chute Latch for 1.2 s (during warning or critical) repels it.
 *   Fair-Play Guardrail: on Shifts 1–4 lethal windows may never overlap (≥2.0 s buffer);
 *                        on Shift 5 / Graveyard the buffer is ≥1.0 s.
 *                        A blocked transition is held in its pre-lethal state until allowed.
 */

import { RULES, createRng } from "./shiftConfig.js";

export class ThreatDirector {
  shift;
  lamp = "LIT";
  watcher = 0;
  crawler = "IDLE";
  widow = "IDLE"; // "IDLE" | "BLACKOUT_GRACE" | "STAGE1" | "STAGE2" | "ATTACK"

  rng;
  manual;
  t = 0;
  events = [];

  lampTimer = 0; // time left in current lamp phase, or until next flicker when LIT
  widowTimer = 0;
  watcherTimer = 0;
  watcherStage3Duration = 0;
  watcherStage3Start = -Infinity;
  watcherStage3End = -Infinity;
  crawlerTimer = 0;
  crawlerCriticalStart = -Infinity;
  crawlerCriticalEnd = -Infinity;
  lampStabilizedThisCycle = false;
  latchHoldMs = 0;
  latchDown = false;
  latchArmed = false;
  repelledTimer = 0;
  postQuotaScale = 1.0;

  // Guardrail bookkeeping: pending lethal transitions waiting for permission.
  crawlerCriticalPending = false;
  watcherStage3Pending = false;
  watcherStage3Warning = false;
  watcherLeadTimer = 0;
  watcherPendingCause = "AI";
  widowAttackPending = false;
  widowMissedFlicker = false;
  guardrailLog = [];
  pendingSince = {};

  lampStartAt = 0;

  constructor(shift, opts = {}) {
    this.shift = shift;
    this.rng = opts.rng ?? createRng(opts.seed ?? 1);
    this.manual = opts.manual ?? false;
    this.lampTimer = this.randIdle(shift.threats.lampIdleMinMs, shift.threats.lampIdleMaxMs);
    this.watcherTimer = this.randIdle(shift.threats.watcherStageMinMs, shift.threats.watcherStageMaxMs);
    this.crawlerTimer = this.randIdle(shift.threats.crawlerIdleMinMs, shift.threats.crawlerIdleMaxMs);
    if (shift.id === 1) {
      // Lamp events only after 3:00 AM (spec). If a shift length is known, scale proportionally.
      const len = opts.shiftLengthMs;
      this.lampStartAt = len ? len * 0.5 : shift.threats.lampStartAfterMs;
    }
  }

  setPostQuotaScale(scale) {
    this.postQuotaScale = typeof scale === "number" && scale > 0 ? scale : 1.0;
  }

  rand(min, max) {
    return min + this.rng() * (max - min);
  }

  randIdle(min, max) {
    const s = this.postQuotaScale;
    return this.rand(min * s, max * s);
  }

  get now() {
    return this.t;
  }
  get watcherStage3Active() {
    return this.watcher === 3;
  }
  get crawlerCriticalActive() {
    return this.crawler === "CRITICAL";
  }
  /** 0..1 progress of the current latch hold. */
  get latchProgress() {
    return Math.min(1, this.latchHoldMs / RULES.latchHoldMs);
  }
  /**
   * v1.3 per-control interaction state for rendering and input gating.
   * DISABLED: threat not part of this shift (or not yet started). IDLE: enabled, threat not live. LIVE: threat live.
   */
  get latchControlState() {
    if (!this.shift.crawlerEnabled) return "DISABLED";
    return this.crawler === "WARNING" || this.crawler === "CRITICAL" ? "LIVE" : "IDLE";
  }
  get chainControlState() {
    if (!this.shift.lampEnabled) return "DISABLED";
    if (this.shift.id === 1 && this.lamp === "LIT" && this.t < this.lampStartAt) return "DISABLED";
    return this.lamp === "FLICKER" || this.lamp === "BLACKOUT" ? "LIVE" : "IDLE";
  }
  /** Blackout dims the table 85% (spec). */
  get darkness() {
    if (this.lamp === "BLACKOUT") return 0.85;
    if (this.lamp === "FLICKER") return 0.35;
    if (this.lamp === "RELIGHTING") return 0.25;
    return 0;
  }

  drain() {
    const e = this.events;
    this.events = [];
    return e;
  }

  // ---- Player inputs ---------------------------------------------------------

  /** Pull-Chain tapped/dragged (top-right). Only meaningful while FLICKER or BLACKOUT. */
  pullChain() {
    if (this.lamp !== "FLICKER" && this.lamp !== "BLACKOUT") {
      this.events.push({ type: "PULL_CHAIN_IGNORED", t: this.t, reason: "NOT_DARK" });
      return;
    }
    if (this.widow === "STAGE1" || this.widow === "STAGE2") {
      this.events.push({ type: "WIDOW_RETREAT", fromStage: this.widow === "STAGE2" ? 2 : 1, t: this.t });
    }
    this.widow = "IDLE";
    this.widowTimer = 0;
    this.widowAttackPending = false;
    delete this.pendingSince.WIDOW_ATTACK;

    this.lamp = "RELIGHTING";
    this.lampTimer = RULES.lampRelightMs;
    this.events.push({ type: "LAMP_RELIGHT_START", t: this.t });
    // Loud CLACK advances the Watcher by +1 stage (spec / Ryan ruling).
    if (this.shift.watcherEnabled) this.advanceWatcher("PULL_CHAIN");
  }

  setLatchHeld(held) {
    this.latchDown = held;
    // A hold only counts if it begins while the Crawler is present (warning or critical).
    this.latchArmed = held && (this.crawler === "WARNING" || this.crawler === "CRITICAL");
    if (!held) this.latchHoldMs = 0;
  }

  /**
   * v1.2 Flow Relief Lamp Stabilization:
   *  - Immediately stabilizes FLICKER → LIT and delays next blackout by +8.0 s.
   *  - While LIT, delays the next scheduled flicker/blackout by +8.0 s.
   *  - Stacks at most once per blackout cycle.
   */
  stabilizeLamp(delayMs = RULES.flowReliefLampDelayMs) {
    if (!this.shift.lampEnabled || this.lamp === "BLACKOUT" || this.lamp === "RELIGHTING") {
      return { stabilized: false, delayMs: 0 };
    }
    if (this.lamp === "FLICKER") {
      this.lamp = "LIT";
      this.lampStabilizedThisCycle = true;
      this.lampTimer = this.randIdle(this.shift.threats.lampIdleMinMs, this.shift.threats.lampIdleMaxMs) + delayMs;
      this.events.push({ type: "LAMP_LIT", t: this.t });
      return { stabilized: true, delayMs };
    }
    if (this.lampStabilizedThisCycle) {
      return { stabilized: false, delayMs: 0 };
    }
    this.lampStabilizedThisCycle = true;
    this.lampTimer += delayMs;
    return { stabilized: true, delayMs };
  }

  // ---- Manual drivers (tests / scripted scares) --------------------------------

  forceLampFlicker() {
    if (this.lamp !== "LIT") return;
    this.lamp = "FLICKER";
    this.lampTimer = RULES.lampFlickerMs;
    this.events.push({ type: "LAMP_FLICKER", t: this.t });
  }

  /** Build 3: lead time before Watcher stage 3 begins (clamped 400–1500 ms). */
  watcherStage3LeadMs() {
    const fallback = this.shift.id === 2 ? 1000 : 600;
    const raw = this.shift.threats.watcherStage3LeadMs ?? fallback;
    return Math.max(400, Math.min(1500, Number(raw) || fallback));
  }

  /** Build 3: request Watcher stage 3 with leadMs warning + guardrail hold. */
  requestWatcherStage3(cause = "AI") {
    if (this.watcher === 3 || this.watcherStage3Warning) return;
    if (!this.canEnterLethal("WATCHER_STAGE3")) {
      this.watcherStage3Pending = true;
      this.watcherPendingCause = cause;
      this.pendingSince.WATCHER_STAGE3 ??= this.t;
      this.events.push({ type: "GUARDRAIL_DELAYED", t: this.t, blocked: "WATCHER_STAGE3" });
      return;
    }
    const leadMs = this.watcherStage3LeadMs();
    this.watcherStage3Pending = false;
    this.watcherStage3Warning = true;
    this.watcherLeadTimer = leadMs;
    this.watcherPendingCause = cause;
    this.events.push({ type: "WATCHER_STAGE3_WARNING", leadMs, t: this.t });
  }

  /** Build 3: reset Watcher to stage 0 (used on watcherFirstViolationStrike). */
  resetWatcher(cause = "VIOLATION_STRIKE") {
    const wasStage3 = this.watcher === 3;
    this.watcher = 0;
    this.watcherStage3Warning = false;
    this.watcherStage3Pending = false;
    this.watcherLeadTimer = 0;
    delete this.pendingSince.WATCHER_STAGE3;
    if (wasStage3) {
      this.watcherStage3End = this.t;
      this.events.push({ type: "WATCHER_STAGE3_END", t: this.t });
    }
    this.watcherTimer = this.shift.threats.watcherCooldownMs + this.randIdle(this.shift.threats.watcherStageMinMs, this.shift.threats.watcherStageMaxMs);
    this.events.push({ type: "WATCHER_STAGE", t: this.t, stage: 0, cause });
  }

  forceWatcherStage(stage, cause = "AI") {
    if (stage === 3 && !this.canEnterLethal("WATCHER_STAGE3")) {
      this.watcherStage3Pending = true;
      this.pendingSince.WATCHER_STAGE3 ??= this.t;
      this.events.push({ type: "GUARDRAIL_DELAYED", t: this.t, blocked: "WATCHER_STAGE3" });
      return false;
    }
    this.enterWatcherStage(stage, cause);
    return true;
  }

  forceCrawlerWarning() {
    if (this.crawler !== "IDLE") return;
    this.crawler = "WARNING";
    this.crawlerTimer = RULES.crawlerWarningMs;
    this.events.push({ type: "CRAWLER_WARNING", t: this.t });
  }

  // ---- Update ----------------------------------------------------------------

  update(dtMs) {
    let remaining = dtMs;
    // Sub-step so timers that expire mid-frame hand their remainder to the next phase.
    while (remaining > 1e-9) {
      const step = Math.min(remaining, this.nextBoundary());
      this.t += step;
      remaining -= step;
      this.tickLatch(step);
      this.tickLamp(step);
      this.tickWidow(step);
      this.tickWatcher(step);
      this.tickCrawler(step);
      this.releaseGuardrailPending();
    }
    if (dtMs === 0) this.releaseGuardrailPending();
  }

  nextBoundary() {
    const c = [];
    if (!this.manual || this.lamp !== "LIT") c.push(this.lampTimer);
    if (!this.manual && this.lamp === "LIT" && this.t < this.lampStartAt) c.push(this.lampStartAt - this.t);
    if (this.lamp === "BLACKOUT" && (this.widow === "BLACKOUT_GRACE" || this.widow === "STAGE1" || (this.widow === "STAGE2" && !this.widowAttackPending))) {
      c.push(this.widowTimer);
    }
    if (!this.manual || this.watcher !== 0) c.push(this.watcherTimer);
    if (this.watcher === 3) c.push(this.watcherTimer);
    if (this.watcherStage3Warning) c.push(this.watcherLeadTimer);
    if (!this.manual || (this.crawler !== "IDLE" && this.crawler !== "REPELLED")) c.push(this.crawlerTimer);
    if (this.crawler === "REPELLED") c.push(this.repelledTimer);
    if (this.latchDown && (this.crawler === "WARNING" || this.crawler === "CRITICAL")) c.push(RULES.latchHoldMs - this.latchHoldMs);
    const buf = this.mutualExclusionBufferMs();
    if (this.crawlerCriticalPending && this.watcher !== 3) {
      const rem = this.watcherStage3End + buf - this.t;
      if (rem > 1e-9) c.push(rem);
    }
    if (this.watcherStage3Pending && this.crawler !== "CRITICAL") {
      const rem = this.crawlerCriticalEnd + buf - this.t;
      if (rem > 1e-9) c.push(rem);
    }
    if (this.widowAttackPending && this.watcher !== 3 && this.crawler !== "CRITICAL") {
      const rem = Math.max(this.watcherStage3End + buf - this.t, this.crawlerCriticalEnd + buf - this.t);
      if (rem > 1e-9) c.push(rem);
    }
    const pos = c.filter((v) => v > 1e-9);
    return pos.length ? Math.max(1e-6, Math.min(...pos)) : Number.POSITIVE_INFINITY;
  }

  tickLatch(dt) {
    // v1.3 hold-trap fix: a hold that began before the Crawler appeared arms as soon as it is live.
    if (this.latchDown && !this.latchArmed && (this.crawler === "WARNING" || this.crawler === "CRITICAL")) {
      this.latchArmed = true;
    }
    if (!this.latchDown || !this.latchArmed) return;
    if (this.crawler !== "WARNING" && this.crawler !== "CRITICAL") return;
    this.latchHoldMs += dt;
    this.events.push({ type: "LATCH_HOLD_PROGRESS", t: this.t, progress: this.latchProgress });
    if (this.latchHoldMs >= RULES.latchHoldMs - 1e-9) {
      if (this.crawler === "CRITICAL") this.crawlerCriticalEnd = this.t;
      this.crawler = "REPELLED";
      this.repelledTimer = 600; // retreat animation
      this.crawlerCriticalPending = false;
      this.latchHoldMs = 0;
      this.latchArmed = false; // must release and re-press for a future attack
      this.events.push({ type: "CRAWLER_RETREAT", t: this.t, cause: "LATCH" });
    }
  }

  tickLamp(dt) {
    if (!this.shift.lampEnabled) return;
    if (this.lamp === "LIT") {
      if (this.manual) return;
      // Build 4 (K): the idle timer runs from shift start; the first flicker is clamped to lampStartAt.
      this.lampTimer -= dt;
      if (this.t < this.lampStartAt) {
        if (this.lampTimer < 0) this.lampTimer = 0;
        return;
      }
      if (this.lampTimer <= 1e-9) this.forceLampFlicker();
      return;
    }
    this.lampTimer -= dt;
    if (this.lampTimer > 1e-9) return;
    if (this.lamp === "FLICKER") {
      this.lamp = "BLACKOUT";
      this.lampStabilizedThisCycle = false;
      this.lampTimer = Number.POSITIVE_INFINITY; // stays dark until the player pulls the chain
      if (this.shift.threats.widowEnabled !== false) {
        // Build 4: FLICKER (RULES.lampFlickerMs) is the warning; BLACKOUT is only entered when that
        // warning expires unanswered (no chain pull, no Flow Relief stabilization). So every blackout
        // follows a missed flicker. With shift.threats.widowOnMissedFlicker the Widow skips its grace
        // and starts STAGE1 at the blackout instant; STAGE1/STAGE2 then run RULES.missedFlickerStageMs each; kill rules unchanged.
        if (this.widowOnMissedFlicker()) {
          this.widowMissedFlicker = true;
          this.widow = "STAGE1";
          this.widowTimer = this.widowStageMs();
          this.events.push({ type: "WIDOW_STAGE", stage: 1, missedFlicker: true, durationMs: this.widowStageMs(), t: this.t });
        } else {
          this.widow = "BLACKOUT_GRACE";
          this.widowTimer = this.blackoutGraceMs();
        }
      } else {
        this.widow = "IDLE";
        this.widowTimer = 0;
      }
      this.widowAttackPending = false;
      this.events.push({ type: "LAMP_BLACKOUT", t: this.t });
    } else if (this.lamp === "RELIGHTING") {
      this.lamp = "LIT";
      this.lampStabilizedThisCycle = false;
      this.lampTimer = this.randIdle(this.shift.threats.lampIdleMinMs, this.shift.threats.lampIdleMaxMs);
      this.events.push({ type: "LAMP_LIT", t: this.t });
    }
  }

  /** Silent grace after BLACKOUT. Current key: shift.threats.blackoutGraceMs (per shift), fallback 4000. */
  blackoutGraceMs() {
    const v = this.shift.threats.blackoutGraceMs;
    return typeof v === "number" && Number.isFinite(v) ? v : 4000;
  }

  /**
   * Build 4: shift.threats.widowOnMissedFlicker (merged from baseThreats into every shift.threats).
   * Fallback false = Build 3 behaviour.
   */
  widowOnMissedFlicker() {
    return this.shift.threats?.widowOnMissedFlicker === true;
  }

  /** STAGE1/STAGE2 length: RULES.missedFlickerStageMs (fallback 750) after a missed flicker, else RULES.blackoutStageMs. */
  widowStageMs() {
    if (!this.widowMissedFlicker) return RULES.blackoutStageMs;
    const v = RULES.missedFlickerStageMs;
    return typeof v === "number" && v > 0 ? v : 750;
  }

  tickWidow(dt) {
    if (this.lamp !== "BLACKOUT" || this.shift.threats.widowEnabled === false) return;
    if (this.widow === "IDLE" || this.widow === "ATTACK") return;
    if (this.widow === "STAGE2" && this.widowAttackPending) return;
    this.widowTimer -= dt;
    if (this.widowTimer > 1e-9) return;
    if (this.widow === "BLACKOUT_GRACE") {
      this.widow = "STAGE1";
      this.widowTimer = RULES.blackoutStageMs;
      this.events.push({ type: "WIDOW_STAGE", stage: 1, durationMs: this.widowStageMs(), t: this.t });
    } else if (this.widow === "STAGE1") {
      this.widow = "STAGE2";
      this.widowTimer = this.widowStageMs();
      this.events.push({ type: "WIDOW_STAGE", stage: 2, durationMs: this.widowStageMs(), t: this.t });
    } else if (this.widow === "STAGE2") {
      this.tryWidowAttack();
    }
  }

  tryWidowAttack() {
    if (!this.canEnterLethal("WIDOW_ATTACK")) {
      this.widowAttackPending = true;
      this.pendingSince.WIDOW_ATTACK ??= this.t;
      this.events.push({ type: "GUARDRAIL_DELAYED", t: this.t, blocked: "WIDOW_ATTACK" });
      return;
    }
    this.widowAttackPending = false;
    this.widow = "ATTACK";
    this.events.push({ type: "WIDOW_JUMPSCARE", t: this.t });
  }

  tickWatcher(dt) {
    if (!this.shift.watcherEnabled) return;
    if (this.watcherStage3Warning) {
      this.watcherLeadTimer -= dt;
      if (this.watcherLeadTimer <= 1e-9) {
        this.watcherStage3Warning = false;
        this.watcherLeadTimer = 0;
        if (!this.canEnterLethal("WATCHER_STAGE3")) {
          this.watcherStage3Pending = true;
          this.pendingSince.WATCHER_STAGE3 ??= this.t;
          this.events.push({ type: "GUARDRAIL_DELAYED", t: this.t, blocked: "WATCHER_STAGE3" });
          return;
        }
        this.enterWatcherStage(3, this.watcherPendingCause || "AI");
      }
      return;
    }
    if (this.watcher === 3) {
      this.watcherTimer -= dt;
      if (this.watcherTimer <= 1e-9) {
        this.watcher = 0;
        this.watcherStage3End = this.t;
        this.events.push({ type: "WATCHER_STAGE3_END", t: this.t });
        this.events.push({ type: "WATCHER_STAGE", t: this.t, stage: 0, cause: "AI" });
        this.watcherTimer = this.shift.threats.watcherCooldownMs + this.randIdle(this.shift.threats.watcherStageMinMs, this.shift.threats.watcherStageMaxMs);
      }
      return;
    }
    if (this.manual) return;
    this.watcherTimer -= dt;
    if (this.watcherTimer > 1e-9) return;
    if (this.watcher < 2) {
      this.enterWatcherStage(this.watcher + 1, "AI");
    } else if (this.rng() < this.shift.threats.watcherStage3Chance) {
      this.requestWatcherStage3("AI");
    } else {
      // loses interest
      this.enterWatcherStage(0, "AI");
    }
  }

  tickCrawler(dt) {
    if (!this.shift.crawlerEnabled) return;
    switch (this.crawler) {
      case "IDLE": {
        if (this.manual) return;
        this.crawlerTimer -= dt;
        if (this.crawlerTimer <= 1e-9) this.forceCrawlerWarning();
        return;
      }
      case "WARNING": {
        if (this.crawlerCriticalPending) return; // held by guardrail at end of warning
        this.crawlerTimer -= dt;
        if (this.crawlerTimer <= 1e-9) this.tryEnterCrawlerCritical();
        return;
      }
      case "CRITICAL": {
        this.crawlerTimer -= dt;
        if (this.crawlerTimer <= 1e-9) {
          this.crawler = "IDLE";
          this.crawlerCriticalEnd = this.t;
          this.crawlerTimer = this.randIdle(this.shift.threats.crawlerIdleMinMs, this.shift.threats.crawlerIdleMaxMs);
          this.events.push({ type: "CRAWLER_JUMPSCARE", t: this.t });
        }
        return;
      }
      case "REPELLED": {
        this.repelledTimer -= dt;
        if (this.repelledTimer <= 1e-9) {
          this.crawler = "IDLE";
          this.crawlerTimer = this.randIdle(this.shift.threats.crawlerIdleMinMs, this.shift.threats.crawlerIdleMaxMs);
        }
        return;
      }
    }
  }

  tryEnterCrawlerCritical() {
    if (!this.canEnterLethal("CRAWLER_CRITICAL")) {
      this.crawlerCriticalPending = true;
      this.pendingSince.CRAWLER_CRITICAL ??= this.t;
      this.events.push({ type: "GUARDRAIL_DELAYED", t: this.t, blocked: "CRAWLER_CRITICAL" });
      return;
    }
    this.crawlerCriticalPending = false;
    this.crawler = "CRITICAL";
    this.crawlerTimer = RULES.crawlerCriticalMs;
    this.crawlerCriticalStart = this.t;
    this.events.push({ type: "CRAWLER_CRITICAL", t: this.t });
  }

  advanceWatcher(cause) {
    if (this.watcher === 3) return; // already inspecting; +1 cannot exceed stage 3
    const next = this.watcher + 1;
    if (next === 3) {
      this.requestWatcherStage3(cause);
      return;
    }
    this.enterWatcherStage(next, cause);
  }

  enterWatcherStage(stage, cause) {
    this.watcher = stage;
    if (stage === 3) {
      this.watcherStage3Pending = false;
      this.watcherStage3Duration = this.rand(RULES.watcherStage3MinMs, RULES.watcherStage3MaxMs);
      this.watcherTimer = this.watcherStage3Duration;
      this.watcherStage3Start = this.t;
    } else {
      this.watcherTimer = this.randIdle(this.shift.threats.watcherStageMinMs, this.shift.threats.watcherStageMaxMs);
    }
    this.events.push({ type: "WATCHER_STAGE", t: this.t, stage, cause });
  }

  // ---- Fair-Play Guardrail ---------------------------------------------------

  mutualExclusionBufferMs() {
    return this.shift.id >= 5 ? RULES.shift5MutualExclusionBufferMs : RULES.threatMutualExclusionBufferMs;
  }

  /**
   * v1.1 Locked + v1.4 Widow: Watcher Stage 3, Crawler critical, and Widow attack are mutually
   * exclusive on ALL shifts, with a ≥2.0 s buffer on Shifts 1–4 and a ≥1.0 s buffer on Shift 5 (and Graveyard).
   */
  canEnterLethal(which) {
    const buf = this.mutualExclusionBufferMs();
    if (which === "WIDOW_ATTACK") {
      if (this.watcher === 3 || this.crawler === "CRITICAL") return false;
      const wOk = this.t - this.watcherStage3End >= buf - 1e-9;
      const cOk = this.t - this.crawlerCriticalEnd >= buf - 1e-9;
      return wOk && cOk;
    }
    const otherActive = which === "CRAWLER_CRITICAL" ? this.watcher === 3 : this.crawler === "CRITICAL";
    if (otherActive) return false;
    const otherEnd = which === "CRAWLER_CRITICAL" ? this.watcherStage3End : this.crawlerCriticalEnd;
    return this.t - otherEnd >= buf - 1e-9;
  }

  releaseGuardrailPending() {
    if (this.crawlerCriticalPending && this.crawler === "WARNING" && this.canEnterLethal("CRAWLER_CRITICAL")) {
      this.guardrailLog.push({ t: this.t, blocked: "CRAWLER_CRITICAL", waitedMs: this.t - (this.pendingSince.CRAWLER_CRITICAL ?? this.t) });
      delete this.pendingSince.CRAWLER_CRITICAL;
      this.tryEnterCrawlerCritical();
    }
    if (this.watcherStage3Pending && this.watcher === 2 && this.canEnterLethal("WATCHER_STAGE3")) {
      this.guardrailLog.push({ t: this.t, blocked: "WATCHER_STAGE3", waitedMs: this.t - (this.pendingSince.WATCHER_STAGE3 ?? this.t) });
      delete this.pendingSince.WATCHER_STAGE3;
      this.watcherStage3Pending = false;
      this.requestWatcherStage3(this.watcherPendingCause || "AI");
    }
    if (this.watcherStage3Pending && this.watcher !== 2) this.watcherStage3Pending = false;
    if (this.widowAttackPending && this.widow === "STAGE2" && this.lamp === "BLACKOUT" && this.canEnterLethal("WIDOW_ATTACK")) {
      this.guardrailLog.push({ t: this.t, blocked: "WIDOW_ATTACK", waitedMs: this.t - (this.pendingSince.WIDOW_ATTACK ?? this.t) });
      delete this.pendingSince.WIDOW_ATTACK;
      this.tryWidowAttack();
    }
    if (this.widowAttackPending && (this.widow !== "STAGE2" || this.lamp !== "BLACKOUT")) {
      this.widowAttackPending = false;
      delete this.pendingSince.WIDOW_ATTACK;
    }
  }

  /** Called by the game engine when a swipe happens during Watcher stage 3. */
  notifySwipeDuringInspection() {
    this.events.push({ type: "WATCHER_JUMPSCARE", t: this.t });
  }
}
