/**
 * SPIN CYCLE — Event router.
 *
 * Consumes Marcus's GameEvent[] (exactly what GameEngine.drain() returns) and
 * drives the SoundscapeEngine, the HapticsEngine and the Visual Audio Cue
 * edge-pulse signals (GDD §7.3).
 *
 * De-duplication: Marcus emits a HAPTIC event alongside the semantic event for
 * valid swipes, completions, wrong swipes, rejects, strikes and the Red Bulb.
 * Haptics are therefore driven ONLY by HAPTIC events (plus threat / state events
 * that have no HAPTIC twin), while sound is driven ONLY by semantic events.
 */

             
             
            
            
              
                 
                
                  
                    
import { VISUAL_CUE_MAP } from "./types.js";
                                                                 
                                                             

                                
                                       
                                 
                            
                                                                                                        
                         
                                              
                                                                                           
                              
 

                              
                                                          
                  
                       
                           
 

export class SpinCycleAudioRouter {
           soundscape                         ;
           haptics                      ;
          visualEnabled         ;
          mirror         ;
          onVisualCue                                        ;
          visualQueue                   = [];
          routeLog                = [];
          state            = "BOOT_CRT";
          surgeHour        ;
          chainRattleAt = 0;

  constructor(opts                = {}) {
    this.soundscape = opts.soundscape ?? null;
    this.haptics = opts.haptics ?? null;
    this.visualEnabled = opts.visualAudioCues ?? false;
    this.mirror = opts.handedMirror ?? false;
    this.onVisualCue = opts.onVisualCue ?? null;
    this.surgeHour = opts.surgeFromClockHour ?? 5;
    this.soundscape?.setHandedMirror(this.mirror);
  }

  get currentState()            {
    return this.state;
  }
  get visualAudioCuesEnabled()          {
    return this.visualEnabled;
  }
  setVisualAudioCues(enabled         )       {
    this.visualEnabled = enabled;
    if (!enabled) this.visualQueue = [];
  }
  setHandedMirror(mirrored         )       {
    this.mirror = mirrored;
    this.soundscape?.setHandedMirror(mirrored);
  }
  get log()                         {
    return this.routeLog;
  }

  /** Route a batch, e.g. router.handle(engine.drain()). Returns visual cues emitted by this batch. */
  handle(events                      )                   {
    const out                   = [];
    for (const e of events) out.push(...this.handleEvent(e));
    return out;
  }

  handleEvent(e           )                   {
    const rec              = { event: e.type, cues: [], haptics: [], visual: [] };
    const s = this.soundscape;
    const h = this.haptics;
    const cue = (c         , o                                            ) => {
      s?.play(c, o ?? {});
      rec.cues.push(c);
    };
    const hap = (c           ) => {
      if (h) {
        h.play(c);
        rec.haptics.push(c);
      }
    };
    const vis = (source                 , kind               , pulses        , durationMs        ) => {
      if (!this.visualEnabled) return;
      const map = VISUAL_CUE_MAP[source];
      let edge = map.edge;
      if (this.mirror && edge === "left") edge = "right";
      else if (this.mirror && edge === "right") edge = "left";
      const v                 = { type: "VISUAL_AUDIO_CUE", edge, source, shape: map.shape, kind, pulses, durationMs, t: e.t };
      rec.visual.push(v);
      this.visualQueue.push(v);
      this.onVisualCue?.(v);
    };

    switch (e.type) {
      case "STATE_CHANGED":
        this.onState(e.to, rec, cue);
        this.state = e.to;
        break;
      case "GARMENT_SPAWNED":
        if (e.garment.contaminated) {
          cue("CONTAMINATION_BUZZ");
          vis("CONTAMINATION", "CONTAMINATION", 4, 720);
        }
        break;
      case "FOLD_STEP_OK":
        cue("CLOTH_SNAP", { pitchStep: e.pitchStep });
        break;
      case "GARMENT_FOLDED":
        cue("BASKET_THUD");
        break;
      case "GARMENT_REJECTED":
        cue("REJECT_FLING");
        break;
      case "WRONG_SWIPE":
        cue("WRONG_SWIPE");
        break;
      case "STRIKE":
        cue("STRIKE");
        s?.setStrikeCount(e.strikes);
        break;
      case "CHUTE_OVERFLOW":
        cue("CHUTE_OVERFLOW");
        break;
      case "FLOW_RELIEF":
        cue("FLOW_RELIEF");
        break;
      case "DEATH":
        this.onDeath(e.cause, rec);
        break;
      case "SHIFT_CLEARED":
        cue("SHIFT_CLEAR_CHIME");
        hap("QUOTA_MET");
        s?.setOvertime(false);
        break;
      // v1.4 Night Wages
      case "OVERTIME_STARTED":
        cue("QUOTA_MET_BELL");
        hap("QUOTA_MET");
        s?.setOvertime(true);
        break;
      case "PAY_DOCKED":
        cue("WAGE_DOCK");
        break;
      case "GARMENT_DROPPED":
        cue("CLOTH_SLUMP");
        break;
      case "PAY_BANKED":
        cue("PAY_BANKED");
        break;
      case "CAREER_MEMO_UNLOCKED":
        cue("MEMO_UNLOCK");
        break;
      case "PAY_EARNED":
        // deliberately silent: folds already play CLOTH_SNAP + BASKET_THUD
        break;
      case "WIDOW_STAGE":
      case "WIDOW_RETREAT":
      case "WIDOW_JUMPSCARE":
        this.onWidow(e, cue, hap, vis);
        break;
      // v1.3 pause: duck gameplay buses (reason MENU | VISIBILITY | BLUR)
      case "GAME_PAUSED":
        s?.setPaused(true);
        break;
      case "GAME_RESUMED":
        s?.setPaused(false);
        break;
      // v1.3 Hands-On control feedback (accepted at top level or as THREAT sub-events)
      case "LATCH_IGNORED":
      case "PULL_CHAIN_IGNORED":
      case "CHAIN_DRAG_PROGRESS":
      case "CHAIN_PULL_THRESHOLD":
      case "CHAIN_PULL_CANCELLED":
        this.onControl(e, cue, hap);
        break;
      case "HAPTIC":
        hap(hapticFor(e.pattern));
        break;
      case "THREAT":
        rec.event = `THREAT:${e.event.type}`;
        this.onThreat(e.event, rec, cue, hap, vis);
        break;
      // No audio of their own (covered by other events or purely visual):
      case "GARMENT_ON_TABLE":
      case "OVERTIME_UNLOCKED":
      case "FREEZE_VIOLATION":
      case "JUICE":
      case "INPUT":
        break;
    }
    this.routeLog.push(rec);
    if (this.routeLog.length > 1024) this.routeLog.shift();
    return rec.visual;
  }

  /** Stop heartbeat timers, loops and the bed. Safe to call repeatedly. */
  dispose()       {
    this.haptics?.dispose();
    this.soundscape?.dispose();
    this.visualQueue = [];
  }

  /** Drain visual cues accumulated since the last drain (for renderers that poll). */
  drainVisualCues()                   {
    const q = this.visualQueue;
    this.visualQueue = [];
    return q;
  }

  /** v1.2 Tactile Timecard Ritual cue (Shift 1 Intake / Shift Clear punch). */
  playTimecardStamp()       {
    this.soundscape?.play("TIMECARD_STAMP");
    this.haptics?.play("TIMECARD_STAMP");
  }

  /** v1.2 §5 Trigger the 0.35–0.45s dead-silence beat inside existing warning lead time. */
  triggerPreScareSilence(durationS         )       {
    this.soundscape?.triggerPreScareSilence(durationS);
  }

  /** v1.3 Inert-control dead click and pull-chain drag audio. */
  onControl(ev     , cue                      , hap                        )       {
    switch (ev.type) {
      case "LATCH_IGNORED":
      case "PULL_CHAIN_IGNORED":
        cue("DEAD_CLICK");
        break;
      case "CHAIN_DRAG_PROGRESS": {
        const p = Math.max(0, Math.min(1, Number(ev.progress ?? ev.value ?? 0) || 0));
        // one rattle grain per ~8% of pull travel (throttled; no spam while holding still)
        if (p >= this.chainRattleAt + 0.08) {
          cue("CHAIN_RATTLE", { progress: p });
          this.chainRattleAt = p;
        } else if (p < this.chainRattleAt - 0.08) {
          this.chainRattleAt = p;
        }
        break;
      }
      case "CHAIN_PULL_THRESHOLD":
        cue("CHAIN_RATCHET");
        hap("CHAIN_THRESHOLD");
        this.chainRattleAt = 0;
        break;
      case "CHAIN_PULL_CANCELLED":
        cue("CHAIN_SPRINGBACK");
        this.chainRattleAt = 0;
        break;
    }
  }

  /** v1.4 Lint Widow (lights-out threat). Grace period is silent by design. */
  onWidow(ev     , cue                      , hap                        , vis     )       {
    const s = this.soundscape;
    switch (ev.type) {
      case "WIDOW_STAGE": {
        // Build 4: stages can be 750 ms after a missed flicker; size the cue to the stage and cut the previous one
        const ms = Math.max(400, Math.min(3000, Number(ev.durationMs) || 1500));
        s?.stopWidow(0.03);
        if (Number(ev.stage) >= 2) {
          cue("WIDOW_BREATH", { duration: ms / 1000 });
          vis("WIDOW", "WIDOW_STAGE2", 3, ms);
        } else {
          cue("WIDOW_DRAG", { duration: ms / 1000 });
          vis("WIDOW", "WIDOW_STAGE1", 2, ms);
        }
        hap("WIDOW_CRAWL");
        break;
      }
      case "WIDOW_RETREAT":
        cue("WIDOW_RETREAT_SCUTTLE");
        break;
      case "WIDOW_JUMPSCARE":
        // the sting itself plays once from DEATH (cause LIGHTS_OUT)
        s?.stopWidow(0.02);
        break;
    }
  }

  /** v1.4 Pay stub tally on the shift-clear card: one register tick per line, then ka-ching. */
  playPayStubTally(lines = 5)       {
    this.soundscape?.play("PAY_STUB_TALLY", { count: lines });
  }

  /** v1.4 WAGES WITHHELD stamp under the death card. */
  playWagesWithheld()       {
    this.soundscape?.play("WAGES_WITHHELD");
  }

  /** v1.4 per-shift bed variation (1..5; Endless passes 5 or higher). */
  setShift(n        )       {
    this.soundscape?.setShift(n);
  }

  /** v1.3 Light menu-button tick. */
  playUiTick()       {
    this.soundscape?.play("UI_TICK");
  }

  /** v1.3 Duck gameplay buses while paused. */
  setPaused(paused         )       {
    this.soundscape?.setPaused(paused);
  }

  /** v1.2 Tactile Start Switch clack cue. */
  playStartSwitch()       {
    this.soundscape?.play("START_SWITCH");
    this.haptics?.play("START_SWITCH");
  }

  /** Per-frame tick: keeps loops scheduled and releases ducking. */
  tick()       {
    this.soundscape?.tick();
  }

  /**
   * Host hook for the 5 AM surge. Marcus's engine exposes no surge event, so the
   * host calls this (or forwards snapshot().shiftClock via setShiftClock).
   */
  setSurge(active         )       {
    this.soundscape?.setSurge(active);
  }

  /** Forward the cosmetic CRT clock ("4:59 AM", "5:00 AM"); surge engages from 5:00 AM. */
  setShiftClock(clock        )          {
    const m = /^\s*(\d{1,2}):(\d{2})\s*AM/i.exec(clock);
    if (!m) return false;
    const hour = Number(m[1]);
    const h24 = hour === 12 ? 0 : hour;
    const active = h24 >= this.surgeHour && h24 < 6;
    // Build 3: trap tension is gone, so the washer now speeds up with the shift clock (12:00 AM → 6:00 AM)
    if (h24 < 6) this.soundscape?.setTension(((h24 * 60 + Number(m[2])) / 360) * 100);
    this.setSurge(active);
    return active;
  }

          onState(to           , rec             , cue                                                 )       {
    const s = this.soundscape;
    switch (to) {
      case "BOOT_CRT":
        cue("CRT_STATIC", { duration: 0.8 });
        s?.stopBed();
        s?.startMenuAmbience();
        s?.stopAllLoops();
        this.haptics?.stopHeartbeat();
        s?.setSurge(false);
        break;
      case "SHIFT_BRIEFING":
        cue("CRT_STATIC", { duration: 0.4 });
        cue("CRT_TYPING", { duration: 1.2 });
        s?.stopBed();
        s?.startMenuAmbience();
        break;
      case "SHIFT_ACTIVE":
        s?.setTension(0);
        s?.setStrikeCount(0);
        s?.setLampStress(0);
        s?.setOvertime(false);
        s?.stopWidow(0);
        s?.stopMenuAmbience(0.3);
        s?.startBed();
        cue("SHIFT_START_STINGER");
        break;
      case "SHIFT_CLEAR":
        // SHIFT_CLEARED (same batch) plays the chime + quota haptic.
        s?.stopBed(0.8);
        s?.stopAllLoops();
        this.haptics?.stopHeartbeat();
        cue("CRT_TYPING", { duration: 0.8 });
        break;
      case "JUMPSCARE_DEATH":
        // DEATH (same batch, earlier) plays the sting + termination haptic.
        s?.stopBed(0.2);
        s?.setOvertime(false);
        break;
      case "RETRY_OR_MENU":
        cue("CRT_STATIC", { duration: 0.5 });
        cue("CRT_TYPING", { duration: 0.9 });
        s?.stopAllLoops();
        s?.startMenuAmbience();
        this.haptics?.stopHeartbeat();
        break;
      case "ENDLESS_OVERTIME":
        cue("CRT_STATIC", { duration: 0.4 });
        cue("CRT_TYPING", { duration: 1.0 });
        break;
    }
    void rec;
  }

          onDeath(cause            , rec             )       {
    const s = this.soundscape;
    s?.stopAllLoops();
    this.haptics?.stopHeartbeat();
    if (s) rec.cues.push(s.playJumpscare(cause));
    if (this.haptics) {
      this.haptics.play("TERMINATION");
      rec.haptics.push("TERMINATION");
    }
  }

          onThreat(
    ev             ,
    rec             ,
    cue                      ,
    hap                        ,
    vis                                                                                            ,
  )       {
    const s = this.soundscape;
    switch (ev.type) {
      case "LAMP_FLICKER":
        cue("LAMP_BZZT_POP");
        hap("LAMP_BUZZ");
        s?.setLampStress(0.6);
        vis("LAMP", "LAMP_FLICKER", 2, 2000);
        break;
      case "LAMP_BLACKOUT":
        cue("LAMP_BZZT_POP");
        hap("LAMP_BUZZ");
        s?.setLampStress(1);
        vis("LAMP", "LAMP_BLACKOUT", 2, 1200);
        break;
      case "LAMP_RELIGHT_START":
        cue("LAMP_CLACK");
        cue("LAMP_RELIGHT");
        break;
      case "LAMP_LIT":
        s?.setLampStress(0);
        break;
      case "WATCHER_STAGE":
        if (ev.stage === 2) {
          cue("WATCHER_GLASS_TAP");
          hap("WATCHER_GLASS_TAP");
          vis("WATCHER", "WATCHER_GLASS_TAP", 3, 500);
        }
        // Stage 3 audio is played here; its heartbeat haptic comes from Marcus's HAPTIC WATCHER_HEARTBEAT.
        if (ev.stage === 3) {
          cue("WATCHER_RED_BULB");
          vis("WATCHER", "WATCHER_RED_BULB", 1, 1500);
        }
        if (ev.stage === 0) {
          s?.stopWatcherTone();
          this.haptics?.stopHeartbeat();
        }
        break;
      case "WATCHER_STAGE3_WARNING": {
        // Build 3: emitted leadMs before stage 3 begins
        const lead = Math.max(0.4, Math.min(1.5, (Number(ev.leadMs) || 1000) / 1000));
        cue("WATCHER_PRE_FREEZE", { duration: lead });
        hap("WATCHER_GLASS_TAP");
        vis("WATCHER", "WATCHER_GLASS_TAP", 3, Math.round(lead * 1000));
        break;
      }
      case "WATCHER_STAGE3_END":
        s?.stopWatcherTone();
        this.haptics?.stopHeartbeat();
        break;
      case "CRAWLER_WARNING":
        cue("CRAWLER_SCRAPE");
        hap("CRAWLER_SCRAPE");
        vis("CRAWLER", "CRAWLER_WARNING", 1, 3000);
        break;
      case "CRAWLER_CRITICAL":
        s?.startLoop("CRAWLER_CRITICAL_RATTLE");
        rec.cues.push("CRAWLER_CRITICAL_RATTLE");
        vis("CRAWLER", "CRAWLER_CRITICAL", 3, 2500);
        break;
      case "CRAWLER_RETREAT":
        cue("CRAWLER_RETREAT_THUD");
        break;
      // Deaths: the jumpscare sting is played once from DEATH.
      case "CRAWLER_JUMPSCARE":
      case "WATCHER_JUMPSCARE":
        s?.stopLoop("CRAWLER_CRITICAL_RATTLE");
        s?.stopWatcherTone();
        this.haptics?.stopHeartbeat();
        break;
      case "LATCH_IGNORED":
      case "PULL_CHAIN_IGNORED":
      case "CHAIN_DRAG_PROGRESS":
      case "CHAIN_PULL_THRESHOLD":
      case "CHAIN_PULL_CANCELLED":
        this.onControl(ev, cue, hap);
        break;
      case "WIDOW_STAGE":
      case "WIDOW_RETREAT":
      case "WIDOW_JUMPSCARE":
        this.onWidow(ev, cue, hap, vis);
        break;
      case "LATCH_HOLD_PROGRESS":
      case "GUARDRAIL_DELAYED":
        break;
    }
  }
}

function hapticFor(p                                    )            {
  switch (p) {
    case "FOLD_SNAP":
      return "VALID_SWIPE";
    case "STACK_THUD":
      return "GARMENT_COMPLETED";
    case "ERROR_DOUBLE_BUZZ":
      return "WRONG_SWIPE";
    case "STRIKE_THUD":
      return "STRIKE_ADDED";
    case "REJECT_FLING":
      return "REJECT_FLING";
    case "WATCHER_HEARTBEAT":
      return "RED_BULB_HEARTBEAT";
  }
}
