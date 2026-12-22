// SPIN CYCLE — Iris v1.2 Audio & Haptics Router Bridge
// Wires /js/audio/ (AudioUnlockManager, SoundscapeEngine, HapticsEngine, SpinCycleAudioRouter)
// Iris's v1.2 router handles dead-silence drops, directional stereo panning, 5 AM pitch-lift/ticks,
// timecard stamp, start switch, and Visual Audio Cues natively.

import {
  AudioUnlockManager,
  SoundscapeEngine,
  HapticsEngine,
  SpinCycleAudioRouter,
} from "./audio/index.js";

export class AudioBridge {
  constructor({ onVisualCue } = {}) {
    this.ctx = null;
    this.unlockMgr = null;
    this.soundscape = null;
    this.haptics = new HapticsEngine();
    this.router = null;
    this.enabled = true;
    this.visualAudioCues = true;
    this.onVisualCue = onVisualCue || null;
    this.levels = AudioBridge.loadLevels();
  }

  // ---- v1.4 volume sliders (Master / Ambience / SFX / Threats), persisted ----
  static get LEVELS_KEY() {
    return "spincycle.audioLevels.v1";
  }
  static loadLevels() {
    const def = { master: 1, bed: 1, sfx: 1, threats: 1 };
    try {
      const raw = globalThis.localStorage?.getItem(AudioBridge.LEVELS_KEY);
      if (!raw) return def;
      const v = JSON.parse(raw);
      for (const k of Object.keys(def)) {
        if (typeof v[k] === "number" && Number.isFinite(v[k])) def[k] = Math.max(0, Math.min(1, v[k]));
      }
    } catch {}
    return def;
  }
  /** Slider hook: setLevels({ master, bed (Ambience), sfx, threats }), each 0..1. Saved to localStorage. */
  setLevels(levels = {}) {
    for (const k of ["master", "bed", "sfx", "threats"]) {
      const v = levels[k];
      if (typeof v === "number" && Number.isFinite(v)) this.levels[k] = Math.max(0, Math.min(1, v));
    }
    this.soundscape?.setLevels(this.levels);
    try {
      globalThis.localStorage?.setItem(AudioBridge.LEVELS_KEY, JSON.stringify(this.levels));
    } catch {}
  }
  getLevels() {
    return { ...this.levels };
  }

  // ---- v1.4 Night Wages hooks ----
  playPayStubTally(lines = 5) {
    this.router?.playPayStubTally?.(lines);
  }
  playWagesWithheld() {
    this.router?.playWagesWithheld?.();
  }
  setShift(n) {
    this.router?.setShift?.(n);
  }

  ensureInit(targetEl) {
    if (this.ctx) {
      this.unlockMgr?.unlock?.();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.unlockMgr = new AudioUnlockManager(this.ctx);
    if (targetEl) this.unlockMgr.attach(targetEl);
    this.soundscape = new SoundscapeEngine(this.ctx, { muted: !this.enabled, levels: this.levels });
    this.router = new SpinCycleAudioRouter({
      soundscape: this.soundscape,
      haptics: this.haptics,
      visualAudioCues: this.visualAudioCues,
      onVisualCue: (cue) => {
        if (this.visualAudioCues && this.onVisualCue) this.onVisualCue(cue);
      },
    });
    this.unlockMgr.unlock();
  }

  setEnabled(on) {
    this.enabled = Boolean(on);
    this.soundscape?.setMuted(!this.enabled);
    this.unlockMgr?.setMuted?.(!this.enabled);
  }

  setVisualAudioCues(on) {
    this.visualAudioCues = Boolean(on);
    this.router?.setVisualAudioCues?.(this.visualAudioCues);
  }

  /** Cole QA (POLISH): mirror left/right Visual Audio Cue edges for handed layouts. */
  setHandedMirror(enabled) {
    this.router?.setHandedMirror?.(Boolean(enabled));
  }

  handleEvents(events) {
    if (!events || events.length === 0) return;
    for (const ev of events) {
      if (ev.type === "STRIKE_ESCALATED") {
        this.playTetherClink(ev.strikeLevel);
      } else if (ev.type === "FINAL_HOUR_SPRINT") {
        this.router?.setSurge?.(true);
      }
    }
    this.router?.handle(events);
  }

  tick(shiftClock) {
    if (!this.router) return;
    if (shiftClock) this.router.setShiftClock(shiftClock);
    this.router.tick();
  }

  playTimecardStamp() {
    if (typeof this.router?.playTimecardStamp === "function") {
      this.router.playTimecardStamp();
      return;
    }
    this.haptics.play("GARMENT_COMPLETED");
  }

  playStartSwitch() {
    if (typeof this.router?.playStartSwitch === "function") {
      this.router.playStartSwitch();
      return;
    }
    this.haptics.play("VALID_SWIPE");
  }

  playUiClick() {
    // v1.3: light UI tick (no longer reuses the Start Switch clack)
    if (typeof this.router?.playUiTick === "function") {
      this.router.playUiTick();
    }
  }

  /** v1.3: call with true on pause / visibilitychange / blur, false on resume. */
  setPaused(paused) {
    this.router?.setPaused?.(Boolean(paused));
  }

  playPracticeSnap() {
    this.haptics.play("VALID_SWIPE");
    this.soundscape?.play?.("CLOTH_SNAP", { pitchStep: 1 });
  }

  playTetherClink(strikeLevel = 1) {
    if (!this.ctx || !this.enabled) return;
    const t = this.ctx.currentTime;
    try {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(strikeLevel >= 2 ? 1560 : 1200, t);
      osc.frequency.exponentialRampToValueAtTime(520, t + 0.09);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.11, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.11);
    } catch {}
  }
}
