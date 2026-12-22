/**
 * SPIN CYCLE — Haptics engine.
 *
 * Implements every row of Elena's GDD §6.4 plus Marcus's REJECT_FLING, with
 * rhythms that stay recognizable by feel alone for muted play.
 *
 * Output priority: native iOS Core Haptics bridge (AHAP descriptors) →
 * Web Vibration API (navigator.vibrate) → silent no-op.
 */

             
            
              
                    
                
            
                
                    

                       
                 
                       
                 
                  
                  
                       
                    
               
                        
               
                 
                    
                   

/** Marcus's HAPTIC event patterns → haptic cues. */
export const MARCUS_HAPTIC_MAP                                             = {
  FOLD_SNAP: "VALID_SWIPE",
  STACK_THUD: "GARMENT_COMPLETED",
  ERROR_DOUBLE_BUZZ: "WRONG_SWIPE",
  STRIKE_THUD: "STRIKE_ADDED",
  REJECT_FLING: "REJECT_FLING",
  WATCHER_HEARTBEAT: "RED_BULB_HEARTBEAT",
};

                             
                                       
               
             
                    
                                                                     
                    
                                                                 
                     
 

                                   
                 
                
                      
                                
 

const tap = (atMs        , intensity        , sharpness        )             => ({ atMs, intensity, sharpness, durationMs: 0 });
const buzz = (atMs        , durationMs        , intensity        , sharpness        )             => ({ atMs, intensity, sharpness, durationMs });

export const HAPTIC_PATTERNS                                                = {
  VALID_SWIPE: { cue: "VALID_SWIPE", label: "Light tick", steps: [tap(0, 0.35, 0.6)] },
  GARMENT_COMPLETED: { cue: "GARMENT_COMPLETED", label: "Heavy thud", steps: [buzz(0, 45, 1.0, 0.2)] },
  WRONG_SWIPE: { cue: "WRONG_SWIPE", label: "Harsh double-buzz", steps: [buzz(0, 60, 0.9, 1.0), buzz(110, 60, 0.9, 1.0)] },
  STRIKE_ADDED: { cue: "STRIKE_ADDED", label: "Heavy thud + short buzz", steps: [buzz(0, 50, 1.0, 0.15), buzz(120, 90, 0.7, 0.8)] },
  REJECT_FLING: { cue: "REJECT_FLING", label: "Crisp flick", steps: [tap(0, 0.6, 1.0), tap(40, 0.25, 0.9)] },
  WATCHER_GLASS_TAP: { cue: "WATCHER_GLASS_TAP", label: "3 quick light taps", steps: [tap(0, 0.4, 0.8), tap(90, 0.4, 0.8), tap(180, 0.4, 0.8)] },
  CRAWLER_SCRAPE: { cue: "CRAWLER_SCRAPE", label: "1 long low rumble", steps: [buzz(0, 700, 0.65, 0.1)] },
  LAMP_BUZZ: { cue: "LAMP_BUZZ", label: "2 sharp clicks", steps: [tap(0, 0.8, 1.0), tap(140, 0.8, 1.0)] },
  RED_BULB_HEARTBEAT: {
    cue: "RED_BULB_HEARTBEAT",
    label: "Rising heartbeat pulse while lit",
    steps: [buzz(0, 60, 0.5, 0.2), buzz(140, 50, 0.4, 0.2)],
    loop: { intervalMs: 850 },
  },
  QUOTA_MET: { cue: "QUOTA_MET", label: "Slow, gentle double tap", steps: [tap(0, 0.35, 0.3), tap(320, 0.35, 0.3)] },
  TERMINATION: { cue: "TERMINATION", label: "One long heavy buzz", steps: [buzz(0, 900, 1.0, 0.5)] },
  TIMECARD_STAMP: { cue: "TIMECARD_STAMP", label: "Punch-clock double clunk", steps: [buzz(0, 35, 0.9, 0.4), tap(75, 0.6, 0.9)] },
  START_SWITCH: { cue: "START_SWITCH", label: "Heavy industrial toggle click", steps: [tap(0, 0.85, 1.0), buzz(25, 20, 0.65, 0.3)] },
  CHAIN_THRESHOLD: { cue: "CHAIN_THRESHOLD", label: "Single crisp ratchet tick", steps: [tap(0, 0.7, 1.0)] },
  WIDOW_CRAWL: { cue: "WIDOW_CRAWL", label: "Slow soft crawling buzz", steps: [buzz(0, 350, 0.35, 0.05), buzz(500, 350, 0.45, 0.05), buzz(1000, 350, 0.55, 0.05)] },
};

export const ALL_HAPTIC_CUES                       = Object.keys(HAPTIC_PATTERNS)               ;

/** Heartbeat gets stronger each beat while the Red Bulb stays lit. */
export const HEARTBEAT_RISE_PER_BEAT = 0.12;
export const HEARTBEAT_MAX_SCALE = 1.8;

/** Compact rhythm signature used to verify threat rhythms are distinct by feel. */
export function rhythmSignature(cue           )         {
  const p = HAPTIC_PATTERNS[cue];
  return (
    p.steps.map((s, i) => `${i > 0 ? `+${s.atMs - p.steps[i - 1] .atMs}` : ""}${s.durationMs > 0 ? `~${s.durationMs}` : "."}`).join("|") +
    (p.loop ? "|loop" : "")
  );
}

export function toAHAP(def                  , intensityScale = 1)              {
  const events                         = def.steps.map((s) => {
    const intensity = Math.min(1, s.intensity * intensityScale);
    const ev            = {
      Time: round3(s.atMs / 1000),
      EventType: s.durationMs > 0 ? "HapticContinuous" : "HapticTransient",
      EventParameters: [
        { ParameterID: "HapticIntensity", ParameterValue: round3(intensity) },
        { ParameterID: "HapticSharpness", ParameterValue: round3(s.sharpness) },
      ],
    };
    if (s.durationMs > 0) ev.EventDuration = round3(s.durationMs / 1000);
    return { Event: ev };
  });
  return { Version: 1, Pattern: events };
}

/** navigator.vibrate pattern: alternating [vibrate, pause, vibrate, ...] in ms. */
export function toVibrationPattern(def                  , intensityScale = 1)           {
  const out           = [];
  let cursor = 0;
  for (const s of def.steps) {
    const gap = Math.round(s.atMs - cursor);
    if (out.length === 0) {
      if (gap > 0) out.push(0, gap);
    } else if (gap > 0) {
      out.push(gap);
    } else if (out.length % 2 === 0) {
      out.push(1);
    }
    const base = s.durationMs > 0 ? s.durationMs : 12 + 28 * s.intensity;
    const len = Math.max(5, Math.round(base * Math.min(1.5, intensityScale) * (0.6 + 0.4 * s.intensity)));
    out.push(len);
    cursor = s.atMs + (s.durationMs > 0 ? s.durationMs : 0);
    // transient taps occupy their rendered length
    if (s.durationMs === 0) cursor = s.atMs + len;
  }
  return out;
}

                                                                

                                 
                    
                                         
                                   
                     
 

                                 
                 
                         
                
 

export class HapticsEngine {
          enabledValue         ;
          bridge                          ;
          vibration                      ;
          timers           ;
          heartbeatTimer          = null;
          heartbeatHandle          = null;
          heartbeatBeat = 0;
          heartbeatActive = false;
          logEntries                   = [];

  constructor(opts                 = {}) {
    this.enabledValue = opts.enabled ?? true;
    this.bridge = opts.coreHaptics ?? null;
    if (opts.vibration !== undefined) {
      this.vibration = opts.vibration;
    } else {
      const nav = (globalThis                                                                              ).navigator;
      this.vibration = nav && typeof nav.vibrate === "function" ? { vibrate: (p) => nav.vibrate .call(nav, p) } : null;
    }
    this.timers = opts.timers ?? {
      setTimeout: (fn, ms) => setTimeout(fn, ms),
      clearTimeout: (h) => clearTimeout(h                                 ),
    };
  }

  get enabled()          {
    return this.enabledValue;
  }

  get backend()                {
    if (this.bridge) {
      try {
        if (this.bridge.isSupported()) return "core-haptics";
      } catch {
        /* fall through */
      }
    }
    if (this.vibration) return "vibrate";
    return "none";
  }

  get heartbeatRunning()          {
    return this.heartbeatActive;
  }
  get heartbeatBeats()         {
    return this.heartbeatBeat;
  }
  get log()                            {
    return this.logEntries;
  }
  clearLog()       {
    this.logEntries = [];
  }

  setEnabled(enabled         )       {
    this.enabledValue = enabled;
    if (!enabled) this.stopAll();
  }

  setCoreHapticsBridge(bridge                          )       {
    this.bridge = bridge;
  }

  /** Play a cue. RED_BULB_HEARTBEAT starts the rising loop. Returns false if nothing was output. */
  play(cue           )          {
    if (cue === "RED_BULB_HEARTBEAT") return this.startHeartbeat();
    if (!this.enabledValue) return false;
    return this.output(HAPTIC_PATTERNS[cue], 1);
  }

  playMarcus(pattern               )          {
    return this.play(MARCUS_HAPTIC_MAP[pattern]);
  }

  startHeartbeat()          {
    this.stopHeartbeat();
    if (!this.enabledValue) return false;
    this.heartbeatActive = true;
    this.heartbeatBeat = 0;
    const def = HAPTIC_PATTERNS.RED_BULB_HEARTBEAT;
    const backend = this.backend;
    if (backend === "core-haptics" && this.bridge?.startLoop) {
      this.heartbeatHandle = this.bridge.startLoop(toAHAP(def), def.cue, def.loop .intervalMs);
      this.logEntries.push({ cue: def.cue, backend, beat: 0 });
      return true;
    }
    this.beat();
    return backend !== "none";
  }

  stopHeartbeat()       {
    if (this.heartbeatTimer !== null) {
      this.timers.clearTimeout(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    if (this.heartbeatHandle !== null) {
      this.bridge?.stopLoop?.(this.heartbeatHandle);
      this.heartbeatHandle = null;
    }
    this.heartbeatActive = false;
  }

  /** Stop all loops/timers and release resources. Safe to call repeatedly. */
  dispose()       {
    this.stopAll();
  }

  stopAll()       {
    this.stopHeartbeat();
    if (this.bridge?.stopAll) this.bridge.stopAll();
    if (this.vibration) {
      try {
        this.vibration.vibrate(0);
      } catch {
        /* noop */
      }
    }
  }

          beat()       {
    if (!this.heartbeatActive || !this.enabledValue) return;
    const def = HAPTIC_PATTERNS.RED_BULB_HEARTBEAT;
    const scale = Math.min(HEARTBEAT_MAX_SCALE, 1 + HEARTBEAT_RISE_PER_BEAT * this.heartbeatBeat);
    this.output(def, scale, this.heartbeatBeat);
    this.heartbeatBeat++;
    this.heartbeatTimer = this.timers.setTimeout(() => {
      this.heartbeatTimer = null;
      this.beat();
    }, def.loop .intervalMs);
  }

          output(def                  , scale        , beat         )          {
    const backend = this.backend;
    try {
      if (backend === "core-haptics") {
        this.bridge .playPattern(toAHAP(def, scale), def.cue);
      } else if (backend === "vibrate") {
        this.vibration .vibrate(toVibrationPattern(def, scale));
      } else {
        return false;
      }
    } catch {
      return false;
    }
    this.logEntries.push(beat === undefined ? { cue: def.cue, backend } : { cue: def.cue, backend, beat });
    return true;
  }
}

function round3(v        )         {
  return Math.round(v * 1000) / 1000;
}
