/**
 * SPIN CYCLE — Touch-first directional swipe engine (iOS / iPadOS).
 *
 * Pure, framework-agnostic: feed it pointer events in points (pt) with a
 * monotonic timestamp in ms, read back semantic input events. No DOM/UIKit types.
 *
 * Spec rules implemented (Derek v1 §4 "Core Input"):
 *  - Fire immediately when travel from the stroke origin reaches 36 pt (iPhone)
 *    or 48 pt (iPad); never waits for touch-up.
 *  - 12 pt deadzone ignores accidental taps / jitter.
 *  - 4-way cardinal snapping, ±45° around UP/DOWN/LEFT/RIGHT.
 *  - After a fire, the finger must re-arm before another swipe can fire:
 *      (a) lift, (b) direction reversal (travel back ≥12 pt from the farthest point),
 *      or (c) the 80 ms re-arm cooldown elapses AND the finger paused, or turned
 *      ≥60°, and then travels a fresh ≥threshold from the new origin.
 *    A single continuous long swipe therefore fires exactly once.
 *  - 100 ms input buffer: swipes that land while fold input is locked (fold
 *    animation) are queued and delivered, in order, if the lock ends ≤100 ms later.
 *  - Zone Isolation: a touch is classified by where it went DOWN and keeps that
 *    owner for its whole life. A Swipe Pad touch dragged over a threat button can
 *    never activate it; threat buttons only react to touch-downs inside their
 *    ≥48×48 pt hitboxes.
 *  - Multi-touch: one Swipe Pad owner at a time (first finger down wins; others
 *    ignored until it lifts). Threat controls track their own fingers independently,
 *    so a second hand can hold the Chute Latch while the first keeps folding.
 */

                                                  

                                            

                                                                    

                                                         

                         
                
                 
                                     
                 
                             
                   
                              
                  
 

export const SWIPE_DEFAULTS = {
  thresholdPt: { iphone: 36, ipad: 48 }                               ,
  deadzonePt: 12,
  rearmCooldownMs: 80,
  inputBufferMs: 100,
  /** Finger must be slower than this (pt/ms) to count as "paused" for same-direction re-arm. */
  pauseSpeedPtPerMs: 0.05,
  /** Turn angle (deg) away from the fired direction that starts a fresh stroke after the cooldown. */
  turnRearmDeg: 60,
  minThreatHitboxPt: 48,
}         ;

                                     
                      
                 
                       
                      
                           
                         
 

                                                                            

                        
                                                                                                                            
                                                                     
                                                                             
                                                            
                                                                          
                                                          
                                                        
                                                                        

export function pointInRect(x        , y        , r      )          {
  return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
}

/**
 * Default layout from the spec's vertical hierarchy: top 25% threat band,
 * middle 20% prompt band (dead strip), bottom 55% Swipe Pad.
 */
export function defaultLayout(width        , height        , device              = "iphone")         {
  const hit = device === "ipad" ? 88 : 64; // ≥48×48 pt (spec)
  const margin = device === "ipad" ? 24 : 12;
  const topInset = device === "ipad" ? 24 : 54; // Dynamic Island / notch clearance on iPhone
  return {
    width,
    height,
    swipePad: { x: 0, y: height * 0.45, w: width, h: height * 0.55 },
    chuteLatch: { x: margin, y: topInset, w: hit, h: hit },
    lampChain: { x: width - margin - hit, y: topInset, w: hit, h: hit },
  };
}

export function validateLayout(l        )       {
  for (const [name, r] of [["chuteLatch", l.chuteLatch], ["lampChain", l.lampChain]]         ) {
    if (r.w < SWIPE_DEFAULTS.minThreatHitboxPt || r.h < SWIPE_DEFAULTS.minThreatHitboxPt) {
      throw new Error(`${name} hitbox must be ≥ ${SWIPE_DEFAULTS.minThreatHitboxPt}×${SWIPE_DEFAULTS.minThreatHitboxPt} pt`);
    }
    if (rectsOverlap(r, l.swipePad)) throw new Error(`${name} overlaps the Swipe Pad`);
  }
}

function rectsOverlap(a      , b      )          {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

const DIR_VEC                                      = {
  RIGHT: [1, 0],
  LEFT: [-1, 0],
  DOWN: [0, 1], // screen coords: +y is down
  UP: [0, -1],
};

/**
 * Snap a displacement to a cardinal direction (±45° sectors).
 * Exact diagonals resolve to the horizontal direction (deterministic tie-break).
 * Returns null inside the deadzone.
 */
export function snapDirection(dx        , dy        , deadzonePt         = SWIPE_DEFAULTS.deadzonePt)                   {
  if (Math.hypot(dx, dy) < deadzonePt) return null;
  if (Math.abs(dx) >= Math.abs(dy)) return dx >= 0 ? "RIGHT" : "LEFT";
  return dy >= 0 ? "DOWN" : "UP";
}

                 
             
                 
                
                   
                  
                  
            
            
                 
                             
                 
               
                                                                  
                  
                
                
                
                                  
                           
                           
                 
                 
                 
 

export class SwipeEngine {
           device             ;
           layout        ;
           thresholdPt        ;
           deadzonePt        ;
           rearmCooldownMs        ;
           inputBufferMs        ;

          touches = new Map               ();
          padOwner                = null;
          latchHolders = new Set        ();
          out               = [];
          locked = false;
          buffer                                                                                           = [];
          now = 0;
  /** Stats for telemetry. */
  stats = { swipes: 0, doubleFirePrevented: 0, buffered: 0, bufferDropped: 0, zoneIsolationBlocks: 0, ignoredPadTouches: 0 };

  constructor(opts                    ) {
    validateLayout(opts.layout);
    this.device = opts.device;
    this.layout = opts.layout;
    this.thresholdPt = opts.thresholdPt ?? SWIPE_DEFAULTS.thresholdPt[opts.device];
    this.deadzonePt = opts.deadzonePt ?? SWIPE_DEFAULTS.deadzonePt;
    this.rearmCooldownMs = opts.rearmCooldownMs ?? SWIPE_DEFAULTS.rearmCooldownMs;
    this.inputBufferMs = opts.inputBufferMs ?? SWIPE_DEFAULTS.inputBufferMs;
  }

  classify(x        , y        )           {
    if (pointInRect(x, y, this.layout.chuteLatch)) return "CHUTE_LATCH";
    if (pointInRect(x, y, this.layout.lampChain)) return "LAMP_CHAIN";
    if (pointInRect(x, y, this.layout.swipePad)) return "SWIPE_PAD";
    return "OTHER";
  }

  /** True while any finger is resting on the Swipe Pad (Watcher freeze check). */
  get handsOnPad()          {
    return this.padOwner !== null;
  }

  get latchHeld()          {
    return this.latchHolders.size > 0;
  }
  /**
   * v1.3 control gating. Optional callback returning { latch, chain } states
   * ("DISABLED" | "IDLE" | "LIVE"). Without it every control behaves as LIVE.
   */
  getControlState            = null;
  /** v1.3 chain pull threshold as a fraction of maxPull (app sets it from TUNING). */
  chainPullThreshold = 0.5;
  /** Current chain drag / spring-back offset in pt (downward, >= 0). */
  chainOffsetPt = 0;
  chainSpring = null;
  /** Fired chain pulls awaiting delivery, and chain input events. */
  controlState(name        )         {
    if (typeof this.getControlState !== "function") return "LIVE";
    const st = this.getControlState();
    return (st && st[name]) || "LIVE";
  }
  /** Set by the app from the lamp scale: 40 source px * lampW / 192. Null = layout fallback. */
  chainMaxPullOverride = null;
  get chainMaxPullPt()         {
    if (this.chainMaxPullOverride > 0) return this.chainMaxPullOverride;
    return Math.max(24, this.layout.lampChain.h * 0.5);
  }
  /** 0..1 visual chain pull (drag or spring-back). */
  get chainPullFrac()         {
    return Math.max(0, Math.min(1, this.chainOffsetPt / this.chainMaxPullPt));
  }

  get inputLocked()          {
    return this.locked;
  }

  touchStart(id        , x        , y        , t        )       {
    this.advance(t);
    const zone = this.classify(x, y);
    const touch        = {
      id, zone, downT: t, originX: x, originY: y, x, y, armed: true, firedDir: null, firedT: -Infinity,
      farX: x, farY: y, farProj: 0, lastX: x, lastY: y, lastT: t, speed: 0, turnedSinceFire: false,
      pausedSinceFire: false, startX: x, startY: y, moved: false,
    }         ;
    if (zone === "SWIPE_PAD") {
      if (this.padOwner !== null && this.padOwner !== id) {
        // Multi-touch isolation: secondary pad finger ignored for its whole life.
        touch.zone = "OTHER";
        (touch                                    ).ignoredPad = true;
        this.stats.ignoredPadTouches++;
        this.touches.set(id, touch);
        return;
      }
      this.padOwner = id;
      this.touches.set(id, touch);
      this.out.push({ type: "PAD_TOUCH_DOWN", t, touchId: id });
      return;
    }
    this.touches.set(id, touch);
    if (zone === "CHUTE_LATCH") {
      // v1.3: a DISABLED latch (crawler not in this shift) ignores the touch entirely.
      if (this.controlState("latch") === "DISABLED") {
        touch.zone = "INERT_LATCH";
        this.out.push({ type: "LATCH_IGNORED", t, touchId: id, reason: "DISABLED" });
        return;
      }
      this.latchHolders.add(id);
      this.out.push({ type: "LATCH_HOLD_START", t, touchId: id });
    }
    if (zone === "LAMP_CHAIN") {
      // v1.3: pull-chain is a downward drag. Only effective while the chain is LIVE.
      if (this.controlState("chain") !== "LIVE") {
        touch.zone = "INERT_CHAIN";
        (touch                          ).chainIgnored = false;
        return;
      }
      touch.zone = "CHAIN_DRAG";
      Object.assign(touch, { chainFired: false, chainProgress: 0 });
      this.chainSpring = null;
      this.chainOffsetPt = 0;
    }
  }

  touchMove(id        , x        , y        , t        )       {
    this.advance(t);
    const tc = this.touches.get(id);
    if (!tc) return;
    const dt = Math.max(0, t - tc.lastT);
    const step = Math.hypot(x - tc.lastX, y - tc.lastY);
    if (dt > 0) tc.speed = step / dt;
    tc.lastX = x; tc.lastY = y; tc.lastT = t;
    tc.x = x; tc.y = y;
    if (Math.hypot(x - tc.startX, y - tc.startY) >= this.deadzonePt) tc.moved = true;

    if (tc.zone === "CHAIN_DRAG") {
      this.updateChainDrag(tc, t);
      return;
    }
    if (tc.zone === "INERT_CHAIN") {
      if (!tc.chainIgnored && Math.hypot(x - tc.startX, y - tc.startY) >= this.deadzonePt) {
        tc.chainIgnored = true;
        this.out.push({ type: "PULL_CHAIN_IGNORED", t, touchId: id, reason: "NOT_LIVE" });
      }
      return;
    }
    if (tc.zone !== "SWIPE_PAD") {
      // Zone Isolation: touches that began outside the Swipe Pad never produce swipes,
      // and never activate a different control by dragging onto it.
      if (tc.zone !== "OTHER" && !this.inOwnControl(tc, x, y)) {
        // dragged off its own control: nothing else may claim it
      }
      if (tc.zone === "OTHER" && (pointInRect(x, y, this.layout.chuteLatch) || pointInRect(x, y, this.layout.lampChain))) {
        this.stats.zoneIsolationBlocks++;
      }
      return;
    }
    this.evaluateStroke(tc, t);
  }

  touchEnd(id        , t        , x         , y         )       {
    this.advance(t);
    const tc = this.touches.get(id);
    if (!tc) return;
    if (x !== undefined && y !== undefined) { tc.x = x; tc.y = y; }
    this.touches.delete(id);
    if (this.padOwner === id) {
      this.padOwner = null;
      this.out.push({ type: "PAD_TOUCH_UP", t, touchId: id });
      return;
    }
    if (tc.zone === "CHUTE_LATCH") {
      this.latchHolders.delete(id);
      this.out.push({ type: "LATCH_HOLD_END", t, touchId: id, heldMs: t - tc.downT });
      return;
    }
    if (tc.zone === "INERT_LATCH") return;
    if (tc.zone === "INERT_CHAIN") {
      // Tap or drag on a chain that is not LIVE: dead click, no pull.
      if (!tc.chainIgnored) {
        tc.chainIgnored = true;
        this.out.push({ type: "PULL_CHAIN_IGNORED", t, touchId: id, reason: "NOT_LIVE" });
      }
      return;
    }
    if (tc.zone === "CHAIN_DRAG") {
      if (x !== undefined && y !== undefined) this.updateChainDrag(tc, t, true);
      // v1.3: a tap or a drag released before the threshold never pulls; the chain springs back.
      if (!tc.chainFired) {
        this.out.push({ type: "CHAIN_PULL_CANCELLED", t, touchId: id, progress: tc.chainProgress ?? 0 });
      }
      this.chainSpring = { from: this.chainOffsetPt, t0: t, durMs: 180 };
      return;
    }
    if (!tc.moved) this.out.push({ type: "TAP_IGNORED", zone: tc.zone, t, touchId: id });
  }

  touchCancel(id        , t        )       {
    this.touchEnd(id, t);
  }

  /** Lock/unlock fold input (e.g., during the fold animation). Buffered swipes flush on unlock. */
  setInputLocked(locked         , t        )       {
    this.advance(t);
    if (this.locked && !locked) {
      this.locked = false;
      this.flushBuffer(t);
      return;
    }
    this.locked = locked;
  }

  /** Advance time without input (expires stale buffered swipes). */
  update(t        )       {
    this.advance(t);
  }
  /** v1.3: keyboard swipe routed through the same lock/buffer path as touch swipes. */
  keySwipe(direction           , t        , originX = 0, originY = 0)       {
    this.advance(t);
    this.emitSwipe(direction, t, { id: -1, originX, originY }         );
  }
  /** v1.3: chain spring-back animation; call every frame with a monotonic ms clock. */
  updateChainSpring(t        )       {
    const sp = this.chainSpring;
    if (!sp) return;
    const k = Math.max(0, Math.min(1, (t - sp.t0) / sp.durMs));
    // ease-out with a tiny overshoot feel
    const e = 1 - Math.pow(1 - k, 3);
    this.chainOffsetPt = sp.from * (1 - e);
    if (k >= 1) { this.chainOffsetPt = 0; this.chainSpring = null; }
  }
  /** Drop all active touches (e.g. when pausing) without firing anything. */
  cancelAllTouches()       {
    for (const id of [...this.latchHolders]) this.out.push({ type: "LATCH_HOLD_END", t: this.now, touchId: id, heldMs: 0 });
    if (this.chainOffsetPt > 0) this.chainSpring = { from: this.chainOffsetPt, t0: this.now, durMs: 180 };
    this.touches.clear();
    this.padOwner = null;
    this.latchHolders.clear();
  }

  /** Drain semantic events produced since the last drain. */
  drain()               {
    const e = this.out;
    this.out = [];
    return e;
  }

  reset()       {
    this.touches.clear();
    this.padOwner = null;
    this.latchHolders.clear();
    this.chainOffsetPt = 0;
    this.chainSpring = null;
    this.out = [];
    this.buffer = [];
    this.locked = false;
  }

  // ---- internals -------------------------------------------------------------
          updateChainDrag(tc       , t        , silent = false)       {
    const maxPull = this.chainMaxPullPt;
    const dy = Math.max(0, tc.y - tc.startY); // downward offset only
    const offset = Math.min(maxPull, dy);
    this.chainOffsetPt = offset;
    const progress = offset / maxPull;
    const prev = tc.chainProgress ?? 0;
    tc.chainProgress = progress;
    if (!silent && Math.abs(progress - prev) > 1e-4) {
      this.out.push({ type: "CHAIN_DRAG_PROGRESS", t, touchId: tc.id, progress });
    }
    const thr = Math.max(0.05, Math.min(1, Number(this.chainPullThreshold) || 0.5));
    if (!tc.chainFired && progress >= thr - 1e-9) {
      tc.chainFired = true; // one pull per gesture
      this.out.push({ type: "CHAIN_PULL_THRESHOLD", t, touchId: tc.id, progress });
    }
  }

          inOwnControl(tc       , x        , y        )          {
    if (tc.zone === "CHUTE_LATCH") return pointInRect(x, y, this.layout.chuteLatch);
    if (tc.zone === "LAMP_CHAIN") return pointInRect(x, y, this.layout.lampChain);
    return false;
  }

          advance(t        )       {
    if (t > this.now) this.now = t;
    // Drop buffered swipes that can no longer be delivered within the buffer window.
    if (this.locked && this.buffer.length) {
      const keep                     = [];
      for (const b of this.buffer) {
        if (this.now - b.t > this.inputBufferMs) {
          this.out.push({ type: "SWIPE_BUFFER_DROPPED", direction: b.direction, t: b.t });
          this.stats.bufferDropped++;
        } else keep.push(b);
      }
      this.buffer = keep;
    }
  }

          flushBuffer(t        )       {
    for (const b of this.buffer) {
      if (t - b.t <= this.inputBufferMs) {
        this.out.push({ type: "SWIPE", direction: b.direction, t: b.t, touchId: b.touchId, buffered: true, originX: b.originX, originY: b.originY });
      } else {
        this.out.push({ type: "SWIPE_BUFFER_DROPPED", direction: b.direction, t: b.t });
        this.stats.bufferDropped++;
      }
    }
    this.buffer = [];
  }

          emitSwipe(direction           , t        , tc       )       {
    this.stats.swipes++;
    if (this.locked) {
      this.buffer.push({ direction, t, touchId: tc.id, originX: tc.originX, originY: tc.originY });
      this.stats.buffered++;
      return;
    }
    this.out.push({ type: "SWIPE", direction, t, touchId: tc.id, buffered: false, originX: tc.originX, originY: tc.originY });
  }

          evaluateStroke(tc       , t        )       {
    if (tc.armed) {
      const dx = tc.x - tc.originX;
      const dy = tc.y - tc.originY;
      const dist = Math.hypot(dx, dy);
      if (dist < this.deadzonePt) return; // deadzone: ignore taps/jitter
      if (dist < this.thresholdPt) return;
      const dir = snapDirection(dx, dy, this.deadzonePt);
      if (!dir) return;
      this.emitSwipe(dir, t, tc);
      tc.armed = false;
      tc.firedDir = dir;
      tc.firedT = t;
      tc.farX = tc.x; tc.farY = tc.y;
      tc.farProj = 0;
      tc.turnedSinceFire = false;
      tc.pausedSinceFire = false;
      return;
    }

    // Disarmed: look for a re-arm condition.
    const dir = tc.firedDir             ;
    const [vx, vy] = DIR_VEC[dir];
    const proj = (tc.x - tc.farX) * vx + (tc.y - tc.farY) * vy;
    if (proj > 0) {
      // still travelling forward: move the "farthest point" along
      tc.farX += vx * proj;
      tc.farY += vy * proj;
    }
    const backward = -((tc.x - tc.farX) * vx + (tc.y - tc.farY) * vy);
    if (backward >= this.deadzonePt) {
      // (b) reversal — re-arm immediately, new origin = current point
      this.rearm(tc);
      return;
    }
    // Track turns/pauses for (c)
    const mvx = tc.x - tc.farX;
    const mvy = tc.y - tc.farY;
    const lateral = Math.hypot(mvx, mvy);
    if (lateral >= this.deadzonePt) {
      const along = mvx * vx + mvy * vy;
      const ang = (Math.atan2(Math.abs(mvx * vy - mvy * vx), along) * 180) / Math.PI;
      if (ang >= SWIPE_DEFAULTS.turnRearmDeg) tc.turnedSinceFire = true;
    }
    if (tc.speed < SWIPE_DEFAULTS.pauseSpeedPtPerMs) tc.pausedSinceFire = true;

    if (t - tc.firedT >= this.rearmCooldownMs && (tc.pausedSinceFire || tc.turnedSinceFire)) {
      // (c) cooldown elapsed and the stroke ended (pause) or changed direction (turn):
      // start a fresh stroke from here.
      this.rearm(tc);
      // fallthrough: the fresh stroke may already exceed threshold only from later moves
      return;
    }
    if (lateral >= this.thresholdPt) this.stats.doubleFirePrevented++;
  }

          rearm(tc       )       {
    tc.armed = true;
    tc.originX = tc.x;
    tc.originY = tc.y;
    tc.firedDir = null;
  }
}
