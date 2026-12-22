/**
 * SPIN CYCLE — Frequency-separated procedural Web Audio synthesizer.
 *
 * Zero external audio files: every cue is synthesized from oscillators and
 * generated noise buffers, so the package ships no assets.
 *
 * Bus architecture:
 *   [bedBus] ─┐
 *   [coreBus]─┼─► masterGain ─► limiter ─► destination
 *   [threatBus]┤
 *   [uiBus]  ─┘
 *
 * coreBus is automatically ducked by ~3 dB while any threat tell plays and
 * releases smoothly afterwards (GDD §7.1).
 */

             
                  
                   
                
             
             
             
           
               
              
                 
            
                    

// ---------------------------------------------------------------------------
// Frequency-band metadata (GDD §7.1)
// ---------------------------------------------------------------------------

export const SOUND_BANDS = {
  BED_FLUORESCENT_HUM: { id: "BED_FLUORESCENT_HUM", layer: "bed", label: "60 Hz fluorescent hum", lowHz: 50, highHz: 120 },
  BED_WASHER_THUMP: { id: "BED_WASHER_THUMP", layer: "bed", label: "Distant washer thump", lowHz: 60, highHz: 200 },
  CORE_CLOTH_SNAP: { id: "CORE_CLOTH_SNAP", layer: "core", label: "Cloth snap per swipe", lowHz: 1000, highHz: 4000 },
  CORE_BASKET_THUD: { id: "CORE_BASKET_THUD", layer: "core", label: "Garment-to-basket thud", lowHz: 150, highHz: 400 },
  THREAT_CRAWLER: { id: "THREAT_CRAWLER", layer: "threat", label: "Crawler metallic scrape/clank (gritty)", lowHz: 200, highHz: 800 },
  THREAT_CONTAMINATION: { id: "THREAT_CONTAMINATION", layer: "threat", label: "Contamination wet pulsing buzz", lowHz: 850, highHz: 1250 },
  THREAT_WATCHER_RED_BULB: { id: "THREAT_WATCHER_RED_BULB", layer: "threat", label: "Red Bulb click + eerie tone", lowHz: 1800, highHz: 2300 },
  THREAT_WATCHER_GLASS_TAP: { id: "THREAT_WATCHER_GLASS_TAP", layer: "threat", label: "Watcher wet tap-tap-tap on glass", lowHz: 3000, highHz: 6000 },
  THREAT_LAMP: { id: "THREAT_LAMP", layer: "threat", label: "Lamp electrical bzzzt-pop (broadband transient)", lowHz: 20, highHz: 20000, broadband: true },
  THREAT_WIDOW: { id: "THREAT_WIDOW", layer: "threat", label: "Lint Widow wet fibrous drag / breath", lowHz: 1300, highHz: 1750 },
  NARRATIVE_CRT: { id: "NARRATIVE_CRT", layer: "narrative", label: "CRT static + typing clicks", lowHz: 2000, highHz: 5000 },
  RELEASE_CHIME: { id: "RELEASE_CHIME", layer: "release", label: "6:00 AM bell chime", lowHz: 500, highHz: 2600 },
}                                             ;

                                                   

/**
 * Threat tells that carry a frequency identity and must never share a band.
 * The lamp is excluded: the GDD defines it as a broadband transient, separated
 * by timbre/time instead of band.
 */
export const SEPARATED_THREAT_BANDS                         = [
  "THREAT_CRAWLER",
  "THREAT_CONTAMINATION",
  "THREAT_WATCHER_RED_BULB",
  "THREAT_WATCHER_GLASS_TAP",
  "THREAT_WIDOW",
];

                              
            
            
 

/** Returns every pair of bands (by id) whose [low, high] ranges intersect. */
export function findBandOverlaps(ids                         = SEPARATED_THREAT_BANDS)                {
  const out                = [];
  for (let i = 0; i < ids.length; i++) {
    for (let j = i + 1; j < ids.length; j++) {
      const a = SOUND_BANDS[ids[i] ]             ;
      const b = SOUND_BANDS[ids[j] ]             ;
      if (a.lowHz < b.highHz && b.lowHz < a.highHz) out.push({ a: a.id, b: b.id });
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Cue catalogue
// ---------------------------------------------------------------------------

                     
                
                 
                  
                 
            
                 
                    
                       
                      
                    
                             
                          
                   
                
                  
                        
                
                
                       
                       
                             
                             
                             
                            
                    
                  
                       

                                                       

                          
               
                           
                                     
                   
                                                        
                      
                 
 

export const CUE_INFO                                     = {
  CLOTH_SNAP: { bus: "core", band: "CORE_CLOTH_SNAP", duration: 0.07, threatTell: false },
  BASKET_THUD: { bus: "core", band: "CORE_BASKET_THUD", duration: 0.24, threatTell: false },
  REJECT_FLING: { bus: "core", band: null, duration: 0.24, threatTell: false },
  WRONG_SWIPE: { bus: "core", band: null, duration: 0.21, threatTell: false },
  STRIKE: { bus: "core", band: null, duration: 0.42, threatTell: false },
  FLOW_RELIEF: { bus: "core", band: null, duration: 0.6, threatTell: false },
  CHUTE_OVERFLOW: { bus: "core", band: null, duration: 0.5, threatTell: false },
  WATCHER_GLASS_TAP: { bus: "threat", band: "THREAT_WATCHER_GLASS_TAP", duration: 0.5, threatTell: true },
  // Build 3: lead-in before stage 3 (accelerating taps + bulb filament warming up)
  WATCHER_PRE_FREEZE: { bus: "threat", band: "THREAT_WATCHER_GLASS_TAP", duration: 1.0, threatTell: true },
  WATCHER_RED_BULB: { bus: "threat", band: "THREAT_WATCHER_RED_BULB", duration: 1.2, threatTell: true },
  CRAWLER_SCRAPE: { bus: "threat", band: "THREAT_CRAWLER", duration: 0.95, threatTell: true },
  CRAWLER_CRITICAL_RATTLE: { bus: "threat", band: "THREAT_CRAWLER", duration: 2.5, threatTell: true, loop: true },
  CRAWLER_RETREAT_THUD: { bus: "threat", band: "THREAT_CRAWLER", duration: 0.45, threatTell: false },
  LAMP_BZZT_POP: { bus: "threat", band: "THREAT_LAMP", duration: 0.32, threatTell: true },
  LAMP_CLACK: { bus: "threat", band: "THREAT_LAMP", duration: 0.16, threatTell: false },
  LAMP_RELIGHT: { bus: "bed", band: "BED_FLUORESCENT_HUM", duration: 0.6, threatTell: false },
  CONTAMINATION_BUZZ: { bus: "threat", band: "THREAT_CONTAMINATION", duration: 0.72, threatTell: true },
  CRT_STATIC: { bus: "ui", band: "NARRATIVE_CRT", duration: 0.5, threatTell: false },
  CRT_TYPING: { bus: "ui", band: "NARRATIVE_CRT", duration: 0.9, threatTell: false },
  SHIFT_CLEAR_CHIME: { bus: "ui", band: "RELEASE_CHIME", duration: 2.4, threatTell: false },
  JUMPSCARE_WATCHER: { bus: "threat", band: null, duration: 1.3, threatTell: false },
  JUMPSCARE_CHUTE_CRAWLER: { bus: "threat", band: null, duration: 1.3, threatTell: false },
  JUMPSCARE_THREE_STRIKES: { bus: "threat", band: null, duration: 1.3, threatTell: false },
  JUMPSCARE_OVERFLOW_TRAP: { bus: "threat", band: null, duration: 1.4, threatTell: false },
  JUMPSCARE_QUOTA_MISSED: { bus: "threat", band: null, duration: 1.6, threatTell: false },
  TIMECARD_STAMP: { bus: "ui", band: null, duration: 0.28, threatTell: false },
  START_SWITCH: { bus: "ui", band: null, duration: 0.18, threatTell: false },
  SURGE_CLOCK_TICK: { bus: "bed", band: null, duration: 0.05, threatTell: false },
  // v1.3 Hands-On
  UI_TICK: { bus: "ui", band: null, duration: 0.05, threatTell: false },
  DEAD_CLICK: { bus: "ui", band: null, duration: 0.06, threatTell: false },
  CHAIN_RATTLE: { bus: "threat", band: null, duration: 0.09, threatTell: false },
  CHAIN_RATCHET: { bus: "threat", band: null, duration: 0.07, threatTell: false },
  CHAIN_SPRINGBACK: { bus: "threat", band: null, duration: 0.32, threatTell: false },
  // v1.4 Night Wages
  PAY_STUB_TALLY: { bus: "ui", band: null, duration: 1.2, threatTell: false },
  WAGE_DOCK: { bus: "ui", band: null, duration: 0.3, threatTell: false },
  WAGES_WITHHELD: { bus: "ui", band: null, duration: 0.45, threatTell: false },
  PAY_BANKED: { bus: "ui", band: null, duration: 0.6, threatTell: false },
  MEMO_UNLOCK: { bus: "ui", band: null, duration: 1.0, threatTell: false },
  QUOTA_MET_BELL: { bus: "ui", band: null, duration: 1.4, threatTell: false },
  CLOTH_SLUMP: { bus: "core", band: null, duration: 0.3, threatTell: false },
  SHIFT_START_STINGER: { bus: "ui", band: null, duration: 1.2, threatTell: false },
  SURGE_STINGER: { bus: "ui", band: null, duration: 1.8, threatTell: false },
  WIDOW_DRAG: { bus: "threat", band: "THREAT_WIDOW", duration: 1.5, threatTell: true },
  WIDOW_BREATH: { bus: "threat", band: "THREAT_WIDOW", duration: 1.5, threatTell: true },
  WIDOW_RETREAT_SCUTTLE: { bus: "threat", band: "THREAT_WIDOW", duration: 0.45, threatTell: false },
  JUMPSCARE_LIGHTS_OUT: { bus: "threat", band: null, duration: 1.4, threatTell: false },
};

export const JUMPSCARE_BY_CAUSE                                        = {
  WATCHER: "JUMPSCARE_WATCHER",
  CHUTE_CRAWLER: "JUMPSCARE_CHUTE_CRAWLER",
  THREE_STRIKES: "JUMPSCARE_THREE_STRIKES",
  OVERFLOW_TRAP: "JUMPSCARE_OVERFLOW_TRAP",
  QUOTA_MISSED: "JUMPSCARE_QUOTA_MISSED",
  LIGHTS_OUT: "JUMPSCARE_LIGHTS_OUT",
};

                            
               
               
                                               
             
                   
                     
               
 

                              
                                                            
              
                     
                                                             
                    
                
 

// ---------------------------------------------------------------------------
// Tuning
// ---------------------------------------------------------------------------

export const DUCK_DB = 3;
export const DUCK_FACTOR = Math.pow(10, -DUCK_DB / 20); // ≈ 0.7079
export const DUCK_ATTACK_S = 0.03;
export const DUCK_RELEASE_S = 0.25;
export const DUCK_HOLD_TAIL_S = 0.05;

/** Brief dead-silence drop on the bed bus right before a Red Bulb click or jumpscare (v1.2). */
export const DEAD_SILENCE_RED_BULB_S = 0.14;
export const DEAD_SILENCE_JUMPSCARE_S = 0.12;

/** v1.3: UI tick peak; the inert-control dead click sits 12 dB below it. */
export const UI_TICK_PEAK = 0.32;
export const DEAD_CLICK_DB = -12;
export const DEAD_CLICK_PEAK = UI_TICK_PEAK * Math.pow(10, DEAD_CLICK_DB / 20); // ≈ 0.08
/** v1.3: gameplay buses (bed/core/threat) duck to this while paused; UI bus stays full. */
export const PAUSE_DUCK_DB = -24;
export const PAUSE_DUCK_FACTOR = Math.pow(10, PAUSE_DUCK_DB / 20); // ≈ 0.063

/** v1.4 in-shift overtime: washer period ×0.9 (still clamped at washerMinPeriodS) and hum +20%. */
export const OVERTIME_WASHER_MULT = 0.9;
export const OVERTIME_HUM_MULT = 1.2;
/** v1.4 Lint Widow pan (right of centre, the dryer-vent side). */
export const WIDOW_PAN = 0.4;
/** v1.4 per-shift bed variation, index = shift 1..5 (Endless uses the last entry). */
export const SHIFT_BED_VARIATION = [
  { humDetuneHz: 0, washerMult: 1.0 },
  { humDetuneHz: -0.6, washerMult: 0.97 },
  { humDetuneHz: 0.8, washerMult: 0.94 },
  { humDetuneHz: -1.2, washerMult: 0.91 },
  { humDetuneHz: 1.5, washerMult: 0.88 },
];
/** v1.4 menu ambience level on the bed bus (title / briefing / retry screens). */
export const MENU_AMBIENCE_LEVEL = 0.035;

/** Directional stereo pan positions (-1 left, 0 center, +1 right); flipped when handedMirror is on. */
export const STEREO_PAN = {
  CRAWLER: -0.75,
  LAMP: 0.75,
  WATCHER: 0,
  CONTAMINATION: -0.35,
  REJECT: -0.35,
}         ;

export const BED_TUNING = {
  humHz: 60,
  humLevel: 0.05,
  humBuzzLevel: 0.012,
  /** Extra buzz while the lamp is flickering / blacked out (multiplier on buzz). */
  humStressBuzz: 3.5,
  washerLevel: 0.16,
  washerBasePeriodS: 1.6,
  washerMinPeriodS: 0.8,
  /** Period multiplier at full Trap Tension. */
  tensionSpeedup: 0.3,
  /** Period multiplier during the 5 AM surge. */
  surgeSpeedup: 0.2,
  scheduleAheadS: 0.3,
}         ;

export const CLOTH_SNAP_SEMITONES_PER_STEP = 0.7;
export const CLOTH_SNAP_MAX_PITCH_STEP = 12;

                      
               
                         
                   
 

// ---------------------------------------------------------------------------
// Engine
// ---------------------------------------------------------------------------

export class SoundscapeEngine {
           ctx                  ;
           masterGain          ;
           limiter                      ;
           bedBus          ;
           coreBus          ;
           threatBus          ;
           uiBus          ;

          levelsValue              = { master: 1, bed: 1, sfx: 1, threats: 1 };
          mutedValue = false;
          pausedValue = false;
          overtimeValue = false;
          shiftIndex = 1;
          widowOut                  = null;
          menuAmbience                                         = null;
          noise                 ;
          rngState = 0x2545f491;
          historyLog              = [];

  // ducking
          duckUntil = -Infinity;
          duckActive = false;
          duckTransitions                                    = [];

  // bed
          bedRunning = false;
          humOsc                                                          = null;
          humGain                  = null;
          buzzGain                  = null;
          buzzLp                    = null;
          tension = 0;
          surge = false;
          lampStress = 0;
          nextThumpAt = 0;
          thumpCount = 0;
          thumpTimes           = [];

  // loops
          loops = new Map                     ();
          watcherTone                                    = null;
          handedMirrorValue = false;
          deadSilenceLog                                                       = [];
          strikeCountValue = 0;

  constructor(ctx                  , opts                                                     = {}) {
    this.ctx = ctx;
    this.masterGain = ctx.createGain();
    if (typeof ctx.createDynamicsCompressor === "function") {
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -6;
      comp.knee.value = 6;
      comp.ratio.value = 12;
      comp.attack.value = 0.003;
      comp.release.value = 0.15;
      this.masterGain.connect(comp);
      comp.connect(ctx.destination);
      this.limiter = comp;
    } else {
      this.masterGain.connect(ctx.destination);
      this.limiter = null;
    }
    this.bedBus = ctx.createGain();
    this.coreBus = ctx.createGain();
    this.threatBus = ctx.createGain();
    this.uiBus = ctx.createGain();
    for (const b of [this.bedBus, this.coreBus, this.threatBus, this.uiBus]) b.connect(this.masterGain);
    this.noise = this.makeNoise(2);
    if (opts.levels) this.levelsValue = { ...this.levelsValue, ...opts.levels };
    this.mutedValue = opts.muted ?? false;
    this.applyMixer(true);
  }

  // ---- mixer -----------------------------------------------------------------

  get levels()              {
    return { ...this.levelsValue };
  }
  get muted()          {
    return this.mutedValue;
  }

  setLevel(channel              , value        )       {
    this.levelsValue[channel] = clamp01(value);
    this.applyMixer(false);
  }
  setLevels(levels                      )       {
    for (const k of ["master", "bed", "sfx", "threats"]                  ) {
      const v = levels[k];
      if (typeof v === "number" && Number.isFinite(v)) this.levelsValue[k] = clamp01(v);
    }
    this.applyMixer(false);
  }
  setMuted(muted         )       {
    this.mutedValue = muted;
    this.applyMixer(false);
  }

  /** v1.3: duck bed/core/threat buses while the game is paused (UI bus unaffected). */
  setPaused(paused         )       {
    this.pausedValue = Boolean(paused);
    this.applyMixer(false);
  }
  get paused()          {
    return this.pausedValue;
  }

          applyMixer(immediate         )       {
    const t = this.ctx.currentTime;
    const L = this.levelsValue;
    const master = this.mutedValue ? 0 : L.master;
    const set = (p                                                                               , v        ) => {
      if (immediate) p.value = v;
      else p.setTargetAtTime(v, t, 0.02);
    };
    const pause = this.pausedValue ? PAUSE_DUCK_FACTOR : 1;
    set(this.masterGain.gain, master);
    set(this.bedBus.gain, L.bed * pause);
    set(this.threatBus.gain, L.threats * pause);
    set(this.uiBus.gain, L.sfx);
    // core bus: user sfx level × duck factor × pause duck
    const core = L.sfx * (this.duckActive ? DUCK_FACTOR : 1) * pause;
    if (immediate && !this.duckActive) this.coreBus.gain.value = core;
    else this.coreBus.gain.setTargetAtTime(core, t, 0.02);
  }

  bus(name         )           {
    switch (name) {
      case "bed":
        return this.bedBus;
      case "core":
        return this.coreBus;
      case "threat":
        return this.threatBus;
      case "ui":
        return this.uiBus;
    }
  }

  // ---- history / inspection ------------------------------------------------------

  get history()                       {
    return this.historyLog;
  }
  clearHistory()       {
    this.historyLog = [];
  }
  playedCues()            {
    return this.historyLog.map((h) => h.cue);
  }
  get duckLog()                                             {
    return this.duckTransitions;
  }
  get isDucked()          {
    return this.duckActive;
  }
  get isBedRunning()          {
    return this.bedRunning;
  }
  get thumpsScheduled()         {
    return this.thumpCount;
  }
  get scheduledThumpTimes()                    {
    return this.thumpTimes;
  }
  isLoopPlaying(cue         )          {
    const l = this.loops.get(cue);
    return !!l && !l.stopped;
  }
  get watcherToneActive()          {
    return this.watcherTone !== null;
  }
  get handedMirror()          {
    return this.handedMirrorValue;
  }
  setHandedMirror(mirrored         )       {
    this.handedMirrorValue = mirrored;
  }
  get deadSilences()                                                                {
    return this.deadSilenceLog;
  }
  get strikeCount()         {
    return this.strikeCountValue;
  }
  /** v1.2 §4 Escalating Strike Feedback (0 = baseline, 1 = low-end tension, 2 = critical heartbeat under hum). */
  setStrikeCount(strikes        )       {
    this.strikeCountValue = Math.max(0, Math.min(3, Math.floor(strikes)));
    if (this.humGain && this.bedRunning) {
      const t = this.ctx.currentTime;
      this.humGain.gain.setTargetAtTime(BED_TUNING.humLevel * this.humMult, t, 0.12);
    }
  }

  /** Hum multiplier: strike escalation × v1.4 overtime lift. */
  get humMult()         {
    const strike = this.strikeCountValue >= 2 ? 1.35 : this.strikeCountValue === 1 ? 1.15 : 1;
    return strike * (this.overtimeValue ? OVERTIME_HUM_MULT : 1);
  }

  // ---- v1.4 Night Wages state ------------------------------------------------------

  /** In-shift overtime (after quota): faster washer, +20% hum. */
  setOvertime(active         )       {
    this.overtimeValue = Boolean(active);
    if (this.humGain && this.bedRunning) this.humGain.gain.setTargetAtTime(BED_TUNING.humLevel * this.humMult, this.ctx.currentTime, 0.3);
  }
  get overtime()          {
    return this.overtimeValue;
  }

  /** Per-shift bed variation (1..5; higher values use shift 5). Takes effect at the next startBed. */
  setShift(n        )       {
    this.shiftIndex = Math.max(1, Math.floor(Number(n) || 1));
  }
  get shiftVariation()                                               {
    return SHIFT_BED_VARIATION[Math.min(SHIFT_BED_VARIATION.length, this.shiftIndex) - 1];
  }

  /** Low ambience for menu / briefing / retry screens (bed bus, so it follows the Ambience slider). */
  startMenuAmbience()       {
    if (this.menuAmbience || this.bedRunning) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const out = ctx.createGain();
    out.gain.value = 0;
    out.gain.setTargetAtTime(MENU_AMBIENCE_LEVEL, t, 0.8);
    out.connect(this.bedBus);
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 220;
    src.connect(lp);
    lp.connect(out);
    const hum = ctx.createOscillator();
    hum.type = "sine";
    hum.frequency.value = BED_TUNING.humHz;
    const hg = ctx.createGain();
    hg.gain.value = 0.25;
    hum.connect(hg);
    hg.connect(out);
    src.start(t);
    hum.start(t);
    this.menuAmbience = { out, nodes: [src, hum] };
  }
  stopMenuAmbience(fadeS = 0.5)       {
    const m = this.menuAmbience;
    if (!m) return;
    const t = this.ctx.currentTime;
    m.out.gain.setTargetAtTime(0, t, fadeS / 3);
    for (const n of m.nodes) {
      try {
        n.stop(t + fadeS + 0.1);
      } catch {
        /* noop */
      }
    }
    this.menuAmbience = null;
  }
  get menuAmbienceActive()          {
    return this.menuAmbience !== null;
  }

  /** Widow cues run through one gain so a relight can cut them off mid-stage. */
  widowBus()           {
    if (!this.widowOut) {
      this.widowOut = this.ctx.createGain();
      this.widowOut.gain.value = 1;
      this.widowOut.connect(this.pannedBus(this.threatBus, WIDOW_PAN));
    }
    return this.widowOut;
  }
  stopWidow(fadeS = 0.06)       {
    const w = this.widowOut;
    if (!w) return;
    w.gain.setTargetAtTime(0, this.ctx.currentTime, fadeS / 3);
    this.widowOut = null;
  }
  /** v1.2 §5 Host hook to trigger the 0.35–0.45s dead-silence beat inside existing warning lead time. */
  triggerPreScareSilence(durationS = DEAD_SILENCE_RED_BULB_S, restore = true)       {
    this.deadSilenceDrop(this.ctx.currentTime, durationS, restore);
  }

  // ---- frame update ------------------------------------------------------------

  /** Call once per animation frame (or at least ~5×/s). Drives ducking release + bed rhythm. */
  update()       {
    const now = this.ctx.currentTime;
    if (this.duckActive && now >= this.duckUntil) this.releaseDuck(now);
    if (this.bedRunning) this.scheduleThumps(now);
  }

  // ---- ducking -----------------------------------------------------------------

  /** Current target gain of the core bus relative to the sfx level (1 or DUCK_FACTOR). */
  get coreDuckFactor()         {
    return this.duckActive ? DUCK_FACTOR : 1;
  }

          duckFor(start        , duration        )       {
    const end = start + duration + DUCK_HOLD_TAIL_S;
    const now = this.ctx.currentTime;
    if (!this.duckActive || now >= this.duckUntil) {
      // (re)start duck
      if (this.duckActive && now >= this.duckUntil) this.duckActive = false;
      const sfx = this.levelsValue.sfx * (this.pausedValue ? PAUSE_DUCK_FACTOR : 1);
      const g = this.coreBus.gain;
      g.cancelScheduledValues(start);
      g.setValueAtTime(sfx, start);
      g.linearRampToValueAtTime(sfx * DUCK_FACTOR, start + DUCK_ATTACK_S);
      this.duckActive = true;
      this.duckTransitions.push({ at: start, ducked: true });
      this.duckUntil = end;
    } else {
      this.duckUntil = Math.max(this.duckUntil, end);
    }
  }

          releaseDuck(now        )       {
    const sfx = this.levelsValue.sfx * (this.pausedValue ? PAUSE_DUCK_FACTOR : 1);
    const g = this.coreBus.gain;
    const at = Math.max(now, this.duckUntil);
    g.cancelScheduledValues(at);
    g.setValueAtTime(sfx * DUCK_FACTOR, at);
    g.linearRampToValueAtTime(sfx, at + DUCK_RELEASE_S);
    this.duckActive = false;
    this.duckTransitions.push({ at, ducked: false });
  }

  /** Force-release ducking (e.g. on death / shift end). */
  clearDuck()       {
    if (this.duckActive) {
      this.duckUntil = this.ctx.currentTime;
      this.releaseDuck(this.ctx.currentTime);
    }
  }

  // ---- bed ---------------------------------------------------------------------

  startBed()       {
    if (this.bedRunning) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    // 60 Hz fundamental
    const hum = ctx.createOscillator();
    hum.type = "sine";
    hum.frequency.value = BED_TUNING.humHz + this.shiftVariation.humDetuneHz;
    const humG = ctx.createGain();
    humG.gain.value = 0;
    humG.gain.setTargetAtTime(BED_TUNING.humLevel * this.humMult, t, 0.4);
    const humLp = ctx.createBiquadFilter();
    humLp.type = "lowpass";
    humLp.frequency.value = 120;
    hum.connect(humLp);
    humLp.connect(humG);
    humG.connect(this.bedBus);
    hum.start(t);
    // harmonic buzz: 120 + 180 Hz through a narrow-ish low band (50–120 Hz core, subtle harmonics)
    const buzzG = ctx.createGain();
    buzzG.gain.value = BED_TUNING.humBuzzLevel * (1 + this.lampStress * (BED_TUNING.humStressBuzz - 1));
    const buzzLp = ctx.createBiquadFilter();
    buzzLp.type = "lowpass";
    buzzLp.frequency.value = 120 + 100 * this.lampStress;
    buzzLp.connect(buzzG);
    buzzG.connect(this.bedBus);
    for (const [mult, amp, type] of [
      [2, 0.6, "triangle"],
      [3, 0.35, "square"],
    ]                                      ) {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = BED_TUNING.humHz * mult;
      const og = ctx.createGain();
      og.gain.value = amp;
      o.connect(og);
      og.connect(buzzLp);
      o.start(t);
    }
    // slow mains flicker amplitude modulation on the buzz
    const lfo = ctx.createOscillator();
    lfo.type = "sine";
    lfo.frequency.value = 0.23;
    const lfoG = ctx.createGain();
    lfoG.gain.value = BED_TUNING.humBuzzLevel * 0.4;
    lfo.connect(lfoG);
    lfoG.connect(buzzG.gain);
    lfo.start(t);

    this.humOsc = hum;
    this.humGain = humG;
    this.buzzGain = buzzG;
    this.buzzLp = buzzLp;
    this.bedRunning = true;
    this.nextThumpAt = t + 0.2;
    this.scheduleThumps(t);
  }

  stopBed(fadeS = 0.4)       {
    if (!this.bedRunning) return;
    const t = this.ctx.currentTime;
    this.humGain?.gain.setTargetAtTime(0, t, fadeS / 3);
    this.buzzGain?.gain.setTargetAtTime(0, t, fadeS / 3);
    try {
      this.humOsc?.stop(t + fadeS + 0.1);
    } catch {
      /* already stopped */
    }
    this.bedRunning = false;
  }

  /** Trap Tension 0–100. */
  setTension(tension        )       {
    this.tension = Math.max(0, Math.min(100, tension));
  }
  get currentTension()         {
    return this.tension;
  }
  setSurge(active         )       {
    // v1.4: 5 AM stinger on the rising edge only, and only while a shift is running
    if (active && !this.surge && this.bedRunning) this.play("SURGE_STINGER");
    this.surge = active;
    if (this.humOsc && this.bedRunning) {
      const t = this.ctx.currentTime;
      this.humOsc.frequency.setTargetAtTime(BED_TUNING.humHz + this.shiftVariation.humDetuneHz + (active ? 3.5 : 0), t, 0.25);
    }
    if (this.buzzGain && this.bedRunning) {
      const t = this.ctx.currentTime;
      const surgeBoost = active ? 1.35 : 1;
      this.buzzGain.gain.setTargetAtTime(
        BED_TUNING.humBuzzLevel * (1 + this.lampStress * (BED_TUNING.humStressBuzz - 1)) * surgeBoost,
        t,
        0.15,
      );
    }
  }
  get surgeActive()          {
    return this.surge;
  }

  /** Lamp flicker / blackout intensifies the fluorescent buzz (0 = normal, 1 = full stress). */
  setLampStress(stress        )       {
    this.lampStress = clamp01(stress);
    if (this.buzzGain && this.bedRunning) {
      const t = this.ctx.currentTime;
      this.buzzGain.gain.setTargetAtTime(BED_TUNING.humBuzzLevel * (1 + this.lampStress * (BED_TUNING.humStressBuzz - 1)), t, 0.08);
      this.buzzLp?.frequency.setTargetAtTime(120 + 100 * this.lampStress, t, 0.08);
    }
  }
  get currentLampStress()         {
    return this.lampStress;
  }

  /** Seconds between washer thumps at the current tension / surge. */
  get washerPeriodS()         {
    const f = 1 - BED_TUNING.tensionSpeedup * (this.tension / 100) - (this.surge ? BED_TUNING.surgeSpeedup : 0);
    const mult = this.shiftVariation.washerMult * (this.overtimeValue ? OVERTIME_WASHER_MULT : 1);
    return Math.max(BED_TUNING.washerMinPeriodS, BED_TUNING.washerBasePeriodS * f * mult);
  }

          scheduleThumps(now        )       {
    if (this.nextThumpAt < now - 1) this.nextThumpAt = now; // recovered from a long pause
    let guard = 0;
    while (this.nextThumpAt < now + BED_TUNING.scheduleAheadS && guard++ < 16) {
      this.washerThump(this.nextThumpAt);
      this.thumpCount++;
      this.thumpTimes.push(this.nextThumpAt);
      if (this.thumpTimes.length > 64) this.thumpTimes.shift();
      this.nextThumpAt += this.washerPeriodS;
    }
  }

          washerThump(t        )       {
    if (this.surge) {
      this.surgeClockTick(t);
    }
    if (this.strikeCountValue >= 2) {
      // v1.2 §4 critical 2-strike subtle heartbeat pulse under the hum
      this.tone({ bus: this.bedBus, type: "sine", freq: 56, freqEnd: 40, t: t + 0.08, dur: 0.14, peak: 0.09, attack: 0.006 });
      this.tone({ bus: this.bedBus, type: "sine", freq: 50, freqEnd: 38, t: t + 0.24, dur: 0.12, peak: 0.06, attack: 0.006 });
    }
    // low body 60–110 Hz + muffled knock up to ~200 Hz
    this.tone({ bus: this.bedBus, type: "sine", freq: 92, freqEnd: 58, t, dur: 0.28, peak: BED_TUNING.washerLevel, attack: 0.006 });
    this.noiseBurst({
      bus: this.bedBus,
      t,
      dur: 0.09,
      peak: BED_TUNING.washerLevel * 0.35,
      filters: [{ type: "bandpass", freq: 170, q: 1.2 }],
    });
    // second, softer drum hit (washer drum rotation)
    this.tone({ bus: this.bedBus, type: "sine", freq: 70, freqEnd: 52, t: t + 0.16, dur: 0.2, peak: BED_TUNING.washerLevel * 0.45, attack: 0.008 });
  }

  // ---- cue dispatch ------------------------------------------------------------

  play(cue         , opts              = {})       {
    const info = CUE_INFO[cue];
    const t = Math.max(opts.at ?? this.ctx.currentTime, 0);
    const dur = opts.duration ?? info.duration;
    const pan = this.panForCue(cue);
    this.historyLog.push({ cue, bus: info.bus, at: t, duration: dur, ...(opts.pitchStep !== undefined ? { pitchStep: opts.pitchStep } : {}), ...(pan !== undefined ? { pan } : {}) });
    if (this.historyLog.length > 512) this.historyLog.shift();
    if (info.threatTell && !info.loop) this.duckFor(t, dur);

    switch (cue) {
      case "CLOTH_SNAP":
        return this.clothSnap(t, opts.pitchStep ?? 0);
      case "BASKET_THUD":
        return this.basketThud(t);
      case "REJECT_FLING":
        return this.rejectFling(t);
      case "WRONG_SWIPE":
        return this.wrongSwipe(t);
      case "STRIKE":
        return this.strike(t);
      case "FLOW_RELIEF":
        return this.flowRelief(t);
      case "CHUTE_OVERFLOW":
        return this.chuteOverflow(t);
      case "WATCHER_GLASS_TAP":
        return this.glassTaps(t);
      case "WATCHER_PRE_FREEZE":
        return this.watcherPreFreeze(t, dur);
      case "WATCHER_RED_BULB":
        return this.redBulb(t);
      case "CRAWLER_SCRAPE":
        return this.crawlerScrape(t);
      case "CRAWLER_CRITICAL_RATTLE":
        return this.startLoop(cue, t);
      case "CRAWLER_RETREAT_THUD":
        return this.crawlerRetreat(t);
      case "LAMP_BZZT_POP":
        return this.lampBzzt(t);
      case "LAMP_CLACK":
        return this.lampClack(t);
      case "LAMP_RELIGHT":
        return this.lampRelight(t, dur);
      case "CONTAMINATION_BUZZ":
        return this.contamination(t);
      case "CRT_STATIC":
        return this.crtStatic(t, dur);
      case "CRT_TYPING":
        return this.crtTyping(t, dur);
      case "SHIFT_CLEAR_CHIME":
        return this.chime(t);
      case "JUMPSCARE_WATCHER":
      case "JUMPSCARE_CHUTE_CRAWLER":
      case "JUMPSCARE_THREE_STRIKES":
      case "JUMPSCARE_OVERFLOW_TRAP":
      case "JUMPSCARE_QUOTA_MISSED":
        return this.jumpscare(cue, t);
      case "TIMECARD_STAMP":
        return this.timecardStamp(t);
      case "START_SWITCH":
        return this.startSwitch(t);
      case "SURGE_CLOCK_TICK":
        return this.surgeClockTick(t);
      case "UI_TICK":
        return this.uiTick(t);
      case "DEAD_CLICK":
        return this.deadClick(t);
      case "CHAIN_RATTLE":
        return this.chainRattle(t, opts.progress ?? 0);
      case "CHAIN_RATCHET":
        return this.chainRatchet(t);
      case "CHAIN_SPRINGBACK":
        return this.chainSpringBack(t);
      case "PAY_STUB_TALLY":
        return this.payStubTally(t, opts.count ?? 5);
      case "WAGE_DOCK":
        return this.wageDock(t);
      case "WAGES_WITHHELD":
        return this.wagesWithheld(t);
      case "PAY_BANKED":
        return this.payBanked(t);
      case "MEMO_UNLOCK":
        return this.memoUnlock(t);
      case "QUOTA_MET_BELL":
        return this.quotaMetBell(t);
      case "CLOTH_SLUMP":
        return this.clothSlump(t);
      case "SHIFT_START_STINGER":
        return this.shiftStartStinger(t);
      case "SURGE_STINGER":
        return this.surgeStinger(t);
      case "WIDOW_DRAG":
        return this.widowDrag(t, dur);
      case "WIDOW_BREATH":
        return this.widowBreath(t, dur);
      case "WIDOW_RETREAT_SCUTTLE":
        return this.widowScuttle(t);
      case "JUMPSCARE_LIGHTS_OUT":
        return this.jumpscare(cue, t);
    }
  }

  playJumpscare(cause            , at         )          {
    const cue = JUMPSCARE_BY_CAUSE[cause];
    this.play(cue, at !== undefined ? { at } : {});
    return cue;
  }

  // ---- loops -------------------------------------------------------------------

  startLoop(cue         , at         )       {
    if (cue !== "CRAWLER_CRITICAL_RATTLE") return;
    this.stopLoop(cue);
    const t = at ?? this.ctx.currentTime;
    const out = this.ctx.createGain();
    out.gain.value = 1;
    out.connect(this.threatBus);
    let next = t;
    let alive = true;
    const hits                                  = [];
    const scheduleChunk = () => {
      if (!alive) return;
      const horizon = this.ctx.currentTime + 0.4;
      let guard = 0;
      while (next < horizon && guard++ < 32) {
        this.rattleHit(next, out);
        next += 0.11 + this.rand() * 0.05;
      }
    };
    scheduleChunk();
    this.duckFor(t, 0.4);
    const handle             = {
      cue,
      stopped: false,
      stop: (when        ) => {
        alive = false;
        handle.stopped = true;
        out.gain.setTargetAtTime(0, when, 0.03);
        for (const h of hits) {
          try {
            h.stop(when + 0.2);
          } catch {
            /* noop */
          }
        }
      },
    };
    // The loop keeps itself scheduled from update() via tickLoops.
    (handle                                      ).tick = () => {
      scheduleChunk();
      if (!handle.stopped) this.duckFor(this.ctx.currentTime, 0.4);
    };
    this.loops.set(cue, handle);
  }

  stopLoop(cue         , at         )       {
    const l = this.loops.get(cue);
    if (!l || l.stopped) return;
    l.stop(at ?? this.ctx.currentTime);
    this.loops.delete(cue);
  }

  /** Keep loop scheduling + ducking alive. Called by update() consumers through tick(). */
  tick()       {
    for (const l of this.loops.values()) {
      const tick = (l                                      ).tick;
      tick?.();
    }
    this.update();
  }

  stopWatcherTone(at         )       {
    if (!this.watcherTone) return;
    this.watcherTone.stop(at ?? this.ctx.currentTime);
    this.watcherTone = null;
  }

  /** Stop bed + loops and release the graph. Safe to call repeatedly. */
  dispose()       {
    this.stopBed(0);
    this.stopAllLoops();
    this.clearDuck();
    for (const b of [this.bedBus, this.coreBus, this.threatBus, this.uiBus]) {
      try {
        b.disconnect();
      } catch {
        /* noop */
      }
    }
  }

  stopAllLoops()       {
    for (const cue of [...this.loops.keys()]) this.stopLoop(cue);
    this.stopWatcherTone();
  }

  // ---- core cues ---------------------------------------------------------------

  /** Frequency multiplier applied to the cloth snap for a given pitchStep. */
  static clothSnapPitchRatio(pitchStep        )         {
    const s = Math.max(0, Math.min(CLOTH_SNAP_MAX_PITCH_STEP, pitchStep));
    return Math.pow(2, (s * CLOTH_SNAP_SEMITONES_PER_STEP) / 12);
  }

  clothSnapCenterHz(pitchStep        )         {
    return Math.min(3600, 2200 * SoundscapeEngine.clothSnapPitchRatio(pitchStep));
  }

          clothSnap(t        , pitchStep        )       {
    const ratio = SoundscapeEngine.clothSnapPitchRatio(pitchStep);
    const center = this.clothSnapCenterHz(pitchStep);
    this.noiseBurst({
      bus: this.coreBus,
      t,
      dur: 0.055,
      peak: 0.55,
      attack: 0.001,
      rate: ratio,
      filters: [
        { type: "bandpass", freq: center, q: 0.9 },
        { type: "highpass", freq: 1000, q: 0.7 },
        { type: "lowpass", freq: 4000, q: 0.7 },
      ],
    });
    // tiny fabric "tick" body
    this.noiseBurst({
      bus: this.coreBus,
      t: t + 0.012,
      dur: 0.03,
      peak: 0.25,
      rate: ratio,
      filters: [{ type: "bandpass", freq: Math.min(3900, 3200 * ratio), q: 2 }],
    });
  }

          basketThud(t        )       {
    this.tone({
      bus: this.coreBus,
      type: "sine",
      freq: 340,
      freqEnd: 160,
      t,
      dur: 0.22,
      peak: 0.6,
      attack: 0.003,
      filters: [{ type: "lowpass", freq: 400, q: 0.7 }],
    });
    this.noiseBurst({ bus: this.coreBus, t, dur: 0.06, peak: 0.25, filters: [{ type: "bandpass", freq: 280, q: 1 }] });
  }

          rejectFling(t        )       {
    const out = this.pannedBus(this.coreBus, STEREO_PAN.REJECT);
    // downward swoosh: band-swept noise falling away
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const bp = this.ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.Q.value = 1.4;
    bp.frequency.setValueAtTime(2600, t);
    bp.frequency.exponentialRampToValueAtTime(500, t + 0.22);
    const g = this.ctx.createGain();
    envelope(g, t, 0.24, 0.4, 0.02);
    src.connect(bp);
    bp.connect(g);
    g.connect(out);
    src.start(t, this.rand() * 1.5);
    src.stop(t + 0.26);
  }

          wrongSwipe(t        )       {
    for (const off of [0, 0.12]) {
      this.tone({
        bus: this.coreBus,
        type: "square",
        freq: 185,
        t: t + off,
        dur: 0.085,
        peak: 0.32,
        attack: 0.002,
        filters: [{ type: "lowpass", freq: 1400, q: 0.8 }],
      });
      this.tone({ bus: this.coreBus, type: "sawtooth", freq: 92.5, t: t + off, dur: 0.085, peak: 0.18, attack: 0.002 });
    }
  }

          strike(t        )       {
    // fuse-blow pop: short broadband crack
    this.noiseBurst({ bus: this.coreBus, t, dur: 0.05, peak: 0.7, attack: 0.001, filters: [{ type: "highpass", freq: 700, q: 0.7 }] });
    this.tone({ bus: this.coreBus, type: "square", freq: 1200, freqEnd: 300, t, dur: 0.04, peak: 0.18, attack: 0.001 });
    // low thud
    this.tone({ bus: this.coreBus, type: "sine", freq: 150, freqEnd: 55, t: t + 0.05, dur: 0.36, peak: 0.75, attack: 0.004 });
  }

          flowRelief(t        )       {
    // soft exhale: noise swelling then fading, gently falling
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const bp = this.ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.Q.value = 0.8;
    bp.frequency.setValueAtTime(1400, t);
    bp.frequency.exponentialRampToValueAtTime(650, t + 0.6);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.16, t + 0.18);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.coreBus);
    src.start(t, this.rand());
    src.stop(t + 0.62);
    // chute pause: soft mechanical click as the chute rests
    this.tone({ bus: this.coreBus, type: "sine", freq: 520, freqEnd: 380, t: t + 0.32, dur: 0.08, peak: 0.12, attack: 0.002 });
  }

          chuteOverflow(t        )       {
    // garments tumbling out of the bin: three dull impacts
    for (let i = 0; i < 3; i++) {
      const tt = t + i * 0.11;
      this.tone({ bus: this.coreBus, type: "sine", freq: 260 - i * 30, freqEnd: 120, t: tt, dur: 0.16, peak: 0.4, attack: 0.003 });
      this.noiseBurst({ bus: this.coreBus, t: tt, dur: 0.05, peak: 0.18, filters: [{ type: "bandpass", freq: 900, q: 1 }] });
    }
  }

  // ---- threat cues -------------------------------------------------------------

          glassTaps(t        )       {
    // wet tap-tap-tap: three resonant 3–6 kHz transients
    const centers = [4200, 4550, 4050];
    for (let i = 0; i < 3; i++) {
      const tt = t + i * 0.17;
      this.noiseBurst({
        bus: this.threatBus,
        t: tt,
        dur: 0.035,
        peak: 0.5,
        attack: 0.001,
        filters: [
          { type: "bandpass", freq: centers[i] , q: 3 },
          { type: "highpass", freq: 3000, q: 0.7 },
          { type: "lowpass", freq: 6000, q: 0.7 },
        ],
      });
      // resonant glass ring
      this.tone({
        bus: this.threatBus,
        type: "sine",
        freq: centers[i]  * 1.04,
        t: tt,
        dur: 0.06,
        peak: 0.16,
        attack: 0.001,
        filters: [
          { type: "highpass", freq: 3000 },
          { type: "lowpass", freq: 6000 },
        ],
      });
      // "wet" low component of the fingertip, kept quiet
      this.tone({ bus: this.threatBus, type: "sine", freq: 4300, freqEnd: 3400, t: tt + 0.004, dur: 0.04, peak: 0.08, attack: 0.002 });
    }
  }

          redBulb(t        )       {
    this.stopWatcherTone();
    // v1.2 dead-silence drop right before the relay click
    this.deadSilenceDrop(t, DEAD_SILENCE_RED_BULB_S, true);
    const clickAt = t + 0.1;
    const band                                                   = [
      { type: "highpass", freq: 1800, q: 0.8 },
      { type: "lowpass", freq: 2300, q: 0.8 },
    ];
    // relay click
    this.noiseBurst({ bus: this.threatBus, t: clickAt, dur: 0.018, peak: 0.6, attack: 0.0005, filters: [{ type: "bandpass", freq: 2050, q: 2 }, ...band] });
    this.tone({ bus: this.threatBus, type: "square", freq: 2100, t: clickAt, dur: 0.012, peak: 0.15, attack: 0.0005, filters: band });
    // eerie ~2 kHz tone, held with slow beating while the bulb is lit
    const o1 = this.ctx.createOscillator();
    o1.type = "sine";
    o1.frequency.value = 2000;
    const o2 = this.ctx.createOscillator();
    o2.type = "sine";
    o2.frequency.value = 2006.5;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, clickAt + 0.03);
    g.gain.exponentialRampToValueAtTime(0.14, clickAt + 0.25);
    const lp = this.ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 2300;
    const hp = this.ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 1800;
    o1.connect(g);
    o2.connect(g);
    g.connect(hp);
    hp.connect(lp);
    lp.connect(this.threatBus);
    o1.start(clickAt + 0.03);
    o2.start(clickAt + 0.03);
    // safety auto-stop after 6 s in case the end event is missed
    o1.stop(t + 6);
    o2.stop(t + 6);
    this.watcherTone = {
      stop: (at        ) => {
        g.gain.cancelScheduledValues(at);
        g.gain.setTargetAtTime(0, at, 0.08);
        try {
          o1.stop(at + 0.5);
          o2.stop(at + 0.5);
        } catch {
          /* noop */
        }
      },
    };
  }

          crawlerBand()                                                   {
    return [
      { type: "highpass", freq: 200, q: 0.8 },
      { type: "lowpass", freq: 800, q: 0.8 },
    ];
  }

          crawlerScrape(t        )       {
    const out = this.pannedBus(this.threatBus, STEREO_PAN.CRAWLER);
    const band = this.crawlerBand();
    // metallic scrape: sawtooth dragged downward + gritty noise
    const o = this.ctx.createOscillator();
    o.type = "sawtooth";
    o.frequency.setValueAtTime(330, t);
    o.frequency.linearRampToValueAtTime(240, t + 0.55);
    const bp = this.ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = 560;
    bp.Q.value = 1.6; // emphasizes gritty mid harmonics for small speakers
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.3, t + 0.08);
    g.gain.setValueAtTime(0.3, t + 0.45);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.62);
    const hp = this.ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 200;
    const lp = this.ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 800;
    o.connect(bp);
    bp.connect(hp);
    hp.connect(lp);
    lp.connect(g);
    g.connect(out);
    o.start(t);
    o.stop(t + 0.65);
    this.noiseBurst({ bus: out, t, dur: 0.55, peak: 0.22, attack: 0.06, filters: [{ type: "bandpass", freq: 650, q: 1.2 }, ...band] });
    // clank at the end of the scrape
    const tc = t + 0.62;
    for (const f of [310, 470, 730]) {
      this.tone({ bus: out, type: "triangle", freq: f, t: tc, dur: 0.3, peak: 0.2, attack: 0.001, filters: band });
    }
    this.noiseBurst({ bus: out, t: tc, dur: 0.04, peak: 0.35, attack: 0.001, filters: [{ type: "bandpass", freq: 500, q: 1 }, ...band] });
  }

          rattleHit(t        , out               )       {
    const band = this.crawlerBand();
    const f = 260 + this.rand() * 180;
    this.tone({ bus: out, type: "square", freq: f, freqEnd: f * 0.8, t, dur: 0.05, peak: 0.16, attack: 0.001, filters: [{ type: "bandpass", freq: 600, q: 1.5 }, ...band] });
    this.noiseBurst({ bus: out, t, dur: 0.035, peak: 0.25, attack: 0.001, filters: [{ type: "bandpass", freq: 450 + this.rand() * 300, q: 2 }, ...band] });
  }

          crawlerRetreat(t        )       {
    const out = this.pannedBus(this.threatBus, STEREO_PAN.CRAWLER);
    this.stopLoop("CRAWLER_CRITICAL_RATTLE", t);
    const band = this.crawlerBand();
    // heavy muffled THUD
    this.tone({ bus: out, type: "sine", freq: 260, freqEnd: 210, t, dur: 0.4, peak: 0.7, attack: 0.004, filters: [{ type: "lowpass", freq: 800 }] });
    this.noiseBurst({ bus: out, t, dur: 0.12, peak: 0.3, filters: [{ type: "bandpass", freq: 380, q: 1 }, ...band] });
    // latch clack
    this.tone({ bus: out, type: "triangle", freq: 640, t: t + 0.02, dur: 0.08, peak: 0.18, attack: 0.001, filters: band });
  }

          lampBzzt(t        )       {
    const out = this.pannedBus(this.threatBus, STEREO_PAN.LAMP);
    // bzzzt: electrical buzz stutter
    for (let i = 0; i < 4; i++) {
      const tt = t + i * 0.035;
      this.tone({ bus: out, type: "sawtooth", freq: 120, t: tt, dur: 0.022, peak: 0.18, attack: 0.001, filters: [{ type: "highpass", freq: 900 }] });
      this.noiseBurst({ bus: out, t: tt, dur: 0.025, peak: 0.22, attack: 0.001 });
    }
    // pop: sharp broadband transient
    const tp = t + 0.15;
    this.noiseBurst({ bus: out, t: tp, dur: 0.03, peak: 0.75, attack: 0.0005 });
    this.tone({ bus: out, type: "sine", freq: 1800, freqEnd: 200, t: tp, dur: 0.05, peak: 0.25, attack: 0.0005 });
  }

          lampClack(t        )       {
    const out = this.pannedBus(this.threatBus, STEREO_PAN.LAMP);
    // loud metallic CLACK of the pull-chain switch
    this.noiseBurst({ bus: out, t, dur: 0.025, peak: 0.7, attack: 0.0005, filters: [{ type: "bandpass", freq: 2400, q: 0.8 }] });
    for (const f of [780, 1650, 3100]) {
      this.tone({ bus: out, type: "triangle", freq: f, t, dur: 0.12, peak: 0.2, attack: 0.0005 });
    }
    this.tone({ bus: out, type: "sine", freq: 240, freqEnd: 160, t, dur: 0.1, peak: 0.3, attack: 0.001 });
  }

          lampRelight(t        , dur        )       {
    // fluorescent hum-up: starter tick then rising buzz settling to 60 Hz harmonics
    this.noiseBurst({ bus: this.bedBus, t, dur: 0.02, peak: 0.2, attack: 0.0005, filters: [{ type: "bandpass", freq: 1500, q: 1 }] });
    const o = this.ctx.createOscillator();
    o.type = "sawtooth";
    o.frequency.setValueAtTime(40, t + 0.02);
    o.frequency.exponentialRampToValueAtTime(120, t + Math.max(0.1, dur));
    const lp = this.ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 400;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t + 0.02);
    g.gain.linearRampToValueAtTime(0.08, t + dur * 0.6);
    g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.2);
    o.connect(lp);
    lp.connect(g);
    g.connect(this.bedBus);
    o.start(t + 0.02);
    o.stop(t + dur + 0.25);
  }

          contamination(t        )       {
    const out = this.pannedBus(this.threatBus, STEREO_PAN.CONTAMINATION);
    // wet pulsing buzz ~1 kHz
    const band                                                   = [
      { type: "highpass", freq: 850, q: 0.8 },
      { type: "lowpass", freq: 1250, q: 0.8 },
    ];
    for (let i = 0; i < 4; i++) {
      const tt = t + i * 0.18;
      this.tone({ bus: out, type: "sawtooth", freq: 1000, freqEnd: 960, t: tt, dur: 0.12, peak: 0.2, attack: 0.015, filters: [{ type: "bandpass", freq: 1020, q: 2 }, ...band] });
      this.noiseBurst({ bus: out, t: tt, dur: 0.1, peak: 0.12, attack: 0.02, filters: [{ type: "bandpass", freq: 1050, q: 3 }, ...band] });
    }
  }

  // ---- narrative / release ---------------------------------------------------------

          crtStatic(t        , dur        )       {
    this.noiseBurst({
      bus: this.uiBus,
      t,
      dur,
      peak: 0.14,
      attack: 0.02,
      filters: [
        { type: "highpass", freq: 2000, q: 0.7 },
        { type: "lowpass", freq: 5000, q: 0.7 },
      ],
    });
    // CRT power whine blip
    this.tone({ bus: this.uiBus, type: "sine", freq: 3150, t, dur: Math.min(dur, 0.3), peak: 0.03, attack: 0.01 });
  }

          crtTyping(t        , dur        )       {
    const n = Math.max(1, Math.floor(dur / 0.075));
    for (let i = 0; i < n; i++) {
      const tt = t + i * 0.075 + this.rand() * 0.02;
      this.noiseBurst({
        bus: this.uiBus,
        t: tt,
        dur: 0.018,
        peak: 0.22,
        attack: 0.0005,
        filters: [
          { type: "bandpass", freq: 2600 + this.rand() * 1800, q: 1.5 },
          { type: "highpass", freq: 2000 },
          { type: "lowpass", freq: 5000 },
        ],
      });
    }
  }

          chime(t        )       {
    // clear mid-range bell: fundamental + slightly inharmonic partials
    const partials                             = [
      [660, 0.32, 2.4],
      [1320, 0.16, 1.6],
      [1782, 0.08, 1.0],
      [660 * 2.76, 0.05, 0.6],
    ];
    for (const [f, amp, d] of partials) {
      this.tone({ bus: this.uiBus, type: "sine", freq: f, t, dur: d, peak: amp, attack: 0.004 });
    }
    // second strike of the bell
    this.tone({ bus: this.uiBus, type: "sine", freq: 660, t: t + 0.55, dur: 2.0, peak: 0.22, attack: 0.004 });
    this.tone({ bus: this.uiBus, type: "sine", freq: 1320, t: t + 0.55, dur: 1.3, peak: 0.1, attack: 0.004 });
  }

          jumpscare(cue         , t        )       {
    // v1.2 dead-silence drop right before the jumpscare slams in
    this.deadSilenceDrop(t, DEAD_SILENCE_JUMPSCARE_S, false);
    t = t + DEAD_SILENCE_JUMPSCARE_S;
    this.stopAllLoops();
    this.clearDuck();
    switch (cue) {
      case "JUMPSCARE_LIGHTS_OUT": {
        // smothering lunge out of the dark: wet fibrous roar in the Widow band + choked low slam
        this.stopWidow(0.02);
        this.noiseBurst({ bus: this.threatBus, t, dur: 1.0, peak: 0.75, attack: 0.002, filters: [{ type: "bandpass", freq: 1500, q: 0.9 }] });
        this.noiseBurst({ bus: this.threatBus, t, dur: 0.6, peak: 0.45, attack: 0.001, filters: [{ type: "highpass", freq: 3500 }] });
        for (const f of [1380, 1520, 1690]) {
          this.tone({ bus: this.threatBus, type: "sawtooth", freq: f, freqEnd: f * 0.6, t: t + 0.02, dur: 1.0, peak: 0.16, attack: 0.003, filters: [{ type: "bandpass", freq: 1500, q: 1.2 }] });
        }
        this.tone({ bus: this.threatBus, type: "sine", freq: 80, freqEnd: 32, t, dur: 1.3, peak: 0.75, attack: 0.004 });
        return;
      }
      case "JUMPSCARE_WATCHER": {
        // glass shatter shriek + face-at-the-glass scream cluster (high)
        this.noiseBurst({ bus: this.threatBus, t, dur: 0.5, peak: 0.8, attack: 0.001, filters: [{ type: "highpass", freq: 2500 }] });
        for (const f of [2350, 2490, 3150]) {
          this.tone({ bus: this.threatBus, type: "sawtooth", freq: f, freqEnd: f * 0.7, t, dur: 1.1, peak: 0.22, attack: 0.002, filters: [{ type: "highpass", freq: 1500 }] });
        }
        this.tone({ bus: this.threatBus, type: "sine", freq: 90, freqEnd: 40, t, dur: 1.2, peak: 0.6, attack: 0.005 });
        return;
      }
      case "JUMPSCARE_CHUTE_CRAWLER": {
        // lunging metal roar from the chute (low/gritty) + claw scrape
        this.tone({ bus: this.threatBus, type: "sawtooth", freq: 110, freqEnd: 55, t, dur: 1.2, peak: 0.5, attack: 0.003, filters: [{ type: "lowpass", freq: 900 }] });
        this.tone({ bus: this.threatBus, type: "square", freq: 165, freqEnd: 80, t: t + 0.02, dur: 1.0, peak: 0.25, attack: 0.003, filters: [{ type: "bandpass", freq: 500, q: 0.8 }] });
        this.noiseBurst({ bus: this.threatBus, t, dur: 0.9, peak: 0.5, attack: 0.01, filters: [{ type: "bandpass", freq: 600, q: 0.7 }] });
        this.tone({ bus: this.threatBus, type: "sine", freq: 70, freqEnd: 30, t, dur: 1.3, peak: 0.7, attack: 0.004 });
        return;
      }
      case "JUMPSCARE_THREE_STRIKES": {
        // three strike-bulb pops then a breaker slam + alarm buzz
        for (let i = 0; i < 3; i++) {
          this.noiseBurst({ bus: this.threatBus, t: t + i * 0.12, dur: 0.04, peak: 0.7, attack: 0.0005, filters: [{ type: "highpass", freq: 800 }] });
        }
        this.tone({ bus: this.threatBus, type: "square", freq: 440, t: t + 0.36, dur: 0.8, peak: 0.25, attack: 0.002, filters: [{ type: "lowpass", freq: 2500 }] });
        this.tone({ bus: this.threatBus, type: "square", freq: 466, t: t + 0.36, dur: 0.8, peak: 0.25, attack: 0.002, filters: [{ type: "lowpass", freq: 2500 }] });
        this.tone({ bus: this.threatBus, type: "sine", freq: 120, freqEnd: 35, t: t + 0.36, dur: 0.9, peak: 0.8, attack: 0.003 });
        return;
      }
      case "JUMPSCARE_OVERFLOW_TRAP": {
        // avalanche of laundry: descending tumbling impacts + trap clamp
        for (let i = 0; i < 6; i++) {
          const tt = t + i * 0.07;
          this.tone({ bus: this.threatBus, type: "sine", freq: 300 - i * 35, freqEnd: 90, t: tt, dur: 0.18, peak: 0.45, attack: 0.002 });
          this.noiseBurst({ bus: this.threatBus, t: tt, dur: 0.06, peak: 0.25, filters: [{ type: "bandpass", freq: 700, q: 1 }] });
        }
        this.tone({ bus: this.threatBus, type: "sawtooth", freq: 60, freqEnd: 28, t: t + 0.45, dur: 0.9, peak: 0.6, attack: 0.003, filters: [{ type: "lowpass", freq: 500 }] });
        this.noiseBurst({ bus: this.threatBus, t: t + 0.45, dur: 0.05, peak: 0.8, attack: 0.0005, filters: [{ type: "bandpass", freq: 1800, q: 0.8 }] });
        return;
      }
      case "JUMPSCARE_QUOTA_MISSED": {
        // 6:00 AM arrives with the quota unmet (v1.1): a detuned, sagging bell that curdles into a low drone
        for (const [f, amp] of [[660, 0.3], [1320, 0.12], [699, 0.22]]                      ) {
          this.tone({ bus: this.threatBus, type: "sine", freq: f, freqEnd: f * 0.5, t, dur: 1.1, peak: amp, attack: 0.004 });
        }
        this.tone({ bus: this.threatBus, type: "sawtooth", freq: 110, freqEnd: 45, t: t + 0.7, dur: 0.9, peak: 0.45, attack: 0.05, filters: [{ type: "lowpass", freq: 700 }] });
        this.noiseBurst({ bus: this.threatBus, t: t + 0.7, dur: 0.6, peak: 0.3, attack: 0.05, filters: [{ type: "bandpass", freq: 3000, q: 0.8 }] });
        return;
      }
      default:
        return;
    }
  }

  // ---- synthesis helpers -----------------------------------------------------------

          panForCue(cue         )                     {
    const sign = this.handedMirrorValue ? -1 : 1;
    switch (cue) {
      case "CRAWLER_SCRAPE":
      case "CRAWLER_CRITICAL_RATTLE":
      case "CRAWLER_RETREAT_THUD":
        return STEREO_PAN.CRAWLER * sign;
      case "LAMP_BZZT_POP":
      case "LAMP_CLACK":
        return STEREO_PAN.LAMP * sign;
      case "WATCHER_GLASS_TAP":
      case "WATCHER_PRE_FREEZE":
      case "WATCHER_RED_BULB":
        return STEREO_PAN.WATCHER;
      case "CONTAMINATION_BUZZ":
        return STEREO_PAN.CONTAMINATION * sign;
      case "REJECT_FLING":
        return STEREO_PAN.REJECT * sign;
      case "WIDOW_DRAG":
      case "WIDOW_BREATH":
      case "WIDOW_RETREAT_SCUTTLE":
        return WIDOW_PAN * sign;
      default:
        return undefined;
    }
  }

          pannedBus(bus               , basePan        )                {
    if (typeof this.ctx.createStereoPanner !== "function") return bus;
    const p = this.ctx.createStereoPanner();
    const pan = Math.max(-1, Math.min(1, basePan * (this.handedMirrorValue ? -1 : 1)));
    p.pan.value = pan;
    p.connect(bus);
    return p;
  }

          deadSilenceDrop(at        , durationS        , restore         )       {
    this.deadSilenceLog.push({ at, duration: durationS, restore });
    if (this.deadSilenceLog.length > 64) this.deadSilenceLog.shift();
    if (!this.bedRunning) return;
    this.bedBus.gain.cancelScheduledValues(at);
    this.bedBus.gain.setValueAtTime(0.0001, at);
    if (restore) {
      this.bedBus.gain.setTargetAtTime(this.levelsValue.bed * (this.pausedValue ? PAUSE_DUCK_FACTOR : 1), at + durationS, 0.08);
    }
  }

          timecardStamp(t        )       {
    // Chunky mechanical punch-clock clunk + spring return (v1.2 Intake / Shift Clear ritual)
    this.tone({ bus: this.uiBus, type: "sine", freq: 185, freqEnd: 65, t, dur: 0.09, peak: 0.5, attack: 0.002 });
    this.noiseBurst({ bus: this.uiBus, t, dur: 0.04, peak: 0.45, attack: 0.001, filters: [{ type: "bandpass", freq: 1400, q: 1.5 }] });
    this.noiseBurst({ bus: this.uiBus, t: t + 0.085, dur: 0.03, peak: 0.25, attack: 0.001, filters: [{ type: "bandpass", freq: 2800, q: 2.2 }] });
  }

          startSwitch(t        )       {
    // Heavy industrial toggle switch clack (v1.2 Tactile Start Switch)
    this.noiseBurst({ bus: this.uiBus, t, dur: 0.025, peak: 0.55, attack: 0.0005, filters: [{ type: "bandpass", freq: 2200, q: 1.8 }] });
    this.tone({ bus: this.uiBus, type: "triangle", freq: 260, freqEnd: 110, t: t + 0.015, dur: 0.07, peak: 0.35, attack: 0.001 });
  }

  // ---- v1.3 Hands-On cues ---------------------------------------------------------

  /** Build 3: stage-3 warning. Taps speed up toward the freeze while a faint filament whine rises into the Red Bulb band. */
  watcherPreFreeze(t        , dur        )       {
    const out = this.pannedBus(this.threatBus, STEREO_PAN.WATCHER);
    let at = t;
    let gap = 0.24;
    let i = 0;
    while (at < t + dur - 0.05) {
      this.noiseBurst({ bus: out, t: at, dur: 0.018, peak: 0.16 + 0.03 * i, attack: 0.0005, filters: [{ type: "bandpass", freq: 3800 + 300 * (i % 3), q: 5 }] });
      at += gap;
      gap = Math.max(0.07, gap * 0.72);
      i++;
    }
    this.tone({ bus: out, type: "sine", freq: 1820, freqEnd: 2250, t, dur, peak: 0.05, attack: dur * 0.85 });
  }

  // ---- v1.4 Night Wages cues -----------------------------------------------------

  /** Register ticks, one per pay-stub line, then a soft ka-ching on net. */
  payStubTally(t        , lines        )       {
    const n = Math.max(1, Math.min(8, Math.floor(lines)));
    const step = 0.14;
    for (let i = 0; i < n; i++) {
      const at = t + i * step;
      this.noiseBurst({ bus: this.uiBus, t: at, dur: 0.012, peak: 0.22, attack: 0.0005, filters: [{ type: "bandpass", freq: 2600, q: 3 }] });
      this.tone({ bus: this.uiBus, type: "square", freq: 900, t: at, dur: 0.02, peak: 0.04, attack: 0.0005, filters: [{ type: "lowpass", freq: 2500 }] });
    }
    const k = t + n * step + 0.08;
    this.noiseBurst({ bus: this.uiBus, t: k, dur: 0.03, peak: 0.25, attack: 0.0005, filters: [{ type: "bandpass", freq: 2000, q: 1.5 }] });
    for (const f of [1318, 1976]) {
      this.tone({ bus: this.uiBus, type: "triangle", freq: f, t: k + 0.03, dur: 0.5, peak: 0.08, attack: 0.002 });
    }
  }

  /** Punch-clock deduction buzz layered on top of STRIKE. */
  wageDock(t        )       {
    this.tone({ bus: this.uiBus, type: "square", freq: 110, t, dur: 0.22, peak: 0.1, attack: 0.003, filters: [{ type: "lowpass", freq: 900 }] });
    this.tone({ bus: this.uiBus, type: "square", freq: 116, t, dur: 0.22, peak: 0.08, attack: 0.003, filters: [{ type: "lowpass", freq: 900 }] });
    this.noiseBurst({ bus: this.uiBus, t, dur: 0.03, peak: 0.25, attack: 0.0005, filters: [{ type: "bandpass", freq: 1200, q: 1.2 }] });
  }

  /** Build 4: Graveyard pay banked: cash-drawer slide + ka-ching. */
  payBanked(t        )       {
    this.noiseBurst({ bus: this.uiBus, t, dur: 0.12, peak: 0.12, attack: 0.01, filters: [{ type: "bandpass", freq: 700, q: 1 }] });
    this.noiseBurst({ bus: this.uiBus, t: t + 0.13, dur: 0.03, peak: 0.25, attack: 0.0005, filters: [{ type: "bandpass", freq: 2000, q: 1.5 }] });
    for (const f of [1318, 1976]) this.tone({ bus: this.uiBus, type: "triangle", freq: f, t: t + 0.15, dur: 0.4, peak: 0.07, attack: 0.002 });
  }

  /** Build 4: career memo unlocked: teleprinter chatter then a single carriage bell. */
  memoUnlock(t        )       {
    for (let i = 0; i < 6; i++) {
      this.noiseBurst({ bus: this.uiBus, t: t + i * 0.06, dur: 0.012, peak: 0.14, attack: 0.0005, filters: [{ type: "bandpass", freq: 2400, q: 3 }] });
    }
    this.tone({ bus: this.uiBus, type: "sine", freq: 1568, t: t + 0.42, dur: 0.55, peak: 0.1, attack: 0.002 });
    this.tone({ bus: this.uiBus, type: "sine", freq: 3136, t: t + 0.42, dur: 0.25, peak: 0.025, attack: 0.002 });
  }

  /** Dull rubber stamp under the death card. */
  wagesWithheld(t        )       {
    this.tone({ bus: this.uiBus, type: "sine", freq: 150, freqEnd: 70, t, dur: 0.25, peak: 0.45, attack: 0.002 });
    this.noiseBurst({ bus: this.uiBus, t, dur: 0.06, peak: 0.3, attack: 0.001, filters: [{ type: "lowpass", freq: 900 }] });
  }

  /** Quota-met two-note bell (400–700 Hz, below the 6 AM chime). */
  quotaMetBell(t        )       {
    const notes = [[440, 0], [587, 0.32]];
    for (const [f, dt] of notes) {
      this.tone({ bus: this.uiBus, type: "sine", freq: f, t: t + dt, dur: 1.0, peak: 0.16, attack: 0.003 });
      this.tone({ bus: this.uiBus, type: "triangle", freq: f * 1.5, t: t + dt, dur: 0.5, peak: 0.03, attack: 0.003, filters: [{ type: "lowpass", freq: 700 }] });
    }
  }

  /** Garment dropped (no pay, no strike): soft cloth slump, deliberately not the wrong-swipe buzz. */
  clothSlump(t        )       {
    this.noiseBurst({ bus: this.coreBus, t, dur: 0.22, peak: 0.16, attack: 0.02, filters: [{ type: "lowpass", freq: 700 }] });
    this.tone({ bus: this.coreBus, type: "sine", freq: 130, freqEnd: 75, t: t + 0.05, dur: 0.2, peak: 0.12, attack: 0.01 });
  }

  /** Shift start: breaker clunk + machines spinning up. */
  shiftStartStinger(t        )       {
    this.noiseBurst({ bus: this.uiBus, t, dur: 0.04, peak: 0.35, attack: 0.0005, filters: [{ type: "bandpass", freq: 900, q: 1 }] });
    this.tone({ bus: this.uiBus, type: "sine", freq: 70, freqEnd: 45, t, dur: 0.3, peak: 0.4, attack: 0.003 });
    this.tone({ bus: this.uiBus, type: "sawtooth", freq: 40, freqEnd: 120, t: t + 0.1, dur: 1.0, peak: 0.05, attack: 0.3, filters: [{ type: "lowpass", freq: 400 }] });
  }

  /** 5:00 AM surge: one low clock-bell strike. */
  surgeStinger(t        )       {
    for (const [f, p] of [[220, 0.2], [330, 0.08], [495, 0.05]]) {
      this.tone({ bus: this.uiBus, type: "sine", freq: f, t, dur: 1.6, peak: p, attack: 0.002 });
    }
    this.noiseBurst({ bus: this.uiBus, t, dur: 0.02, peak: 0.2, attack: 0.0005, filters: [{ type: "bandpass", freq: 600, q: 2 }] });
  }

  /** Widow stage 1: wet fibrous drag, far (all energy kept in 1300–1750 Hz). */
  widowDrag(t        , dur        )       {
    const out = this.widowBus();
    const bp = [{ type: "bandpass", freq: 1500, q: 4 }];
    this.noiseBurst({ bus: out, t, dur, peak: 0.09, attack: dur * 0.5, filters: bp });
    let at = t + 0.1;
    while (at < t + dur - 0.05) {
      this.noiseBurst({ bus: out, t: at, dur: 0.02, peak: 0.07 + 0.05 * ((at - t) / dur), attack: 0.002, filters: [{ type: "bandpass", freq: 1350 + this.rand() * 350, q: 6 }] });
      at += 0.07 + this.rand() * 0.09;
    }
  }

  /** Widow stage 2: close breathing, louder, band sweep opening within 1300–1750 Hz. */
  widowBreath(t        , dur        )       {
    const out = this.widowBus();
    const half = dur / 2;
    for (let i = 0; i < 2; i++) {
      const at = t + i * half;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noise;
      const g = this.ctx.createGain();
      envelope(g, at, half * 0.95, 0.2 + i * 0.06, half * 0.45);
      const f = this.ctx.createBiquadFilter();
      f.type = "bandpass";
      f.Q.value = 3;
      f.frequency.setValueAtTime(1350, at);
      f.frequency.linearRampToValueAtTime(1700, at + half * 0.9);
      src.connect(g);
      g.connect(f);
      f.connect(out);
      src.start(at, this.rand() * 1.5);
      src.stop(at + half + 0.02);
    }
  }

  /** Widow retreat on relight: cut the stage sound, quick receding scuttle. */
  widowScuttle(t        )       {
    this.stopWidow(0.04);
    const out = this.pannedBus(this.threatBus, Math.min(1, WIDOW_PAN + 0.4));
    for (let i = 0; i < 9; i++) {
      this.noiseBurst({ bus: out, t: t + i * 0.045, dur: 0.012, peak: 0.16 * (1 - i / 9), attack: 0.0005, filters: [{ type: "bandpass", freq: 1550, q: 5 }] });
    }
  }

  /** Light menu-button tick (replaces reuse of the Start Switch clack). */
  uiTick(t        )       {
    this.noiseBurst({ bus: this.uiBus, t, dur: 0.012, peak: UI_TICK_PEAK, attack: 0.0005, filters: [{ type: "highpass", freq: 3000, q: 0.7 }, { type: "bandpass", freq: 4200, q: 2.5 }] });
    this.tone({ bus: this.uiBus, type: "sine", freq: 1850, freqEnd: 1500, t, dur: 0.035, peak: UI_TICK_PEAK * 0.35, attack: 0.0005 });
  }

  /** Muffled "nothing happened" click for inert controls, 12 dB under the UI tick. */
  deadClick(t        )       {
    this.noiseBurst({ bus: this.uiBus, t, dur: 0.02, peak: DEAD_CLICK_PEAK, attack: 0.001, filters: [{ type: "lowpass", freq: 700, q: 0.7 }] });
    this.tone({ bus: this.uiBus, type: "triangle", freq: 180, freqEnd: 120, t, dur: 0.05, peak: DEAD_CLICK_PEAK * 0.8, attack: 0.001 });
  }

  /** Bead-chain rattle grain; pitch and level rise with drag progress (0–1). */
  chainRattle(t        , progress        )       {
    const p = clamp01(progress);
    const out = this.pannedBus(this.threatBus, STEREO_PAN.LAMP);
    const beads = 2 + Math.round(p * 2);
    for (let i = 0; i < beads; i++) {
      const at = t + i * (0.018 + this.rand() * 0.012);
      this.noiseBurst({
        bus: out,
        t: at,
        dur: 0.012,
        peak: 0.05 + 0.11 * p,
        attack: 0.0005,
        filters: [{ type: "bandpass", freq: 3200 + 2400 * p + this.rand() * 400, q: 4 }],
      });
    }
  }

  /** Ratchet tick at the pull threshold (pairs with a haptic tick). */
  chainRatchet(t        )       {
    const out = this.pannedBus(this.threatBus, STEREO_PAN.LAMP);
    this.noiseBurst({ bus: out, t, dur: 0.015, peak: 0.4, attack: 0.0005, filters: [{ type: "bandpass", freq: 2900, q: 3 }] });
    this.tone({ bus: out, type: "square", freq: 1300, freqEnd: 900, t, dur: 0.03, peak: 0.08, attack: 0.0005, filters: [{ type: "lowpass", freq: 3500, q: 0.7 }] });
  }

  /** Soft spring-back rattle when a pull is released before the threshold. */
  chainSpringBack(t        )       {
    const out = this.pannedBus(this.threatBus, STEREO_PAN.LAMP);
    let at = t;
    for (let i = 0; i < 6; i++) {
      const decay = 1 - i / 6;
      this.noiseBurst({ bus: out, t: at, dur: 0.012, peak: 0.09 * decay, attack: 0.0005, filters: [{ type: "bandpass", freq: 3600 - i * 250, q: 4 }] });
      at += 0.035 + i * 0.012;
    }
  }

          surgeClockTick(t        )       {
    // Audible CRT clock tick during 5:00 AM Final-Hour Sprint (v1.2)
    this.noiseBurst({ bus: this.bedBus, t, dur: 0.015, peak: 0.22, attack: 0.0005, filters: [{ type: "bandpass", freq: 3400, q: 3.0 }] });
  }

          makeNoise(seconds        )                  {
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * seconds));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = this.rand() * 2 - 1;
    return buf;
  }

          rand()         {
    // xorshift32 — deterministic noise so tests and replays are stable
    let x = this.rngState;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.rngState = x >>> 0;
    return (this.rngState >>> 0) / 4294967296;
  }

          chain(filters                                                              , from               , to               )       {
    let node = from;
    for (const f of filters ?? []) {
      const bq = this.ctx.createBiquadFilter();
      bq.type = f.type;
      bq.frequency.value = f.freq;
      bq.Q.value = f.q ?? 1;
      node.connect(bq);
      node = bq;
    }
    node.connect(to);
  }

          noiseBurst(p   
                       
              
                
                 
                    
                  
                                                               
   )       {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    if (p.rate !== undefined) src.playbackRate.value = p.rate;
    const g = this.ctx.createGain();
    envelope(g, p.t, p.dur, p.peak, p.attack ?? 0.003);
    src.connect(g);
    this.chain(p.filters, g, p.bus);
    const offset = this.rand() * 1.5;
    src.start(p.t, offset);
    src.stop(p.t + p.dur + 0.02);
  }

          tone(p   
                       
                         
                 
                     
              
                
                 
                    
                                                               
   )       {
    const o = this.ctx.createOscillator();
    o.type = p.type;
    o.frequency.setValueAtTime(p.freq, p.t);
    if (p.freqEnd !== undefined) o.frequency.exponentialRampToValueAtTime(Math.max(1, p.freqEnd), p.t + p.dur);
    const g = this.ctx.createGain();
    envelope(g, p.t, p.dur, p.peak, p.attack ?? 0.003);
    o.connect(g);
    this.chain(p.filters, g, p.bus);
    o.start(p.t);
    o.stop(p.t + p.dur + 0.02);
  }
}

function envelope(g          , t        , dur        , peak        , attack        )       {
  const a = Math.min(attack, dur * 0.5);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
}

function clamp01(v        )         {
  return Math.max(0, Math.min(1, v));
}
