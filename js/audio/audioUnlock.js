/**
 * SPIN CYCLE — Web Audio / iOS Safari mobile audio unlock + lifecycle manager.
 *
 * iOS Safari (and WKWebView) start every AudioContext suspended and only allow
 * resume() from inside a user gesture. WebKit also adds a non-standard
 * "interrupted" state (phone call, Siri, app switch, lock screen) after which
 * the context does not always come back on its own. This manager:
 *   1. listens for the first gesture (touchstart / pointerdown / touchend / click),
 *   2. primes the iOS audio hardware with a 1-sample silent buffer,
 *   3. calls ctx.resume(),
 *   4. tracks locked | unlocking | running | interrupted | suspended,
 *   5. recovers on visibilitychange / pageshow / focus and on context statechange,
 *   6. persists mute + volume through an optional SettingsStore.
 */

                                                                                                                    

                                                                                                

export const UNLOCK_GESTURE_EVENTS                    = ["touchstart", "pointerdown", "touchend", "click"];

                                     
                                                                                                        
                                  
                                                                                     
                                                                    
                                                                          
                                    
                        
                                                                                
                                                                                                          
                                      
 

export class AudioUnlockManager {
           ctx                  ;
          stateValue                  ;
          opts                    ;
          gestureTarget                         = null;
          visibilityTarget                                                          = null;
          lifecycleTarget                         = null;
          gesturesAttached = false;
          lifecycleAttached = false;
          attached = false;
          unlockedOnce = false;
          resumeInFlight                          = null;
          primeCount = 0;
          lastPrime                          = null;
          mutedValue = false;
          volumeValue = 1;
          store                      ;
          gestureHandler                       ;
          visibilityHandler                       ;
          lifecycleHandler                       ;
          stateChangeHandler                       ;

  constructor(ctx                  , opts                     = {}) {
    this.ctx = ctx;
    this.opts = opts;
    this.store = opts.store ?? null;
    this.stateValue = ctx.state === "running" ? "running" : "locked";
    if (this.stateValue === "running") this.unlockedOnce = true;
    this.gestureHandler = () => {
      void this.unlock();
    };
    this.visibilityHandler = () => {
      const vs = this.visibilityTarget?.visibilityState;
      if (vs === undefined || vs === "visible") void this.recover();
    };
    this.lifecycleHandler = () => {
      void this.recover();
    };
    this.stateChangeHandler = () => {
      this.syncFromContext();
    };
    if (this.store) {
      const saved = this.store.load();
      if (saved) {
        if (typeof saved.muted === "boolean") this.mutedValue = saved.muted;
        const m = saved.levels?.master;
        if (typeof m === "number" && Number.isFinite(m)) this.volumeValue = clamp01(m);
      }
    }
  }

  get state()                   {
    return this.stateValue;
  }
  get isRunning()          {
    return this.stateValue === "running";
  }
  /** True once audio has been unlocked by a gesture at least once. */
  get hasUnlocked()          {
    return this.unlockedOnce;
  }
  get silentPrimesPlayed()         {
    return this.primeCount;
  }
  get muted()          {
    return this.mutedValue;
  }
  get volume()         {
    return this.volumeValue;
  }
  get isAttached()          {
    return this.attached;
  }

  /**
   * Attach gesture listeners to `target` and lifecycle listeners to the
   * configured document/window. Calling attach again moves the gesture
   * listeners to the new target.
   */
  attach(target                  )       {
    if (target && target !== this.gestureTarget) {
      this.removeGestureListeners();
      this.gestureTarget = target;
    } else if (!this.gestureTarget && this.opts.gestureTarget) {
      this.gestureTarget = this.opts.gestureTarget;
    }
    if (!this.lifecycleAttached) {
      const g = globalThis                                                                 ;
      this.visibilityTarget =
        this.opts.visibilityTarget ??
        (g.document && typeof (g.document                   ).addEventListener === "function"
          ? (g.document                                                  )
          : null);
      this.lifecycleTarget =
        this.opts.lifecycleTarget ?? (typeof g.addEventListener === "function" ? (globalThis                              ) : null);
      this.visibilityTarget?.addEventListener("visibilitychange", this.visibilityHandler);
      this.lifecycleTarget?.addEventListener("pageshow", this.lifecycleHandler);
      this.lifecycleTarget?.addEventListener("focus", this.lifecycleHandler);
      const ctxTarget = this.ctx                                       ;
      if (typeof ctxTarget.addEventListener === "function") ctxTarget.addEventListener("statechange", this.stateChangeHandler);
      this.lifecycleAttached = true;
    }
    this.attached = true;
    if (!(this.stateValue === "running" && (this.opts.detachGesturesWhenRunning ?? true))) this.addGestureListeners();
  }

  detach()       {
    this.removeGestureListeners();
    if (this.lifecycleAttached) {
      this.visibilityTarget?.removeEventListener("visibilitychange", this.visibilityHandler);
      this.lifecycleTarget?.removeEventListener("pageshow", this.lifecycleHandler);
      this.lifecycleTarget?.removeEventListener("focus", this.lifecycleHandler);
      const ctxTarget = this.ctx                                       ;
      if (typeof ctxTarget.removeEventListener === "function") ctxTarget.removeEventListener("statechange", this.stateChangeHandler);
      this.lifecycleAttached = false;
    }
    this.attached = false;
  }

  /**
   * Attempt to unlock. MUST be called synchronously from a user gesture handler
   * the first time on iOS. Idempotent: concurrent calls share one resume, and
   * calling while running resolves true without re-priming.
   */
  unlock()                   {
    if (this.ctx.state === "running") {
      this.unlockedOnce = true;
      this.setState("running");
      return Promise.resolve(true);
    }
    if (this.resumeInFlight) return this.resumeInFlight;
    if (this.stateValue === "locked" || this.stateValue === "suspended") this.setState("unlocking");
    this.primeWithSilentBuffer();
    let p               ;
    try {
      p = Promise.resolve(this.ctx.resume());
    } catch (err) {
      p = Promise.reject(err);
    }
    const flight = p.then(
      () => {
        this.resumeInFlight = null;
        if (this.ctx.state === "running") {
          this.unlockedOnce = true;
          this.setState("running");
          return true;
        }
        this.syncFromContext();
        return false;
      },
      () => {
        this.resumeInFlight = null;
        // Not allowed yet (no gesture) — fall back to waiting for a gesture.
        this.setState(this.unlockedOnce ? this.mapContextState() : "locked");
        this.rearmGestures();
        return false;
      },
    );
    this.resumeInFlight = flight;
    return flight;
  }

  /**
   * Lifecycle recovery (visibilitychange → visible, pageshow, focus). Only
   * attempts resume if audio was unlocked before; otherwise waits for a gesture.
   */
  recover()                   {
    this.syncFromContext(true);
    if (this.ctx.state === "running") return Promise.resolve(true);
    if (!this.unlockedOnce) {
      this.rearmGestures();
      return Promise.resolve(false);
    }
    return this.unlock();
  }

  /** Re-read ctx.state (e.g. from a polling loop) and update tracked state. */
  syncFromContext(silent = false)       {
    const mapped = this.mapContextState();
    if (mapped === "running") this.unlockedOnce = true;
    if (this.stateValue === "unlocking" && mapped !== "running") return;
    if (mapped !== this.stateValue) this.setState(mapped);
    if (mapped !== "running" && !silent) this.rearmGestures();
    if (mapped !== "running") this.rearmGestures();
  }

  setMuted(muted         )       {
    this.mutedValue = muted;
    this.persist();
  }
  toggleMute()          {
    this.setMuted(!this.mutedValue);
    return this.mutedValue;
  }
  setVolume(volume        )       {
    this.volumeValue = clamp01(volume);
    this.persist();
  }

  // ---- internals -------------------------------------------------------------

          mapContextState()                   {
    const s = this.ctx.state;
    if (s === "running") return "running";
    if (s === "interrupted") return "interrupted";
    if (s === "closed") return "suspended";
    return this.unlockedOnce ? "suspended" : "locked";
  }

          primeWithSilentBuffer()       {
    try {
      const buf = this.ctx.createBuffer(1, 1, this.ctx.sampleRate || 44100);
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.connect(this.ctx.destination);
      src.start(0);
      this.primeCount++;
      this.lastPrime = src;
    } catch {
      // Priming is best-effort; resume() is still attempted.
    }
  }

          setState(next                  )       {
    const prev = this.stateValue;
    if (prev === next) return;
    this.stateValue = next;
    if (next === "running" && (this.opts.detachGesturesWhenRunning ?? true)) this.removeGestureListeners();
    this.opts.onStateChange?.(next, prev);
  }

          rearmGestures()       {
    if (this.attached) this.addGestureListeners();
  }

          addGestureListeners()       {
    if (this.gesturesAttached || !this.gestureTarget) return;
    for (const ev of UNLOCK_GESTURE_EVENTS) this.gestureTarget.addEventListener(ev, this.gestureHandler, { passive: true });
    this.gesturesAttached = true;
  }

          removeGestureListeners()       {
    if (!this.gesturesAttached || !this.gestureTarget) return;
    for (const ev of UNLOCK_GESTURE_EVENTS) this.gestureTarget.removeEventListener(ev, this.gestureHandler);
    this.gesturesAttached = false;
  }

          persist()       {
    if (!this.store) return;
    const prev = this.store.load();
    this.store.save({
      muted: this.mutedValue,
      levels: { master: this.volumeValue, bed: 1, sfx: 1, threats: 1, ...(prev?.levels ?? {}), },
    });
    // master volume always reflects the latest setVolume
    const s = this.store.load();
    if (s?.levels && s.levels.master !== this.volumeValue) {
      this.store.save({ muted: this.mutedValue, levels: { ...s.levels, master: this.volumeValue } });
    }
  }
}

function clamp01(v        )         {
  return Math.max(0, Math.min(1, v));
}
