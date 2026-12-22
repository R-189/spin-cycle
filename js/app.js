// SPIN CYCLE — Complete Playable HTML5 Web App (v1.2)
// Integrates Marcus's v1.2 mechanics engine, Maya's v1.2 sprite expansion pack,
// Iris's v1.2 audio & haptics router, Elena's v1.2 tuning lock, and Cole's QA fixes.

import { GameEngine } from "./mechanics/gameEngine.js";
import { SwipeEngine } from "./mechanics/swipeEngine.js";
import { RULES, TUNING, WAGES } from "./mechanics/shiftConfig.js";
import { SpriteAtlas, garmentFrameForProgress, arrowFrameKey } from "./sprites.js";
import { AudioBridge } from "./audioBridge.js";
import { SHIFT_CARDS, GARMENT_LABELS, getClearCopy, getTerminationCopy } from "./copy.js";
import * as COPY from "./copy.js";
import { FLOATER_COPY, CONTROL_CAPTIONS, THREAT_PROMPTS, PAUSE_COPY, WAGES_COPY, INCIDENT_ENTITY, SCREEN_COPY, money } from "./copy.js";

// ---- v1.3 tuning (Nora's shiftConfig.js) -----------------------------------
function floaterLifeMs(category) {
  return TUNING.floaterLifeMs[category] ?? TUNING.floaterLifeMs.info;
}
const CHAIN_PULL_THRESHOLD = TUNING.chainPullThreshold;

// ---- v1.3 copy (Nora's copy.js) ---------------------------------------------
/** FLOATER_COPY entry: { text, category }, or a function returning that shape. */
const FLOATER_COPY_FALLBACK = {
  PAY_BANKED: { text: "PAY BANKED", category: "info" },
};
function floaterCopy(key, arg) {
  const missing = { text: String(key).replace(/_/g, " "), category: "info" };
  let entry = FLOATER_COPY?.[key] ?? FLOATER_COPY_FALLBACK[key] ?? missing;
  if (typeof entry === "function") {
    try { entry = entry(arg); } catch { entry = FLOATER_COPY_FALLBACK[key] ?? missing; }
  }
  if (!entry || typeof entry.text !== "string") entry = FLOATER_COPY_FALLBACK[key] ?? missing;
  return { text: entry.text, category: entry.category };
}
function threatPrompt(key) {
  return THREAT_PROMPTS[key];
}
/** CONTROL_CAPTIONS.{CHUTE_LATCH,LAMP_CHAIN}.{DISABLED,IDLE,LIVE}. control: "latch" | "chain". */
function controlCaption(control, state) {
  return CONTROL_CAPTIONS[control === "latch" ? "CHUTE_LATCH" : "LAMP_CHAIN"][state] ?? "";
}
function pauseCopy() {
  return PAUSE_COPY;
}

// ---- v1.3 sprite frame names (Clara). Each lists fallbacks used when the atlas lacks the frame. ----
const CONTROL_FRAMES = {
  latchReady: ["chute_latch/ready"],
  latchHeld: ["chute_latch/held_shut", "chute_latch/ready"],
  latchDisabled: ["chute_latch/disabled", "chute_latch/ready"],
  latchAlert: ["chute_latch/active_alert", "chute_latch/ready"],
  latchAlertPulse: ["chute_latch/active_alert_pulse", "chute_latch/active_alert", "chute_latch/ready"],
  // Clara's pull_chain/* frames are full lamp composites (lamp + its single chain), 192x336.
  chainInert: ["pull_chain/inert"],
  chainRestLit: ["pull_chain/rest_lit"],
  chainMidLit: ["pull_chain/mid_lit", "pull_chain/rest_lit"],
  chainPastLit: ["pull_chain/past_lit", "pull_chain/mid_lit", "pull_chain/rest_lit"],
  chainRestUnlit: ["pull_chain/rest_unlit"],
  chainMidUnlit: ["pull_chain/mid_unlit", "pull_chain/rest_unlit"],
  chainPastUnlit: ["pull_chain/past_unlit", "pull_chain/mid_unlit", "pull_chain/rest_unlit"],
  chainHint: [["pull_chain/hint_0"], ["pull_chain/hint_1"], ["pull_chain/hint_2"]],
  chainSnap: ["pull_chain/snap"],
};
function hasControlFrame(sheet, names) {
  return names.some((n) => n && atlas.getFrame(sheet, n));
}
function drawControlFrame(sheet, names, x, y, w, h, alpha = 1) {
  for (const n of names) {
    if (!n) continue;
    if (atlas.getFrame(sheet, n)) return atlas.drawFrame(ctx, sheet, n, x, y, w, h, alpha);
  }
  return false;
}

const canvas = document.getElementById("game-canvas");
const ctx = canvas.getContext("2d", { alpha: false });

const elBoot = document.getElementById("screen-boot");
const elBriefing = document.getElementById("screen-briefing");
const elClear = document.getElementById("screen-clear");
const elRetry = document.getElementById("screen-retry");
const elLoading = document.getElementById("loading-banner");
const elDesktopHints = document.getElementById("desktop-hints");
const elPracticeBar = document.getElementById("practice-bar");

const vacLeft = document.getElementById("vac-left");
const vacCenter = document.getElementById("vac-center");
const vacRight = document.getElementById("vac-right");
const vacWidow = document.getElementById("vac-widow");
const vacCaption = document.getElementById("vac-caption");

const STORAGE_PREFS = "spin_cycle_prefs";
const STORAGE_OT_BEST = "spin_cycle_overtime_best";
const STORAGE_S5_CLEARED = "spin_cycle_shift5_cleared";
const STORAGE_CAREER_PAY = "spincycle.careerPay.v1";
const STORAGE_REDUCE_FLASH = "spincycle.reduceFlashing.v1";
const STORAGE_SHIFT_BEST = "spincycle.shiftBest.v1";

function loadPrefs() {
  try {
    const raw = localStorage.getItem(STORAGE_PREFS);
    if (!raw) return { sound: true, visualCues: true, colorblind: false };
    const p = JSON.parse(raw);
    return {
      sound: p.sound !== false,
      visualCues: p.visualCues !== false,
      colorblind: Boolean(p.colorblind),
    };
  } catch {
    return { sound: true, visualCues: true, colorblind: false };
  }
}

function savePrefs(p) {
  try {
    localStorage.setItem(STORAGE_PREFS, JSON.stringify({
      sound: p.sound,
      visualCues: p.visualCues,
      colorblind: p.colorblind,
    }));
  } catch {}
}

function getOvertimeBest() {
  try { return Math.max(0, Number(localStorage.getItem(STORAGE_OT_BEST) || 0) || 0); } catch { return 0; }
}

function saveOvertimeBest(score) {
  const best = Math.max(getOvertimeBest(), score);
  try { localStorage.setItem(STORAGE_OT_BEST, String(best)); } catch {}
  return best;
}

function isShift5Cleared() {
  try { return localStorage.getItem(STORAGE_S5_CLEARED) === "1"; } catch { return false; }
}

function markShift5Cleared() {
  try { localStorage.setItem(STORAGE_S5_CLEARED, "1"); } catch {}
}

function getCareerPay() {
  try { return Math.max(0, Number(localStorage.getItem(STORAGE_CAREER_PAY) || 0) || 0); } catch { return 0; }
}

// Build 4 (H): credit a shift clear's net pay to career once per shift run, however often
// syncOverlays() runs on SHIFT_CLEAR (CLOCK OUT used to credit twice).
let careerCreditedRunId = null;
function creditClearCareerPay(snap, net) {
  const runId = snap.runId ?? null;
  if (runId !== null && careerCreditedRunId === runId) return getCareerPay();
  careerCreditedRunId = runId;
  return addCareerPay(net);
}

function addCareerPay(net) {
  const next = Math.round((getCareerPay() + Math.max(0, Number(net) || 0)) * 100) / 100;
  try { localStorage.setItem(STORAGE_CAREER_PAY, String(next)); } catch {}
  checkCareerMilestones(next);
  return next;
}

// ---- Build 4 (item 5): career memo unlocks (lore only) ----------------------
const STORAGE_CAREER_MEMOS = "spincycle.careerMemos.v1";
const careerMemoEvents = []; // CAREER_MEMO_UNLOCKED {milestone} log (exposed for tests)

function careerMilestones() {
  const list = Array.isArray(WAGES?.careerMilestones) ? WAGES.careerMilestones : [];
  return list.map(Number).filter((m) => Number.isFinite(m) && m > 0).sort((a, b) => a - b);
}
function getUnlockedMemos() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_CAREER_MEMOS) || "[]");
    return Array.isArray(raw) ? raw.map(Number).filter(Number.isFinite) : [];
  } catch { return []; }
}
function saveUnlockedMemos(list) {
  try { localStorage.setItem(STORAGE_CAREER_MEMOS, JSON.stringify(list)); } catch {}
}
function careerUnlockCopy() {
  return COPY.CAREER_UNLOCK_COPY ?? {};
}
/** Unlock every milestone that career pay has reached and that is not yet stored. Permanent; each fires once. */
function checkCareerMilestones(career = getCareerPay()) {
  const milestones = careerMilestones();
  if (!milestones.length) return [];
  const unlocked = getUnlockedMemos();
  const fresh = milestones.filter((m) => career + 1e-9 >= m && !unlocked.includes(m));
  if (!fresh.length) return [];
  saveUnlockedMemos([...unlocked, ...fresh].sort((a, b) => a - b));
  for (const m of fresh) {
    const ev = { type: "CAREER_MEMO_UNLOCKED", milestone: m, t: engine?.now ?? 0 };
    careerMemoEvents.push(ev);
    emitAppEvent(ev);
    try { window.dispatchEvent(new CustomEvent("spincycle:event", { detail: ev })); } catch {}
    const c = careerUnlockCopy();
    let entry = null;
    try { entry = typeof c.floater === "function" ? c.floater(m) : c.floater; } catch {}
    addFloater(entry?.text ?? "MEMO UNLOCKED: " + money(m), entry?.category || "info", "#4ADE80");
  }
  renderCareerMemos();
  return fresh;
}
function renderCareerMemos() {
  const box = document.getElementById("career-memos");
  if (!box) return;
  const milestones = careerMilestones();
  box.classList.toggle("hidden", milestones.length === 0);
  if (!milestones.length) return;
  const c = careerUnlockCopy();
  const unlocked = getUnlockedMemos();
  const header = box.querySelector(".career-memos-header");
  if (header) header.textContent = c.terminalHeader ?? "PERSONNEL FILE // UNIT 06";
  const list = box.querySelector(".career-memos-list");
  if (!list) return;
  list.innerHTML = milestones.map((m) => {
    if (unlocked.includes(m)) {
      const memo = c.memos?.[m] ?? {};
      const title = memo.title ?? "MEMO: " + money(m);
      const body = memo.body ?? "";
      return '<li class="career-memo unlocked"><div class="career-memo-title">' + escapeHtml(title) + '</div>' + (body ? '<div class="career-memo-body">' + escapeHtml(body) + '</div>' : "") + '</li>';
    }
    let locked;
    try { locked = typeof c.locked === "function" ? c.locked(m) : c.locked; } catch {}
    return '<li class="career-memo locked">' + escapeHtml(locked ?? "[ RESTRICTED: CAREER EARNINGS " + money(m) + " ]") + '</li>';
  }).join("");
}

function loadReduceFlashing() {
  try { return localStorage.getItem(STORAGE_REDUCE_FLASH) === "1"; } catch { return false; }
}

function saveReduceFlashing(val) {
  try { localStorage.setItem(STORAGE_REDUCE_FLASH, val ? "1" : "0"); } catch {}
}

function loadShiftBest() {
  try {
    const raw = localStorage.getItem(STORAGE_SHIFT_BEST);
    return raw ? JSON.parse(raw) : {};
  } catch { return {}; }
}

function saveShiftBest(data) {
  try { localStorage.setItem(STORAGE_SHIFT_BEST, JSON.stringify(data)); } catch {}
}

function recordShiftClearBest(shiftId, netPay, overtimeItems, strikes) {
  const all = loadShiftBest();
  const prev = all[shiftId] || {};
  const isNewBestOt = overtimeItems > (prev.bestOvertime || 0);
  all[shiftId] = {
    cleared: true,
    bestPay: Math.max(prev.bestPay || 0, Math.max(0, Number(netPay) || 0)),
    bestOvertime: Math.max(prev.bestOvertime || 0, Math.max(0, Number(overtimeItems) || 0)),
    fewestViolations: prev.fewestViolations == null ? strikes : Math.min(prev.fewestViolations, strikes),
  };
  saveShiftBest(all);
  return { entry: all[shiftId], isNewBestOt };
}

function recordGraveyardBestLevel(level) {
  const all = loadShiftBest();
  const prev = all[6] || {};
  all[6] = { ...prev, bestGraveyardLevel: Math.max(prev.bestGraveyardLevel || 0, Math.max(0, Number(level) || 0)) };
  saveShiftBest(all);
}

const savedPrefs = loadPrefs();
const settings = {
  sound: savedPrefs.sound,
  visualCues: savedPrefs.visualCues,
  colorblind: savedPrefs.colorblind,
  reduceFlashing: loadReduceFlashing(),
  selectedShift: 1,
};

// First-run Shift 1 intake ritual & 2-swipe untimed Clock-In Test Fold state
const ritual = {
  hasStampedIntake: false,
  hasDoneWarmup: false,
  practiceActive: false,
  practiceStep: 0, // 0 = RIGHT, 1 = DOWN
  practiceSteps: [
    { shown: "RIGHT", required: "RIGHT", modifier: "NONE", swipesRequired: 1 },
    { shown: "DOWN", required: "DOWN", modifier: "NONE", swipesRequired: 1 },
  ],
};

const atlas = new SpriteAtlas();

// Visual Audio Cue helper wired to Iris's router
const fx = {
  shakeMs: 0,
  shakeAmp: 0,
  redFlashAlpha: 0,
  crtGlitchMs: 0,
  chainPullMs: 0,
  garmentKickX: 0,
  garmentKickY: 0,
  garmentScale: 1,
  garmentFailedMs: 0,
  arrowErrorMs: 0,
  lastStrikeReason: null,
  jumpscareElapsedMs: 0,
  jumpscareDurationMs: 1350,
  tetherClinkMs: 0,
  flowReliefGlowMs: 0,
  trails: new Map(), // pointerId -> { points: [{x,y,t}], status: 'drag'|'ok'|'err', angle: 0, lastX, lastY }
  fadingTrails: [],  // { x, y, angle, status: 'ok'|'err', lifeMs, maxMs }
  vfxBursts: [],     // { kind: 'lint_puff'|'grime_burst'|'fold_snap', x, y, size, elapsedMs, fps, frames }
  floaters: [],      // { text, x, y, color, lifeMs, maxMs }
  moneyFlashMs: 0,
  moneyFlashColor: "green",
  droppedOverlayMs: 0,
  widowRetreatMs: 0,
  widowRetreatTotalMs: 433,
  clockedOutEarly: false,
  vacTimers: { left: 0, center: 0, right: 0, widow: 0, caption: 0 },
};

function triggerVac(side, caption, danger = false) {
  if (!settings.visualCues) return;
  const now = performance.now();
  if (side === "left") { vacLeft.classList.add("active"); fx.vacTimers.left = now + 700; }
  else if (side === "center" || side === "top") { vacCenter.classList.add("active"); fx.vacTimers.center = now + 800; }
  else if (side === "right") { vacRight.classList.add("active"); fx.vacTimers.right = now + 700; }
  else if (side === "widow" && vacWidow) { vacWidow.classList.add("active"); fx.vacTimers.widow = now + 850; }
  if (caption) {
    vacCaption.textContent = caption;
    vacCaption.classList.toggle("danger", danger);
    vacCaption.classList.add("show");
    fx.vacTimers.caption = now + 1100;
  }
}

const audio = new AudioBridge({
  onVisualCue: (cue) => {
    const isWidow = cue.shape === "TENDRIL" || cue.threat === "WIDOW";
    const edge = isWidow ? "widow" : (cue.edge === "left" ? "left" : cue.edge === "right" ? "right" : "center");
    const label = cue.label || (isWidow ? "[PULL LAMP CHAIN]" : edge === "left" ? "[CHUTE SCRAPE]" : edge === "right" ? "[LAMP BUZZ]" : "[WINDOW TAP]");
    triggerVac(edge, label, isWidow || cue.pulses >= 3);
  },
});

// Stage geometry in CSS points (pt)
let stageW = 390;
let stageH = 844;
let dpr = Math.min(window.devicePixelRatio || 1, 2);
let deviceClass = "iphone";

const layout = {
  width: 390,
  height: 844,
  swipePad: { x: 0, y: 380, w: 390, h: 464 },
  chuteLatch: { x: 10, y: 12, w: 76, h: 76 },
  lampChain: { x: 304, y: 12, w: 76, h: 76 },
};

function computeLayout() {
  const rect = canvas.parentElement.getBoundingClientRect();
  stageW = Math.max(320, Math.round(rect.width));
  stageH = Math.max(480, Math.round(rect.height));
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  deviceClass = Math.min(stageW, stageH) >= 680 ? "ipad" : "iphone";

  canvas.width = Math.round(stageW * dpr);
  canvas.height = Math.round(stageH * dpr);

  const topH = Math.round(stageH * 0.25);
  const midH = Math.round(stageH * 0.20);
  const padY = topH + midH;
  const padH = stageH - padY;

  const hitSize = Math.max(64, Math.min(deviceClass === "ipad" ? 108 : 84, Math.round(topH * 0.56)));
  const marginX = deviceClass === "ipad" ? 20 : 10;
  const marginY = Math.max(6, Math.round(topH * 0.06));

  layout.width = stageW;
  layout.height = stageH;
  layout.swipePad = { x: 0, y: padY, w: stageW, h: padH };
  layout.chuteLatch = { x: marginX, y: marginY, w: hitSize, h: hitSize };
  layout.lampChain = { x: stageW - marginX - hitSize, y: marginY, w: hitSize, h: hitSize };
}

computeLayout();

let swipeEngine = new SwipeEngine({ device: deviceClass, layout });
swipeEngine.chainPullThreshold = CHAIN_PULL_THRESHOLD;
let engine = new GameEngine({
  seed: Date.now() & 0xffff,
  device: deviceClass,
  swipeEngine,
});

window.addEventListener("resize", () => {
  computeLayout();
  if (swipeEngine.device !== deviceClass && engine.state === "BOOT_CRT") {
    swipeEngine = new SwipeEngine({ device: deviceClass, layout });
    swipeEngine.chainPullThreshold = CHAIN_PULL_THRESHOLD;
    engine = new GameEngine({ seed: Date.now() & 0xffff, device: deviceClass, swipeEngine });
  }
});

function updateVac(now) {
  if (fx.vacTimers.left && now > fx.vacTimers.left) { vacLeft.classList.remove("active"); fx.vacTimers.left = 0; }
  if (fx.vacTimers.center && now > fx.vacTimers.center) { vacCenter.classList.remove("active"); fx.vacTimers.center = 0; }
  if (fx.vacTimers.right && now > fx.vacTimers.right) { vacRight.classList.remove("active"); fx.vacTimers.right = 0; }
  if (fx.vacTimers.widow && now > fx.vacTimers.widow) { vacWidow?.classList.remove("active"); fx.vacTimers.widow = 0; }
  if (fx.vacTimers.caption && now > fx.vacTimers.caption) { vacCaption.classList.remove("show"); fx.vacTimers.caption = 0; }
}

// v1.3 floater style: defaults match Clara's sprites/floater-style.json, which overrides them at load.
const FLOATER_STYLE = {
  outlineColor: "#050706",
  outlineWidth: 1,
  plateColor: "#0B0E0C",
  plateAlpha: 0.7,
  platePadX: 10,
  platePadY: 6,
  borderColor: "#2A302C",
  borderWidth: 2,
  accentWidth: 4,
  fontPx: { iphone: 24, ipad: 28 },
  maxOnScreen: 3,
  holdFrac: 0.7, // full opacity for the first 70% of life, fade over the last 30%
  stackGap: 6,
  colors: { info: "#C7D6B5", warning: "#E8A838", critical: "#E53935" },
};
function floaterFontPx() {
  return deviceClass === "ipad" ? FLOATER_STYLE.fontPx.ipad : FLOATER_STYLE.fontPx.iphone;
}
function hexToRgba(hex, alpha) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || ""));
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}
/** Load Clara's floater style spec; keep defaults if it is missing or malformed. */
async function loadFloaterStyle() {
  try {
    const res = await fetch("./sprites/floater-style.json");
    if (!res.ok) return;
    const spec = await res.json();
    const st = FLOATER_STYLE;
    if (spec.font?.family) st.fontFamily = String(spec.font.family) + (spec.font.family.includes("monospace") ? "" : ", monospace");
    if (spec.font?.min_px) st.minFontPx = { iphone: spec.font.min_px.iphone ?? 22, ipad: spec.font.min_px.ipad ?? 28 };
    if (spec.font?.base_px) {
      st.fontPx.iphone = Math.max(spec.font.min_px?.iphone ?? 22, spec.font.base_px.iphone ?? 24);
      st.fontPx.ipad = Math.max(spec.font.min_px?.ipad ?? 28, spec.font.base_px.ipad ?? 28);
    }
    if (spec.outline?.color) st.outlineColor = spec.outline.color;
    if (spec.outline?.width_px) st.outlineWidth = spec.outline.width_px;
    const pl = spec.plate;
    if (pl) {
      if (pl.color) st.plateColor = pl.color;
      if (typeof pl.alpha === "number") st.plateAlpha = pl.alpha;
      if (typeof pl.padding_x_px === "number") st.platePadX = pl.padding_x_px;
      if (typeof pl.padding_y_px === "number") st.platePadY = pl.padding_y_px;
      if (pl.border?.color) st.borderColor = pl.border.color;
      if (typeof pl.border?.width_px === "number") st.borderWidth = pl.border.width_px;
      if (typeof pl.accent_bar?.width_px === "number") st.accentWidth = pl.accent_bar.width_px;
    }
    for (const k of ["info", "warning", "critical"]) if (spec.categories?.[k]?.color) st.colors[k] = spec.categories[k].color;
    if (spec.stacking?.max_visible) st.maxOnScreen = spec.stacking.max_visible;
    if (typeof spec.stacking?.gap_px === "number") st.stackGap = spec.stacking.gap_px;
  } catch {}
}
function floaterBoxH() {
  return floaterFontPx() + FLOATER_STYLE.platePadY * 2;
}
/**
 * v1.3: addFloater(text, category, color). category: "info" | "warning" | "critical".
 * Legacy calls addFloater(text, color, yFrac) are still accepted (treated as info).
 * Life comes from TUNING.floaterLifeMs[category]. Stack is vertical, max 3, oldest dropped first.
 */
const FLOATER_PRIO = { info: 0, warning: 1, critical: 2 };
function addFloater(text, category = "info", color) {
  if (typeof category === "string" && category.startsWith("#")) { color = category; category = "info"; }
  if (!["info", "warning", "critical"].includes(category)) category = "info";
  const life = floaterLifeMs(category);
  fx.floaters.push({
    text, category, x: stageW * 0.5, y: 0,
    color: FLOATER_STYLE.colors[category],
    lifeMs: life, maxMs: life,
  });
  while (fx.floaters.length > FLOATER_STYLE.maxOnScreen) {
    let dropIdx = 0;
    let minPrio = FLOATER_PRIO[fx.floaters[0].category] ?? 0;
    for (let i = 1; i < fx.floaters.length; i++) {
      const p = FLOATER_PRIO[fx.floaters[i].category] ?? 0;
      if (p < minPrio) { minPrio = p; dropIdx = i; }
    }
    fx.floaters.splice(dropIdx, 1);
  }
  layoutFloaters();
}
/** Build 3 Item 1: step-arrow & timer rects in middle band for overlap checks. */
function getArrowZoneRect() {
  const midH = Math.round(stageH * 0.20);
  const midY = layout.swipePad.y - midH;
  const barTop = midY + 24;
  const timerH = Math.max(18, Math.round(midH * 0.19));
  const timerY = midY + midH - timerH - 8;
  const arrowZoneH = timerY - barTop - 4;
  return {
    arrows: { x: 12, y: barTop, w: stageW - 24, h: arrowZoneH },
    timer: { x: 12, y: timerY, w: stageW - 24, h: timerH },
  };
}

/** Build 3 Item 1: floater stack anchor rect strictly below middle band (arrows+timer) AND HUD money/badge. */
function computeFloaterAnchorRect() {
  const hud = computeWagesHudRects();
  const pad = layout.swipePad;
  const brickBottom = pad.y + Math.round(pad.h * 0.17);
  const hudBottom = Math.max(brickBottom, hud.badge.y + hud.badge.h, hud.money.y + hud.money.h + 2);
  const y = hudBottom + 6;
  const maxH = Math.max(floaterBoxH(), Math.min(pad.y + pad.h - y - 56, FLOATER_STYLE.maxOnScreen * floaterBoxH() + (FLOATER_STYLE.maxOnScreen - 1) * FLOATER_STYLE.stackGap));
  return { x: 12, y, w: stageW - 24, h: maxH };
}

/**
 * Build 4 (E2): floater fit, per sprites/floater-style.json "fit" (Clara). All sizes data-driven.
 * 1. maxPlateW = floater anchor width (stageW - 24).
 * 2. availTextW = maxPlateW - 2 * platePadX.
 * 3. measure at base font; 4. if wider, shrink: floor(base * avail / width), then step down 1px to min_px.
 * 5. plateW = min(maxPlateW, textW + 2 * platePadX), centred, clamped inside the anchor.
 * 6. only if still too wide at min_px: wrap to 2 lines (shrink the wrapped lines only if needed).
 */
function floaterFontFamily() {
  return FLOATER_STYLE.fontFamily || "ui-monospace, monospace";
}
function floaterSpecMinPx() {
  const m = FLOATER_STYLE.minFontPx;
  const v = deviceClass === "ipad" ? (m?.ipad ?? 28) : (m?.iphone ?? 22);
  return Math.min(v, floaterFontPx());
}
function measureFloaterLines(lines, fontPx) {
  ctx.save();
  ctx.font = "bold " + fontPx + "px " + floaterFontFamily();
  let w = 0;
  for (const l of lines) w = Math.max(w, ctx.measureText(l).width);
  ctx.restore();
  return w;
}
function splitFloaterTwoLines(text) {
  const words = String(text).split(/\s+/).filter(Boolean);
  if (words.length < 2) return null;
  let best = null, bestW = Infinity;
  for (let i = 1; i < words.length; i++) {
    const a = words.slice(0, i).join(" "), b = words.slice(i).join(" ");
    const w = measureFloaterLines([a, b], floaterFontPx());
    if (w < bestW) { bestW = w; best = [a, b]; }
  }
  return best;
}
function shrinkFloaterFont(lines, availTextW, from, floor) {
  let fontPx = from;
  const w0 = measureFloaterLines(lines, fontPx);
  if (w0 > availTextW) fontPx = Math.max(floor, Math.min(fontPx, Math.floor(fontPx * availTextW / w0)));
  while (fontPx > floor && measureFloaterLines(lines, fontPx) > availTextW) fontPx--;
  return fontPx;
}
function fitFloater(fl) {
  const st = FLOATER_STYLE;
  const anchor = computeFloaterAnchorRect();
  const maxPlateW = anchor.w;
  const availTextW = maxPlateW - st.platePadX * 2;
  const base = floaterFontPx();
  const minPx = floaterSpecMinPx();
  let lines = [String(fl.text)];
  let fontPx = base;
  if (measureFloaterLines(lines, base) > availTextW) {
    fontPx = shrinkFloaterFont(lines, availTextW, base, minPx);
    if (measureFloaterLines(lines, fontPx) > availTextW) {
      const two = splitFloaterTwoLines(fl.text);
      if (two) {
        lines = two;
        fontPx = shrinkFloaterFont(lines, availTextW, minPx, Math.min(minPx, 10));
      }
    }
  }
  const textW = measureFloaterLines(lines, fontPx);
  const lineH = Math.round(fontPx * 1.15);
  const bw = Math.min(maxPlateW, Math.ceil(textW) + st.platePadX * 2);
  const bh = (lines.length === 1 ? fontPx : lineH * lines.length) + st.platePadY * 2;
  fl.fit = { lines, fontPx, bw, bh, lineH, anchorX: anchor.x, anchorW: anchor.w };
  return fl.fit;
}

/** Stack floaters vertically inside the tabletop anchor rect, never overlapping arrows, timer, or HUD. */
function layoutFloaters() {
  const gap = FLOATER_STYLE.stackGap;
  const anchor = computeFloaterAnchorRect();
  let top = anchor.y;
  for (const fl of fx.floaters) {
    const fit = fitFloater(fl);
    fl.x = stageW * 0.5;
    fl.y = top + fit.bh / 2;
    // Clamp plate inside the floater anchor rect [anchor.x, anchor.x + anchor.w].
    const half = fit.bw / 2;
    fl.x = Math.max(fit.anchorX + half, Math.min(fit.anchorX + fit.anchorW - half, fl.x));
    top += fit.bh + gap;
  }
}
function addFloaterKey(key, arg, color) {
  const c = floaterCopy(key, arg);
  addFloater(c.text, c.category, color);
}

function spawnVfx(kind, x, y, size = 110) {
  const frames = kind === "fold_snap" ? 3 : 4;
  const fps = kind === "fold_snap" ? 18 : 16;
  fx.vfxBursts.push({ kind, x, y, size, elapsedMs: 0, fps, frames });
}

function dirToAngle(dir) {
  if (dir === "RIGHT") return 0;
  if (dir === "DOWN") return Math.PI * 0.5;
  if (dir === "LEFT") return Math.PI;
  return -Math.PI * 0.5; // UP
}

function spawnTrailStamp(x, y, dir, status) {
  fx.fadingTrails.push({
    x,
    y,
    angle: dirToAngle(dir),
    status,
    lifeMs: 260,
    maxMs: 260,
  });
}

// ---- Settings & Overtime Gate UI Sync --------------------------------------

function syncPrefsButtons() {
  const bSound = document.getElementById("toggle-sound");
  const bVac = document.getElementById("toggle-vac");
  const bCb = document.getElementById("toggle-cb");

  bSound.textContent = `SOUND: ${settings.sound ? "ON" : "OFF"}`;
  bSound.classList.toggle("on", settings.sound);
  bSound.setAttribute("aria-pressed", String(settings.sound));

  bVac.textContent = `VISUAL CUES: ${settings.visualCues ? "ON" : "OFF"}`;
  bVac.classList.toggle("on", settings.visualCues);
  bVac.setAttribute("aria-pressed", String(settings.visualCues));

  bCb.textContent = `COLORBLIND: ${settings.colorblind ? "ON" : "OFF"}`;
  bCb.classList.toggle("on", settings.colorblind);
  bCb.setAttribute("aria-pressed", String(settings.colorblind));

  const rfLabel = COPY.SCREEN_COPY?.reduceFlashing || "REDUCE FLASHING";
  for (const id of ["toggle-reduce-flash", "toggle-pause-reduce-flash"]) {
    const btn = document.getElementById(id);
    if (!btn) continue;
    btn.textContent = `${rfLabel}: ${settings.reduceFlashing ? "ON" : "OFF"}`;
    btn.classList.toggle("on", settings.reduceFlashing);
    btn.setAttribute("aria-pressed", String(settings.reduceFlashing));
  }

  audio.setEnabled(settings.sound);
  audio.setVisualAudioCues(settings.visualCues);
}

function applyScreenCopy() {
  const set = (id, text) => { const el = document.getElementById(id); if (el && text != null) el.textContent = text; };
  document.title = SCREEN_COPY.docTitle;
  set("terminal-header-text", SCREEN_COPY.terminalHeader);
  set("terminal-rev-text", SCREEN_COPY.revision);
  set("select-assignment-label", SCREEN_COPY.selectAssignment);
  set("btn-clock-in", SCREEN_COPY.clockIn);
  set("practice-banner-text", SCREEN_COPY.practiceBanner);
  set("intake-card-header", SCREEN_COPY.intakeCardHeader);
  set("intake-card-text", SCREEN_COPY.intakeInstruction);
  set("clear-header-text", SCREEN_COPY.complianceVerified);
  set("retry-header-text", SCREEN_COPY.incidentHeader ?? "INCIDENT REPORT // UNIT 06");
  set("retry-terminated-text", SCREEN_COPY.terminated ?? "TERMINATED");
  set("btn-retry", SCREEN_COPY.retryShift);
  set("btn-retry-menu", SCREEN_COPY.mainTerminal);
  set("btn-clear-menu", SCREEN_COPY.mainTerminal);
  set("btn-briefing-back", SCREEN_COPY.changeShift);
  set("loading-banner-text", SCREEN_COPY.crtBoot);
  set("pay-stub-title", WAGES_COPY.stubTitle);
  set("retry-withheld-text", WAGES_COPY.withheld);
  set("btn-clock-out", COPY.CLOCK_OUT_COPY?.button || COPY.SCREEN_COPY?.clockOut || "CLOCK OUT");
}

function syncShiftProgressButtons() {
  const all = loadShiftBest();
  const pc = COPY.SHIFT_PROGRESS_COPY || {};
  document.querySelectorAll("#shift-buttons .shift-btn").forEach((btn) => {
    const sid = Number(btn.dataset.shift);
    const rec = all[sid];
    btn.querySelector(".shift-meta")?.remove();
    btn.classList.toggle("cleared", Boolean(rec?.cleared));
    if (sid >= 1 && sid <= 5 && rec?.cleared) {
      const meta = document.createElement("span");
      meta.className = "shift-meta";
      const parts = [pc.cleared ? `✓ ${pc.cleared}` : "✓ CLEARED"];
      if (rec.bestPay > 0) parts.push(money(rec.bestPay));
      if (rec.bestOvertime > 0) parts.push(`+${rec.bestOvertime} OT`);
      meta.textContent = parts.join(" · ");
      btn.appendChild(meta);
    } else if (sid === 6 && rec?.bestGraveyardLevel > 0) {
      const meta = document.createElement("span");
      meta.className = "shift-meta";
      meta.textContent = pc.bestGraveyardLevel ? pc.bestGraveyardLevel(rec.bestGraveyardLevel) : `BEST LVL ${rec.bestGraveyardLevel}`;
      btn.appendChild(meta);
    }
  });
}

function syncVolumeSliders() {
  const levels = audio.getLevels();
  document.querySelectorAll('input[type="range"][data-vol]').forEach((inp) => {
    const k = inp.dataset.vol;
    if (k in levels) inp.value = String(Math.round(levels[k] * 100));
  });
}

function bindVolumeSliders() {
  document.querySelectorAll('input[type="range"][data-vol]').forEach((inp) => {
    inp.addEventListener("input", () => {
      const k = inp.dataset.vol;
      const v = Math.max(0, Math.min(1, Number(inp.value) / 100));
      audio.setLevels({ [k]: v });
      syncVolumeSliders();
    });
  });
  syncVolumeSliders();
}

function syncOvertimeGate() {
  const otBtn = document.querySelector('#shift-buttons .shift-btn[data-shift="6"]');
  if (!otBtn) return;
  const unlocked = isShift5Cleared();
  otBtn.disabled = !unlocked;
  otBtn.innerHTML = unlocked
    ? `${SCREEN_COPY.modeButton6.label}<small>${SCREEN_COPY.modeButton6.name}</small>`
    : `${SCREEN_COPY.modeButton6.label}<small>LOCKED // S5</small>`;
  if (!unlocked && settings.selectedShift === 6) {
    settings.selectedShift = 1;
    document.querySelectorAll("#shift-buttons .shift-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.shift === "1");
    });
  }
}

function syncOverlays() {
  const s = engine.state;
  const inPractice = ritual.practiceActive;

  elBoot.classList.toggle("hidden", s !== "BOOT_CRT");
  elBriefing.classList.toggle("hidden", inPractice || (s !== "SHIFT_BRIEFING" && s !== "ENDLESS_OVERTIME"));
  elClear.classList.toggle("hidden", s !== "SHIFT_CLEAR");
  elRetry.classList.toggle("hidden", s !== "RETRY_OR_MENU");
  elPracticeBar.classList.toggle("hidden", !inPractice);
  elDesktopHints.classList.toggle("visible", s === "SHIFT_ACTIVE" || inPractice);

  if (s === "BOOT_CRT") {
    renderCareerMemos();
    syncOvertimeGate();
    syncShiftProgressButtons();
    const bestEl = document.getElementById("overtime-best-line");
    if (bestEl) bestEl.textContent = SCREEN_COPY.graveyardRecord(getOvertimeBest());
    const careerEl = document.getElementById("career-earnings-line");
    if (careerEl) careerEl.textContent = SCREEN_COPY.careerEarnings(getCareerPay());
  }

  if (!inPractice && (s === "SHIFT_BRIEFING" || s === "ENDLESS_OVERTIME")) {
    const shiftId = s === "ENDLESS_OVERTIME" ? 6 : engine.snapshot().shiftId;
    const card = SHIFT_CARDS[shiftId] || SHIFT_CARDS[1];
    document.getElementById("briefing-header").textContent = `${card.label} // ${card.name}`;
    document.getElementById("briefing-quota").textContent = `QUOTA: ${card.quotaText}`;
    document.getElementById("briefing-lines").innerHTML = card.lines.map((l) => `<p>${l}</p>`).join("");
    document.getElementById("briefing-tips").innerHTML = card.tips.map((t) => `<p>${t}</p>`).join("");

    // Shift 1 first-run Intake Card ritual
    const needsIntake = shiftId === 1 && !ritual.hasStampedIntake;
    const intakeBox = document.getElementById("intake-card-box");
    const beginBtn = document.getElementById("btn-begin-shift");
    const stampBadge = document.getElementById("intake-stamp-badge");
    const stampBtn = document.getElementById("btn-stamp-intake");
    intakeBox.classList.toggle("hidden", shiftId !== 1);
    intakeBox.classList.toggle("stamped", ritual.hasStampedIntake);
    stampBadge.textContent = ritual.hasStampedIntake ? "CLOCKED IN" : "UNSTAMPED";
    stampBadge.classList.toggle("stamped", ritual.hasStampedIntake);
    stampBtn.textContent = ritual.hasStampedIntake ? "CLOCKED IN ✓" : "STAMP INTAKE CARD";
    stampBtn.classList.toggle("stamped", ritual.hasStampedIntake);
    document.getElementById("intake-timecard-sprite")?.classList.toggle("clocked", ritual.hasStampedIntake);
    beginBtn.disabled = needsIntake;
    beginBtn.classList.remove("flipped");
    document.getElementById("begin-shift-label").textContent =
      shiftId === 1 && !ritual.hasDoneWarmup ? "FLIP START SWITCH // TEST FOLD" : SCREEN_COPY.startSwitch;
    requestAnimationFrame(() => drawNineSlicePanel("briefing-panel-art", "#screen-briefing .briefing-panel", "backlog_ui", "ui/briefing_panel"));
  }

  if (s === "SHIFT_CLEAR") {
    const snap = engine.snapshot();
    const stats = engine.shiftStats;
    const pay = snap.pay || { base: 0, overtime: 0, hazard: 0, deductions: 0, net: 0 };
    if (snap.shiftId === 5) markShift5Cleared();
    const overtimeItems = Math.max(0, stats.processed - snap.quota);
    const bestRes = recordShiftClearBest(snap.shiftId, pay.net, overtimeItems, stats.strikes);
    const careerTotal = creditClearCareerPay(snap, pay.net);
    audio.playTimecardStamp();
    document.getElementById("timecard-stamp").textContent = SCREEN_COPY.shiftCleared(snap.shiftId);
    const stubRows = [
      [WAGES_COPY.stub.base, money(pay.base), ""],
      [WAGES_COPY.stub.overtime, money(pay.overtime), ""],
      [WAGES_COPY.stub.hazard, money(pay.hazard), ""],
      [WAGES_COPY.stub.deductions, pay.deductions > 0 ? `-${money(pay.deductions)}` : money(0), pay.deductions > 0 ? "deduction" : ""],
      [WAGES_COPY.stub.net, money(pay.net), "net"],
      [WAGES_COPY.stub.career, money(careerTotal), "career"],
    ];
    const stubEl = document.getElementById("pay-stub-rows");
    if (stubEl) {
      stubEl.innerHTML = stubRows.map(([k, v, cls]) => `<div class="pay-stub-row ${cls}"><span>${escapeHtml(k)}</span><span>${escapeHtml(v)}</span></div>`).join("");
    }
    audio.playPayStubTally(stubRows.length);
    const lines = [...getClearCopy(snap.shiftId, stats, snap.quota)];
    if (fx.clockedOutEarly && COPY.CLOCK_OUT_COPY?.clearLine) {
      lines.unshift(COPY.CLOCK_OUT_COPY.clearLine(overtimeItems));
      if (bestRes.isNewBestOt && COPY.CLOCK_OUT_COPY?.newBest) lines.splice(1, 0, COPY.CLOCK_OUT_COPY.newBest);
    }
    fx.clockedOutEarly = false;
    document.getElementById("clear-lines").innerHTML = lines.map((l) => `<p>${escapeHtml(l)}</p>`).join("");
    document.getElementById("clear-stats").innerHTML = [
      ["PROCESSED", `${stats.processed}/${snap.quota}`],
      ["VIOLATIONS", `${stats.strikes}/3`],
      ["MAX STREAK", `${stats.maxStreak}`],
      ["FLOW RELIEFS", `${stats.flowReliefs}`],
    ].map(([k, v]) => `<div class="stat-cell"><div class="stat-label">${k}</div><div class="stat-value">${v}</div></div>`).join("");
    const nextBtn = document.getElementById("btn-next-shift");
    nextBtn.textContent = snap.shiftId >= 5 ? `ENTER ${SCREEN_COPY.modeButton6.label} ${SCREEN_COPY.modeButton6.name}` : `PROCEED TO SHIFT ${snap.shiftId + 1}`;
    requestAnimationFrame(() => {
      drawNineSlicePanel("clear-panel-art", "#screen-clear .clear-panel", "backlog_ui", "ui/clear_panel");
      drawPayStubCardArt();
    });
  }

  if (s === "RETRY_OR_MENU") {
    const snap = engine.snapshot();
    const stats = engine.shiftStats;
    if (snap.shiftId === 6) {
      saveOvertimeBest(stats.processed);
      recordGraveyardBestLevel(Math.floor(stats.processed / 10));
    }
    audio.playWagesWithheld();
    document.getElementById("incident-code-banner").textContent = snap.incidentCode || "INCIDENT 06: THREE VIOLATIONS LOGGED";
    const entityEl = document.getElementById("incident-entity-line");
    const entityName = INCIDENT_ENTITY[snap.deathCause] || "";
    if (entityEl) {
      entityEl.textContent = entityName ? `ENTITY: ${entityName}` : "";
      entityEl.classList.toggle("hidden", !entityName);
    }
    const lines = getTerminationCopy(snap.deathCause, fx.lastStrikeReason, stats.processed, snap.quota);
    document.getElementById("retry-lines").innerHTML = lines.map((l) => `<p>${l}</p>`).join("");
    document.getElementById("retry-stats").innerHTML = [
      ["SHIFT", snap.shiftId === 6 ? SCREEN_COPY.modeButton6.label : `SHIFT ${snap.shiftId}`],
      ["PROCESSED", snap.shiftId === 6 ? `${stats.processed}` : `${stats.processed}/${snap.quota}`],
      ["VIOLATIONS", `${stats.strikes}/3`],
      ["MAX STREAK", `${stats.maxStreak}`],
    ].map(([k, v]) => `<div class="stat-cell"><div class="stat-label">${k}</div><div class="stat-value">${v}</div></div>`).join("");
    renderGraveyardDeathStub(snap);
    requestAnimationFrame(() => {
      drawNineSlicePanel("retry-panel-art", "#screen-retry .danger-panel", "backlog_ui", "ui/retry_panel");
      drawWithheldStampArt();
    });
  }
}

/**
 * Build 4: Graveyard death pay stub. Shown only when banking is on (ENDLESS_OVERTIME.bankEveryItems > 0);
 * with banking off the death screen is unchanged. Copy keys read with fallbacks (Nora owns copy.js).
 */
function graveyardStubCopy() {
  const stub = COPY.WAGES_COPY?.stub ?? {};
  const gy = COPY.WAGES_COPY?.graveyardStub ?? {};
  return {
    banked: gy.banked ?? stub.banked ?? "BANKED PAY",
    lost: gy.lost ?? stub.lost ?? "LOST PAY",
    career: gy.career ?? stub.career ?? "CAREER EARNINGS",
  };
}
function renderGraveyardDeathStub(snap) {
  const screen = document.getElementById("screen-retry");
  if (!screen) return;
  let el = document.getElementById("retry-pay-stub");
  const pb = snap.payBanking;
  const show = snap.shiftId === 6 && pb && pb.enabled;
  if (!show) {
    if (el) el.classList.add("hidden");
    return;
  }
  if (!el) {
    el = document.createElement("div");
    el.id = "retry-pay-stub";
    el.className = "pay-stub graveyard-death-stub";
    const stats = document.getElementById("retry-stats");
    if (stats && stats.parentNode) stats.parentNode.insertBefore(el, stats.nextSibling);
    else screen.appendChild(el);
  }
  el.classList.remove("hidden");
  const c = graveyardStubCopy();
  const rows = [
    [c.banked, money(pb.banked || 0), "net"],
    [c.lost, (pb.unbanked || 0) > 0 ? "-" + money(pb.unbanked) : money(0), "deduction"],
    [c.career, money(getCareerPay()), "career"],
  ];
  el.innerHTML = rows.map(([k, v, cls]) => '<div class="pay-stub-row ' + cls + '"><span>' + escapeHtml(k) + '</span><span>' + escapeHtml(v) + '</span></div>').join("");
}

// ---- Engine Event Processing (delegated to Iris's v1.2 AudioBridge) --------

function processEngineEvents() {
  const events = engine.drain();
  if (events.length === 0) return;

  audio.handleEvents(events);

  const padCx = stageW * 0.5;
  const padCy = layout.swipePad.y + layout.swipePad.h * 0.44;
  const payEarnedEv = events.find((e) => e.type === "PAY_EARNED");
  const payDockedEv = events.find((e) => e.type === "PAY_DOCKED");
  const hadWrongSwipe = events.some((e) => e.type === "WRONG_SWIPE" || e.type === "FREEZE_VIOLATION");

  for (const ev of events) {
    switch (ev.type) {
      case "STATE_CHANGED":
        if (ev.to === "JUMPSCARE_DEATH") {
          fx.jumpscareElapsedMs = 0;
          fx.shakeMs = 1100;
          fx.shakeAmp = 14;
        }
        syncOverlays();
        break;

      case "FOLD_STEP_OK":
        fx.garmentScale = 0.84;
        fx.arrowErrorMs = 0;
        spawnVfx("fold_snap", padCx, padCy, 130);
        spawnVfx("lint_puff", padCx + (Math.random() - 0.5) * 40, padCy + (Math.random() - 0.5) * 30, 96);
        break;

      case "GARMENT_FOLDED":
        spawnVfx("lint_puff", padCx, padCy, 128);
        if (payEarnedEv) addFloaterKey("GARMENT_FOLDED_PAID", payEarnedEv.amount, "#4ADE80");
        else addFloaterKey("GARMENT_FOLDED", undefined, "#4ADE80");
        break;

      case "GARMENT_REJECTED":
        spawnVfx("grime_burst", padCx, padCy + 20, 128);
        if (payEarnedEv) addFloaterKey("GARMENT_REJECTED_PAID", payEarnedEv.amount, "#E8A838");
        else addFloaterKey("GARMENT_REJECTED", undefined, "#E8A838");
        break;

      case "PAY_EARNED":
        fx.moneyFlashMs = 360;
        fx.moneyFlashColor = "green";
        break;

      case "PAY_DOCKED":
        fx.moneyFlashMs = 600;
        fx.moneyFlashColor = "red";
        break;

      case "GARMENT_DROPPED":
        fx.droppedOverlayMs = 650;
        addFloaterKey("GARMENT_DROPPED", undefined, "#E8A838");
        break;

      case "OVERTIME_STARTED":
        addFloaterKey("QUOTA_MET", undefined, "#E8A838");
        break;

      case "GRAVEYARD_LEVEL":
        addFloaterKey("GRAVEYARD_LEVEL", ev.level, "#E8A838");
        break;

      case "PAY_BANKED": {
        // Build 4: Graveyard pay banked into career (spincycle.careerPay.v1).
        const bc = floaterCopy("PAY_BANKED", Number(ev.amount) || 0); // FLOATER_COPY.PAY_BANKED(amount): raw number
        addFloater(bc.text, bc.category || "info", "#4ADE80");
        addCareerPay(ev.amount); // after the bank floater so a CAREER_MEMO_UNLOCKED floater is not the one dropped from a full stack
        break;
      }

      case "WIDOW_STAGE":
        if (ev.stage === 1) triggerVac("widow", "[WIDOW STIRRING]", false);
        else if (ev.stage === 2) triggerVac("widow", "[PULL LAMP CHAIN]", true);
        break;

      case "WIDOW_RETREAT":
        fx.widowRetreatMs = 433;
        fx.widowRetreatTotalMs = 433;
        break;

      case "WRONG_SWIPE":
        fx.redFlashAlpha = 0.52;
        fx.shakeMs = 240;
        fx.shakeAmp = 8;
        fx.arrowErrorMs = 340;
        fx.garmentFailedMs = 280;
        spawnVfx("grime_burst", padCx, padCy, 118);
        spawnTrailStamp(padCx, padCy, ev.got, "err");
        addFloaterKey("WRONG_SWIPE", undefined, "#E53935");
        break;

      case "STRIKE":
        fx.lastStrikeReason = ev.reason;
        fx.redFlashAlpha = 0.78;
        fx.shakeMs = 420;
        fx.shakeAmp = 11;
        fx.crtGlitchMs = 480;
        if (ev.reason === "GARMENT_TIMEOUT" || ev.reason === "CONTAMINATED_TIMEOUT") {
          const tc = COPY.FLOATER_COPY?.TIMEOUT || COPY.FLOATER_COPY?.GARMENT_TIMEOUT || { text: "TIMED OUT", category: "warning" };
          addFloater(tc.text, tc.category || "warning");
        }
        if (payDockedEv) addFloaterKey("STRIKE_DOCKED", payDockedEv.amount, "#E53935");
        else addFloaterKey("STRIKE", ev.strikes, "#E53935");
        break;

      case "STRIKE_ESCALATED":
        fx.tetherClinkMs = 650;
        fx.crtGlitchMs = Math.max(fx.crtGlitchMs, 520);
        if (ev.strikeLevel === 2) addFloaterKey("FINAL_WARNING", undefined, "#E53935");
        break;

      case "FLOW_RELIEF":
        fx.flowReliefGlowMs = 950;
        if (ev.garmentBonusMs > 0 && COPY.FLOATER_COPY?.FLOW_RELIEF_TIMER) {
          addFloater(COPY.FLOATER_COPY.FLOW_RELIEF_TIMER.text, COPY.FLOATER_COPY.FLOW_RELIEF_TIMER.category || "info");
        } else {
          addFloaterKey(ev.lampStabilized ? "FLOW_RELIEF_LAMP" : "FLOW_RELIEF_CHUTE", "#4ADE80");
        }
        break;

      case "FINAL_HOUR_SPRINT":
        addFloaterKey("FINAL_HOUR", undefined, "#E8A838");
        break;

      case "FREEZE_VIOLATION":
        spawnTrailStamp(padCx, padCy, "UP", "err");
        break;

      case "THREAT": {
        const te = ev.event;
        if (te.type === "LAMP_BLACKOUT") {
          triggerVac("right", threatPrompt("LAMP_BLACKOUT"), true);
          addFloaterKey("LAMP_BLACKOUT", undefined, "#E8A838");
        } else if (te.type === "LAMP_RELIGHT_START") {
          fx.chainPullMs = 360;
          addFloaterKey("LAMP_RELIGHT_NOISE", undefined, "#F2C46A");
        } else if (te.type === "WATCHER_STAGE3_WARNING") {
          triggerVac("center", threatPrompt("WATCHER_WARNING") || "[EYES AT WINDOW — PREPARE TO FREEZE]", true);
        } else if (te.type === "WATCHER_STAGE" && te.stage === 3) {
          triggerVac("center", threatPrompt("WATCHER_FREEZE"), true);
          addFloaterKey("WATCHER_FREEZE", undefined, "#E53935");
        } else if (te.type === "CRAWLER_CRITICAL") {
          triggerVac("left", threatPrompt("CRAWLER_CRITICAL"), true);
          addFloaterKey("CRAWLER_CRITICAL", undefined, "#E8A838");
        } else if (te.type === "CRAWLER_RETREAT" && te.cause === "LATCH") {
          addFloaterKey("CRAWLER_REPELLED", undefined, "#4ADE80");
        }
        break;
      }

      case "INPUT": {
        const ie = ev.event;
        if (ie.type === "SWIPE") {
          const kicks = { UP: [0, -14], DOWN: [0, 14], LEFT: [-16, 0], RIGHT: [16, 0] };
          const [kx, ky] = kicks[ie.direction] || [0, 0];
          fx.garmentKickX = kx;
          fx.garmentKickY = ky;
          if (!hadWrongSwipe) spawnTrailStamp(ie.originX, ie.originY, ie.direction, "ok");
        }
        break;
      }
    }
  }
}

// ---- Shift 1 2-Swipe Clock-In Test Fold Logic ------------------------------

/** Build 4 (tester item 3): drop practice floaters and practice state before the live shift. */
function clearPracticeCarryover() {
  fx.floaters.length = 0;
  ritual.practiceActive = false;
  ritual.practiceStep = 0;
  fx.trails.clear();
  fx.arrowErrorMs = 0;
}

function startRealShiftFromBriefing() {
  clearPracticeCarryover();
  fx.lastStrikeReason = null;
  const sid = engine.state === "ENDLESS_OVERTIME" ? 5 : (engine.snapshot().shiftId || 1);
  audio.setShift(sid >= 6 ? 5 : sid);
  if (engine.state === "ENDLESS_OVERTIME") engine.startOvertime();
  else engine.startShift();
  processEngineEvents();
  syncOverlays();
}

function handlePracticeSwipe(dir, originX, originY) {
  const expected = ritual.practiceSteps[ritual.practiceStep]?.required;
  const padCx = stageW * 0.5;
  const padCy = layout.swipePad.y + layout.swipePad.h * 0.44;
  if (dir === expected) {
    audio.playPracticeSnap();
    fx.garmentScale = 0.84;
    spawnVfx("fold_snap", padCx, padCy, 130);
    spawnVfx("lint_puff", padCx, padCy, 96);
    spawnTrailStamp(originX, originY, dir, "ok");
    ritual.practiceStep++;
    if (ritual.practiceStep >= ritual.practiceSteps.length) {
      ritual.hasDoneWarmup = true;
      startRealShiftFromBriefing(); // clears practice floaters
      addFloaterKey("PRACTICE_DONE", undefined, "#4ADE80"); // live-shift confirmation, shown after the clear
    } else {
      addFloaterKey("PRACTICE_NEXT", undefined, "#4ADE80");
    }
  } else {
    fx.redFlashAlpha = 0.35;
    fx.arrowErrorMs = 260;
    spawnTrailStamp(originX, originY, dir, "err");
    addFloaterKey("PRACTICE_RETRY", expected, "#E8A838");
  }
}

// ---- Pointer / Touch Input wired directly into SwipeEngine -----------------

function canvasPoint(e) {
  const rect = canvas.getBoundingClientRect();
  return { x: e.clientX - rect.left, y: e.clientY - rect.top };
}

canvas.addEventListener("pointerdown", (e) => {
  if (pause.paused) return;
  if (engine.state !== "SHIFT_ACTIVE" && !ritual.practiceActive) return;
  e.preventDefault();
  audio.ensureInit(canvas);
  try { canvas.setPointerCapture(e.pointerId); } catch {}
  const pt = canvasPoint(e);
  swipeEngine.touchStart(e.pointerId, pt.x, pt.y, performance.now());

  if (ritual.practiceActive) {
    for (const ie of swipeEngine.drain()) {
      if (ie.type === "SWIPE") handlePracticeSwipe(ie.direction, ie.originX, ie.originY);
    }
  } else {
    engine.pumpSwipe();
    processEngineEvents();
  }

  if (swipeEngine.classify(pt.x, pt.y) === "SWIPE_PAD") {
    fx.trails.set(e.pointerId, { points: [{ x: pt.x, y: pt.y, t: performance.now() }], angle: 0, lastX: pt.x, lastY: pt.y });
  }
}, { passive: false });

canvas.addEventListener("pointermove", (e) => {
  if (pause.paused) return;
  if (engine.state !== "SHIFT_ACTIVE" && !ritual.practiceActive) return;
  if (!fx.trails.has(e.pointerId) && e.buttons === 0 && e.pointerType === "mouse") return;
  e.preventDefault();
  const pt = canvasPoint(e);
  const now = performance.now();
  swipeEngine.touchMove(e.pointerId, pt.x, pt.y, now);

  if (ritual.practiceActive) {
    for (const ie of swipeEngine.drain()) {
      if (ie.type === "SWIPE") handlePracticeSwipe(ie.direction, ie.originX, ie.originY);
    }
  } else {
    engine.pumpSwipe();
    processEngineEvents();
  }

  const trail = fx.trails.get(e.pointerId);
  if (trail) {
    const dx = pt.x - trail.lastX;
    const dy = pt.y - trail.lastY;
    if (Math.hypot(dx, dy) > 3) trail.angle = Math.atan2(dy, dx);
    trail.lastX = pt.x;
    trail.lastY = pt.y;
    trail.points.push({ x: pt.x, y: pt.y, t: now });
    if (trail.points.length > 18) trail.points.shift();
  }
}, { passive: false });

function endPointer(e) {
  if (pause.paused) {
    fx.trails.delete(e.pointerId);
    return;
  }
  if (engine.state !== "SHIFT_ACTIVE" && !ritual.practiceActive) {
    fx.trails.delete(e.pointerId);
    return;
  }
  const pt = canvasPoint(e);
  swipeEngine.touchEnd(e.pointerId, performance.now(), pt.x, pt.y);
  if (ritual.practiceActive) {
    swipeEngine.drain();
  } else {
    engine.pumpSwipe();
    processEngineEvents();
  }
  fx.trails.delete(e.pointerId);
}

canvas.addEventListener("pointerup", endPointer);
canvas.addEventListener("pointercancel", endPointer);

// ---- Desktop Keyboard Fallback ---------------------------------------------

const keyDirMap = {
  ArrowUp: "UP", KeyW: "UP",
  ArrowDown: "DOWN", KeyS: "DOWN",
  ArrowLeft: "LEFT", KeyA: "LEFT",
  ArrowRight: "RIGHT", KeyD: "RIGHT",
};
const heldKeys = new Set();

window.addEventListener("keydown", (e) => {
  heldKeys.add(e.code);
  if (e.repeat) return;
  audio.ensureInit(canvas);
  // v1.3 pause: Escape / P toggle; while paused only resume keys are honoured.
  if (e.code === "Escape" || e.code === "KeyP") {
    if (pause.paused) { e.preventDefault(); resumeGame(); return; }
    if (engine.state === "SHIFT_ACTIVE" || ritual.practiceActive) { e.preventDefault(); pauseGame("MENU"); return; }
  }
  if (pause.paused) { e.preventDefault(); return; }
  const dir = keyDirMap[e.code];
  if (ritual.practiceActive && dir) {
    e.preventDefault();
    handlePracticeSwipe(dir, stageW * 0.5, layout.swipePad.y + layout.swipePad.h * 0.44);
    return;
  }
  if (engine.state === "SHIFT_ACTIVE") {
    if (dir) {
      e.preventDefault();
      const kicks = { UP: [0, -14], DOWN: [0, 14], LEFT: [-16, 0], RIGHT: [16, 0] };
      fx.garmentKickX = kicks[dir][0];
      fx.garmentKickY = kicks[dir][1];
      // v1.3 keyboard parity: same input buffer + post-fold lock as touch.
      swipeEngine.keySwipe(dir, performance.now(), stageW * 0.5, layout.swipePad.y + layout.swipePad.h * 0.44);
      engine.pumpSwipe();
      processEngineEvents();
      return;
    }
    if (e.code === "KeyL") { e.preventDefault(); engine.pullChainKey(); processEngineEvents(); return; }
    if (e.code === "KeyC") { e.preventDefault(); engine.setLatchHeld(true); processEngineEvents(); return; }
  } else if (e.code === "Enter" || e.code === "Space") {
    if (engine.state === "BOOT_CRT") { e.preventDefault(); document.getElementById("btn-clock-in").click(); }
    else if (engine.state === "SHIFT_BRIEFING" || engine.state === "ENDLESS_OVERTIME") {
      e.preventDefault();
      const beginBtn = document.getElementById("btn-begin-shift");
      if (beginBtn.disabled) document.getElementById("btn-stamp-intake").click();
      else beginBtn.click();
    } else if (engine.state === "RETRY_OR_MENU") { e.preventDefault(); document.getElementById("btn-retry").click(); }
    else if (engine.state === "SHIFT_CLEAR") { e.preventDefault(); document.getElementById("btn-next-shift").click(); }
  }
});

window.addEventListener("keyup", (e) => {
  heldKeys.delete(e.code);
  if (pause.paused) return;
  if (e.code === "KeyC" && engine.state === "SHIFT_ACTIVE") {
    engine.setLatchHeld(false);
    processEngineEvents();
  }
});

// ---- Button Wiring ---------------------------------------------------------

document.querySelectorAll("#shift-buttons .shift-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    if (btn.disabled) return;
    audio.ensureInit(canvas);
    audio.playUiClick();
    settings.selectedShift = Number(btn.dataset.shift) || 1;
    document.querySelectorAll("#shift-buttons .shift-btn").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
  });
});

document.getElementById("toggle-sound").addEventListener("click", () => {
  audio.ensureInit(canvas);
  settings.sound = !settings.sound;
  savePrefs(settings);
  syncPrefsButtons();
  if (settings.sound) audio.playUiClick();
});

document.getElementById("toggle-vac").addEventListener("click", () => {
  audio.ensureInit(canvas);
  settings.visualCues = !settings.visualCues;
  savePrefs(settings);
  syncPrefsButtons();
  audio.playUiClick();
});

document.getElementById("toggle-cb").addEventListener("click", () => {
  audio.ensureInit(canvas);
  settings.colorblind = !settings.colorblind;
  savePrefs(settings);
  syncPrefsButtons();
  audio.playUiClick();
});

for (const id of ["toggle-reduce-flash", "toggle-pause-reduce-flash"]) {
  document.getElementById(id)?.addEventListener("click", () => {
    audio.ensureInit(canvas);
    settings.reduceFlashing = !settings.reduceFlashing;
    saveReduceFlashing(settings.reduceFlashing);
    syncPrefsButtons();
    audio.playUiClick();
  });
}

document.getElementById("btn-clock-out")?.addEventListener("click", () => {
  if (pause.paused) return;
  audio.ensureInit(canvas);
  if (engine.clockOut()) {
    fx.clockedOutEarly = true;
    processEngineEvents();
    syncOverlays();
  }
});

document.getElementById("btn-clock-in").addEventListener("click", () => {
  audio.ensureInit(canvas);
  audio.playStartSwitch();
  engine.selectShift(settings.selectedShift);
  processEngineEvents();
  syncOverlays();
});

document.getElementById("btn-stamp-intake").addEventListener("click", () => {
  audio.ensureInit(canvas);
  ritual.hasStampedIntake = true;
  audio.playTimecardStamp();
  syncOverlays();
});

document.getElementById("btn-begin-shift").addEventListener("click", (e) => {
  audio.ensureInit(canvas);
  audio.playStartSwitch();
  e.currentTarget.classList.add("flipped");
  const shiftId = engine.state === "ENDLESS_OVERTIME" ? 6 : engine.snapshot().shiftId;
  if (shiftId === 1 && !ritual.hasDoneWarmup) {
    ritual.practiceActive = true;
    ritual.practiceStep = 0;
    syncOverlays();
    addFloaterKey("PRACTICE_START", undefined, "#4ADE80");
    return;
  }
  startRealShiftFromBriefing();
});

document.getElementById("btn-skip-warmup").addEventListener("click", () => {
  audio.ensureInit(canvas);
  audio.playUiClick();
  ritual.hasDoneWarmup = true;
  clearPracticeCarryover();
  startRealShiftFromBriefing();
});

document.getElementById("btn-briefing-back").addEventListener("click", () => {
  audio.ensureInit(canvas);
  audio.playUiClick();
  ritual.practiceActive = false;
  engine = new GameEngine({ seed: Date.now() & 0xffff, device: deviceClass, swipeEngine });
  syncOverlays();
});

document.getElementById("btn-next-shift").addEventListener("click", () => {
  audio.ensureInit(canvas);
  audio.playStartSwitch();
  const snap = engine.snapshot();
  if (snap.shiftId >= 5) engine.continueFromClear("OVERTIME");
  else engine.continueFromClear("NEXT");
  processEngineEvents();
  syncOverlays();
});

document.getElementById("btn-clear-menu").addEventListener("click", () => {
  audio.ensureInit(canvas);
  audio.playUiClick();
  engine.continueFromClear("MENU");
  engine.toMenu();
  processEngineEvents();
  syncOverlays();
});

// v1.2 Instant Retry (<0.8 s, skips Intake Card and Test Fold, straight to 12:00 AM)
document.getElementById("btn-retry").addEventListener("click", () => {
  audio.ensureInit(canvas);
  audio.playStartSwitch();
  fx.lastStrikeReason = null;
  ritual.practiceActive = false;
  ritual.hasStampedIntake = true;
  ritual.hasDoneWarmup = true;
  engine.instantRetry();
  processEngineEvents();
  syncOverlays();
});

document.getElementById("btn-retry-menu").addEventListener("click", () => {
  audio.ensureInit(canvas);
  audio.playUiClick();
  engine.toMenu();
  processEngineEvents();
  syncOverlays();
});

// ---- Canvas Rendering ------------------------------------------------------

function topBandGeometry() {
  const topH = layout.swipePad.y - Math.round(stageH * 0.20);
  const hudStripH = Math.max(26, Math.round(topH * 0.22));
  const propH = topH - hudStripH;
  const winAspect = 384 / 256;
  const winH = Math.min(propH - 8, Math.round(stageW * 0.34 / winAspect) + 20);
  const winW = Math.min(Math.round(winH * winAspect), Math.round(stageW * 0.44));
  const winX = Math.round((stageW - winW) * 0.5);
  const winY = Math.round((propH - winH) * 0.5);
  return { topH, hudStripH, propH, winX, winY, winW, winH };
}

function drawTopBand(snap, now) {
  const { topH, hudStripH, propH, winX, winY, winW, winH } = topBandGeometry();

  const wallGrad = ctx.createLinearGradient(0, 0, 0, topH);
  wallGrad.addColorStop(0, "#0A0D0B");
  wallGrad.addColorStop(1, "#161C18");
  ctx.fillStyle = wallGrad;
  ctx.fillRect(0, 0, stageW, topH);

  ctx.fillStyle = "#1E2521";
  ctx.fillRect(0, Math.round(propH * 0.55), stageW, 2);

  // 1. Center: Frosted Window + Watcher
  let winFrame = "window/empty";
  if (snap.watcher === 1) winFrame = "window/distant_shadow";
  else if (snap.watcher === 2) winFrame = "window/hands_on_glass";
  else if (snap.watcher === 3) winFrame = "window/red_inspection_bulb_on";
  atlas.drawFrame(ctx, "env", winFrame, winX, winY, winW, winH);

  if (snap.watcher === 3) {
    const pulse = 0.55 + 0.45 * Math.sin(now * 0.018);
    ctx.save();
    ctx.strokeStyle = `rgba(229, 57, 53, ${pulse.toFixed(2)})`;
    ctx.lineWidth = 3;
    ctx.strokeRect(winX - 2, winY - 2, winW + 4, winH + 4);
    ctx.fillStyle = "rgba(90, 18, 16, 0.92)";
    ctx.fillRect(winX + 4, winY + winH - 18, winW - 8, 16);
    ctx.fillStyle = "#F8A09C";
    ctx.font = "bold 10px ui-monospace, monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("FREEZE — HANDS OFF", winX + winW * 0.5, winY + winH - 10);
    ctx.restore();
  }

  // 2. Top-Left: Chute + Crawler + Chute Latch Hitbox
  const cl = layout.chuteLatch;
  let chuteFrame = "chute/closed_flap";
  if (snap.crawler === "WARNING") chuteFrame = settings.reduceFlashing || Math.floor(now / 140) % 2 === 0 ? "chute/rattling_ajar" : "chute/closed_flap";
  else if (snap.crawler === "CRITICAL") chuteFrame = settings.reduceFlashing || Math.floor(now / 180) % 2 === 0 ? "chute/crawler_eyes" : "chute/crawler_claws";
  const chuteW = Math.min(Math.round(cl.w * 1.18), Math.max(76, winX - cl.x - 6));
  const chuteH = Math.min(propH - 6, Math.round(chuteW * (224 / 256)));
  atlas.drawFrame(ctx, "env", chuteFrame, cl.x, Math.max(2, cl.y), chuteW, chuteH);

  const latchSize = Math.round(cl.w * 0.62);
  const latchX = cl.x + Math.round((cl.w - latchSize) * 0.5);
  const latchY = cl.y + Math.round((cl.h - latchSize) * 0.55);
  const latchHeld = swipeEngine.latchHeld || snap.latchProgress > 0;
  // v1.3 control states: DISABLED = unlit, IDLE = dimmed, LIVE = full + pulse.
  const controls = snap.controls || { latch: "LIVE", chain: "LIVE" };
  const latchState = controls.latch;
  let latchFrames = latchHeld ? CONTROL_FRAMES.latchHeld : CONTROL_FRAMES.latchReady;
  if (latchState === "DISABLED") latchFrames = CONTROL_FRAMES.latchDisabled;
  else if (latchState === "LIVE" && !latchHeld) {
    latchFrames = settings.reduceFlashing || Math.floor(now / 500) % 2 === 0 ? CONTROL_FRAMES.latchAlert : CONTROL_FRAMES.latchAlertPulse;
  }
  let latchAlpha = latchState === "DISABLED" ? 0.3 : latchState === "IDLE" ? 0.6 : 1;
  if (latchState === "DISABLED" && atlas.getFrame("hud", "chute_latch/disabled")) latchAlpha = 1;
  drawControlFrame("hud", latchFrames, latchX, latchY, latchSize, latchSize, latchAlpha);

  if (latchState === "LIVE" && (snap.crawler === "WARNING" || snap.crawler === "CRITICAL" || snap.latchProgress > 0)) {
    const cx = cl.x + cl.w * 0.5;
    const cy = cl.y + cl.h * 0.55;
    const r = latchSize * 0.54;
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    const latchPulse = 0.55 + 0.45 * Math.sin(now * 0.012);
    ctx.strokeStyle = snap.crawler === "CRITICAL" ? `rgba(229, 57, 53, ${latchPulse.toFixed(2)})` : `rgba(232, 168, 56, ${latchPulse.toFixed(2)})`;
    ctx.lineWidth = 3;
    ctx.stroke();
    if (snap.latchProgress > 0) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * snap.latchProgress);
      ctx.strokeStyle = "#4ADE80";
      ctx.lineWidth = 5;
      ctx.stroke();
    }
    ctx.restore();
  }

  drawControlCaption("latch", latchState, snap.crawler === "CRITICAL" ? "#F8A09C" : "#8A9880",
    cl.x + cl.w * 0.5, Math.min(propH - 3, cl.y + cl.h + 2), now);

  // 3. Top-Right: Overhead Cage Lamp + Pull-Chain Hitbox
  const lc = layout.lampChain;
  let lampFrame = "lamp/lamp_lit";
  if (snap.lamp === "FLICKER" || snap.lamp === "RELIGHTING") lampFrame = settings.reduceFlashing || Math.floor(now / 90) % 2 === 0 ? "lamp/lamp_flicker" : "lamp/lamp_off";
  else if (snap.lamp === "BLACKOUT") lampFrame = "lamp/lamp_off";
  const lampH = Math.min(propH - 4, Math.round(lc.h * 1.15));
  const lampW = Math.round(lampH * (192 / 288));
  const lampX = lc.x + lc.w - lampW - 2;
  // v1.3: the separate pull_chain_icon is no longer drawn; the lamp sprite's own chain is the
  // single chain, and it moves down with the drag (offset) / spring-back.
  const chainState = controls.chain;
  swipeEngine.chainMaxPullOverride = 40 * lampW / 192; // maxPull = 40 source px
  drawLampAndChain(snap, lampFrame, lampX, lampW, lampH, chainState, now);

  if (chainState === "LIVE") {
    const pulse = 0.5 + 0.5 * Math.sin(now * 0.015);
    ctx.save();
    ctx.strokeStyle = `rgba(232, 168, 56, ${pulse.toFixed(2)})`;
    ctx.lineWidth = 2;
    ctx.strokeRect(lc.x + 1, lc.y + 1, lc.w - 2, lc.h - 2);
    ctx.restore();
  }

  drawControlCaption("chain", chainState, snap.lamp === "BLACKOUT" ? "#F2C46A" : "#8A9880",
    lc.x + lc.w * 0.5, Math.min(propH - 3, lc.y + lc.h + 2), now);

  // 4. Mini CRT HUD Strip at bottom of Top 25% band
  const hudY = propH;
  ctx.fillStyle = "#080B09";
  ctx.fillRect(0, hudY, stageW, hudStripH);
  ctx.fillStyle = fx.flowReliefGlowMs > 0 ? "#4ADE80" : "#2A302C";
  ctx.fillRect(0, hudY, stageW, 1);
  ctx.fillRect(0, topH - 1, stageW, 2);

  const midHudY = hudY + hudStripH * 0.5 + 1;
  ctx.textBaseline = "middle";
  ctx.font = `bold ${deviceClass === "ipad" ? 13 : 11}px ui-monospace, monospace`;

  // Shift clock (pulses amber/red during 5:00 AM Final-Hour Sprint!)
  ctx.textAlign = "left";
  if (snap.finalHourActive) {
    ctx.fillStyle = settings.reduceFlashing || Math.floor(now / 260) % 2 === 0 ? "#E53935" : "#E8A838";
  } else {
    ctx.fillStyle = "#C7D6B5";
  }
  const shiftTag = snap.shiftId === 6 ? "OT" : `S${snap.shiftId}`;
  ctx.fillText(ritual.practiceActive ? "TEST FOLD · UNTIMED" : `${shiftTag} · ${snap.shiftClock}`, 10, midHudY);

  // Quota
  ctx.textAlign = "center";
  ctx.fillStyle = snap.quotaMet ? "#4ADE80" : "#E8A838";
  const quotaStr = ritual.practiceActive
    ? `WARMUP ${ritual.practiceStep}/2`
    : snap.shiftId === 6
      ? `FOLDED ${snap.processed} (BEST ${Math.max(getOvertimeBest(), snap.processed)})`
      : snap.quotaMet
        ? `QUOTA MET · TO 6AM`
        : `QUOTA ${snap.processed}/${snap.quota}`;
  ctx.fillText(quotaStr, stageW * 0.48, midHudY);

  // Streak indicator
  if (snap.streak > 0 && !ritual.practiceActive) {
    ctx.fillStyle = snap.streak % RULES.flowReliefStreak === 0 ? "#4ADE80" : "#8A9880";
    ctx.font = `bold ${deviceClass === "ipad" ? 11 : 10}px ui-monospace, monospace`;
    ctx.fillText(`×${snap.streak}`, stageW * 0.70, midHudY);
  }

  // 3-Bulb Strike Box
  const bulbSize = Math.min(hudStripH - 4, deviceClass === "ipad" ? 24 : 20);
  const bulbsStartX = stageW - 10 - bulbSize * 3 - 6;
  const bulbY = hudY + Math.round((hudStripH - bulbSize) * 0.5);
  for (let i = 0; i < 3; i++) {
    let bFrame = "strike_bulb/unlit";
    if (i < snap.strikes) bFrame = "strike_bulb/blown";
    else if (i === snap.strikes && snap.strikeLevel >= 1) bFrame = "strike_bulb/glowing_red";
    atlas.drawFrame(ctx, "env", bFrame, bulbsStartX + i * (bulbSize + 3), bulbY, bulbSize, bulbSize);
  }
}

function drawColorblindOverlay(x, y, size, step, isCompleted) {
  ctx.save();
  if (!isCompleted && step.shown) {
    const cueKey = `cb_cue/${step.shown.toLowerCase()}`;
    const cueSize = Math.max(16, Math.round(size * 0.42));
    atlas.drawFrame(ctx, "backlog_ui", cueKey, x + size - cueSize - 2, y + 2, cueSize, cueSize, 0.92);
  }
  ctx.lineWidth = 2;
  if (isCompleted) {
    ctx.strokeStyle = "#4ADE80";
    ctx.beginPath();
    ctx.moveTo(x + size * 0.25, y + size * 0.55);
    ctx.lineTo(x + size * 0.44, y + size * 0.75);
    ctx.lineTo(x + size * 0.78, y + size * 0.3);
    ctx.stroke();
  } else if (step.modifier === "REVERSE") {
    ctx.setLineDash([4, 3]);
    ctx.strokeStyle = "#F8A09C";
    ctx.strokeRect(x + 2, y + 2, size - 4, size - 4);
    ctx.setLineDash([]);
    ctx.fillStyle = "#5A1210";
    ctx.fillRect(x + 2, y + size - 13, size - 4, 12);
    ctx.fillStyle = "#EEF3E6";
    ctx.font = "bold 8px ui-monospace, monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("REV", x + size * 0.5, y + size - 7);
  } else if (step.modifier === "HEAVY") {
    ctx.fillStyle = "#9C6C1E";
    ctx.fillRect(x + 2, y + size - 13, size - 4, 12);
    ctx.fillStyle = "#EEF3E6";
    ctx.font = "bold 8px ui-monospace, monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("2×", x + size * 0.5, y + size - 7);
  }
  ctx.restore();
}

function drawArrowSequence(active, barTop, arrowZoneH, now, alphaMult = 1, jitterX = 0, jitterY = 0, nonCurrentAlpha = null) {
  const steps = active.steps;
  const count = steps.length;
  const maxArrow = Math.min(arrowZoneH - 4, deviceClass === "ipad" ? 72 : 56);
  const gap = Math.min(10, Math.max(4, Math.floor((stageW - 24 - maxArrow * count) / Math.max(1, count - 1))));
  const arrowSize = Math.min(maxArrow, Math.floor((stageW - 24 - gap * (count - 1)) / count));
  const totalW = arrowSize * count + gap * (count - 1);
  const startX = Math.round((stageW - totalW) * 0.5 + jitterX);
  const startY = barTop + Math.round((arrowZoneH - arrowSize) * 0.5 + jitterY);

  for (let i = 0; i < count; i++) {
    const step = steps[i];
    const ax = startX + i * (arrowSize + gap);
    let state = "pending";
    if (i < active.stepIndex) state = "completed";
    else if (i === active.stepIndex) {
      if (fx.arrowErrorMs > 0) state = "error";
      else if (step.modifier === "REVERSE") state = "reverse_trap";
      else state = "active_next";
    } else if (step.modifier === "REVERSE") {
      state = "reverse_trap";
    }

    // nonCurrentAlpha (blackout pass): upcoming/completed arrows are redrawn at full strength
    // instead of the dimmed 0.62 * 0.46 that dropped them to ~1.36:1 contrast.
    const dirLower = String(step.shown || "UP").toLowerCase();
    const upcomingFrame = step.modifier === "HEAVY" ? `double_upcoming_${dirLower}` : `arrow_upcoming_${dirLower}`;
    const useUpcoming = i > active.stepIndex && step.modifier !== "REVERSE" && Boolean(atlas.getFrame("hud", upcomingFrame));
    const frame = useUpcoming ? upcomingFrame : arrowFrameKey(step.shown, step.modifier, state);
    const alpha = useUpcoming
      ? (nonCurrentAlpha !== null ? nonCurrentAlpha : alphaMult)
      : (nonCurrentAlpha !== null && i !== active.stepIndex ? nonCurrentAlpha : (i > active.stepIndex ? 0.62 : 1) * alphaMult);
    const brighten = !useUpcoming && nonCurrentAlpha !== null && i !== active.stepIndex;
    if (brighten) { ctx.save(); ctx.filter = "brightness(2.1) contrast(1.1)"; }
    atlas.drawFrame(ctx, "hud", frame, ax, startY, arrowSize, arrowSize, alpha);
    if (brighten) ctx.restore();

    if (i === active.stepIndex) {
      ctx.save();
      ctx.globalAlpha = alphaMult;
      ctx.strokeStyle = step.modifier === "REVERSE" ? "#E53935" : "#E8A838";
      ctx.lineWidth = 2;
      ctx.strokeRect(ax - 2, startY - 2, arrowSize + 4, arrowSize + 4);
      ctx.restore();
    }

    if (settings.colorblind && alphaMult >= 0.4) {
      drawColorblindOverlay(ax, startY, arrowSize, step, i < active.stepIndex);
    }
  }
}

function getEffectiveActive(snap) {
  if (ritual.practiceActive) {
    return {
      type: "INDUSTRIAL_TOWEL",
      contaminated: false,
      stepIndex: ritual.practiceStep,
      stepSwipes: 0,
      steps: ritual.practiceSteps,
      timerMs: 6000,
      timerMaxMs: 6000,
    };
  }
  return snap.active;
}

function drawMiddleBand(snap, now) {
  const midH = Math.round(stageH * 0.20);
  const midY = layout.swipePad.y - midH;

  ctx.fillStyle = "#0C100E";
  ctx.fillRect(0, midY, stageW, midH);
  ctx.fillStyle = "#1E2521";
  ctx.fillRect(0, midY + midH - 2, stageW, 2);

  const active = getEffectiveActive(snap);
  if (!active) {
    ctx.fillStyle = "#5C6862";
    ctx.font = "bold 12px ui-monospace, monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("AWAITING INTAKE DROP...", stageW * 0.5, midY + midH * 0.5);
    return;
  }

  // Strike 2 critical trembling jitter on arrow frame
  const jitterX = snap.strikeLevel >= 2 ? (Math.random() - 0.5) * 2.4 : 0;
  const jitterY = snap.strikeLevel >= 2 ? (Math.random() - 0.5) * 1.8 : 0;

  const row1Y = midY + 13;
  ctx.font = `bold ${deviceClass === "ipad" ? 12 : 10}px ui-monospace, monospace`;
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.fillStyle = active.contaminated ? "#F8A09C" : "#A9B99A";
  ctx.fillText(ritual.practiceActive ? "PRACTICE TOWEL // CLOCK-IN TEST" : (GARMENT_LABELS[active.type] || active.type), 12, row1Y);

  ctx.textAlign = "right";
  if (active.contaminated) {
    ctx.fillStyle = "#E53935";
    ctx.fillText("REJECT-ONLY // DO NOT FOLD", stageW - 12, row1Y);
  } else {
    const curStep = active.steps[active.stepIndex];
    if (curStep?.modifier === "REVERSE") {
      ctx.fillStyle = "#F06A66";
      ctx.fillText("RED REVERSE: SWIPE OPPOSITE", stageW - 12, row1Y);
    } else if (curStep?.modifier === "HEAVY") {
      ctx.fillStyle = "#F2C46A";
      ctx.fillText(`HEAVY FABRIC: ${active.stepSwipes}/2 SWIPES`, stageW - 12, row1Y);
    } else {
      ctx.fillStyle = "#73807A";
      ctx.fillText(`STEP ${Math.min(active.stepIndex + 1, active.steps.length)}/${active.steps.length}`, stageW - 12, row1Y);
    }
  }

  const barTop = midY + 24;
  const timerH = Math.max(18, Math.round(midH * 0.19));
  const timerY = midY + midH - timerH - 8;
  const arrowZoneH = timerY - barTop - 4;

  if (active.contaminated) {
    const pulse = 0.65 + 0.35 * Math.sin(now * 0.02);
    const boxW = Math.min(stageW - 28, 360);
    const boxX = Math.round((stageW - boxW) * 0.5 + jitterX);
    const boxH = Math.max(42, arrowZoneH - 6);
    const boxY = barTop + Math.round((arrowZoneH - boxH) * 0.5 + jitterY);
    ctx.save();
    ctx.fillStyle = `rgba(90, 18, 16, ${(0.55 * pulse).toFixed(2)})`;
    ctx.strokeStyle = "#E53935";
    ctx.lineWidth = 2;
    ctx.fillRect(boxX, boxY, boxW, boxH);
    ctx.strokeRect(boxX, boxY, boxW, boxH);
    const iconSize = Math.min(boxH - 8, 48);
    atlas.drawFrame(ctx, "hud", "arrow_down/reverse_trap", boxX + 10, boxY + (boxH - iconSize) * 0.5, iconSize, iconSize);
    ctx.fillStyle = "#EEF3E6";
    ctx.font = `bold ${deviceClass === "ipad" ? 15 : 13}px ui-monospace, monospace`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("REJECT: SWIPE DOWN / LEFT", boxX + boxW * 0.5 + 14, boxY + boxH * 0.5);
    ctx.restore();
  } else {
    drawArrowSequence(active, barTop, arrowZoneH, now, 1, jitterX, jitterY);
  }

  // Timer bar (untimed green bar during practice)
  const timerW = Math.min(stageW - 24, 520);
  const timerX = Math.round((stageW - timerW) * 0.5);
  const frac = ritual.practiceActive ? 1 : Math.max(0, Math.min(1, active.timerMs / Math.max(1, active.timerMaxMs)));
  const fillKey = active.contaminated || frac < 0.28
    ? "timer_bar/fill_red"
    : frac < 0.55
      ? "timer_bar/fill_amber"
      : "timer_bar/fill_green";

  atlas.drawFrame(ctx, "hud", "timer_bar/frame", timerX, timerY, timerW, timerH);
  atlas.drawFrameClippedX(ctx, "hud", fillKey, timerX, timerY, timerW, timerH, frac);

  ctx.save();
  ctx.font = "bold 10px ui-monospace, monospace";
  ctx.textBaseline = "middle";
  ctx.textAlign = "right";
  ctx.fillStyle = "#EEF3E6";
  const label = ritual.practiceActive
    ? "UNTIMED WARMUP"
    : (active.timerMs / 1000).toFixed(1) + "s" + ((snap.watcher === 3 || snap.watcherGraceMs > 0) ? " (PAUSED)" : "");
  ctx.fillText(label, timerX + timerW - 6, timerY + timerH * 0.5);
  ctx.restore();
}

/**
 * Cole QA (MODERATE): Maya's wear overlays are authored on the 1170x2535 reference,
 * where a CRT monitor sits at [150,480] with its glass at [[181,509],[503,691]] —
 * the CRT crack lives there. Our runtime has no CRT prop in the top band; that
 * reference area lands on our HUD clock/quota strip and the garment-label row.
 * So we composite by region instead of stretching the full overlay:
 *  - reference top environment (y 0..500, above the crack) -> top prop band (above HUD strip),
 *    with the window glass crop [[405,181],[804,426]] re-mapped onto the runtime window rect
 *    so the Shift 4–5 handprint sits on the frosted glass;
 *  - CRT crack crop -> small, in the top-right corner of the prop band (away from all text);
 *  - reference prompt band (y 634..1141) -> middle prompt band, drawn faintly (0.45) so the
 *    garment label and arrows stay fully legible;
 *  - reference tabletop (y 1141..2535) -> bottom tabletop band (scuffs, rust, blood, tether).
 * Only the current shift's overlay is used (never stacked).
 */
const WEAR_REF = {
  w: 1170,
  h: 2535,
  topEnd: 500,
  windowGlass: { x: 405, y: 181, w: 399, h: 245 },
  crack: { x: 96, y: 500, w: 480, h: 196 },
  promptStart: 710, // below the CRT crack, which reaches y≈692 in the reference
  promptEnd: 1141,
};

function drawShiftWear(snap) {
  const wearShift = Math.min(5, Math.max(1, snap.shiftId));
  if (wearShift < 2 || ritual.practiceActive) return;
  const key = `overlay_shift_wear_${wearShift}`;
  const R = WEAR_REF;
  const { propH, winX, winY, winW, winH } = topBandGeometry();
  const A = 0.92;

  // Top prop band (wall, chute, window, lamp) — excludes the HUD strip below it.
  atlas.drawImageRegion(ctx, key, 0, 0, R.w, R.topEnd, 0, 0, stageW, propH, A);

  // Window glass detail (handprint on Shifts 4–5) aligned to the runtime frosted window.
  if (wearShift >= 4) {
    const g = R.windowGlass;
    atlas.drawImageRegion(ctx, key, g.x, g.y, g.w, g.h, winX, winY, winW, winH, A);
  }

  // CRT crack (hairline Shift 3, spiderweb Shift 5): relocate to the top-right corner of the prop band.
  if (wearShift >= 3) {
    const c = R.crack;
    const cw = Math.round(Math.min(stageW * 0.2, deviceClass === "ipad" ? 120 : 78));
    const ch = Math.round(cw * (c.h / c.w));
    atlas.drawImageRegion(ctx, key, c.x, c.y, c.w, c.h, stageW - cw - 4, 2, cw, ch, wearShift >= 5 ? 0.8 : 0.6);
  }

  // Middle prompt band: faint wear only, never obscuring garment label / arrows / timer.
  const midY = layout.swipePad.y - Math.round(stageH * 0.20);
  atlas.drawImageRegion(ctx, key, 0, R.promptStart, R.w, R.promptEnd - R.promptStart, 0, midY, stageW, layout.swipePad.y - midY, 0.45);

  // Bottom tabletop band.
  const pad = layout.swipePad;
  atlas.drawImageRegion(ctx, key, 0, R.promptEnd, R.w, R.h - R.promptEnd, pad.x, pad.y, pad.w, pad.h, A);
}

function computeWagesHudRects() {
  const ipad = deviceClass === "ipad";
  const k = ipad ? 2 : 1;
  const pad = layout.swipePad;
  const brickH = Math.round(pad.h * 0.17);
  const x0 = ipad ? 20 : 8;
  const mw = 100 * k;
  const mh = 24 * k;
  const bw = 192 * k;
  const bh = 48 * k;
  const badgeY = pad.y + Math.round((brickH - bh) / 2);
  const moneyY = badgeY + Math.round((bh - mh) / 2);
  const badgeX = x0 + mw + (ipad ? 8 : 4);
  return {
    k,
    money: { x: x0, y: moneyY, w: mw, h: mh },
    badge: { x: badgeX, y: badgeY, w: bw, h: bh },
  };
}

function drawWagesHud(snap, now) {
  if (ritual.practiceActive) return;
  const rects = computeWagesHudRects();
  const { k, money: mr, badge: br } = rects;
  const net = snap.pay ? snap.pay.net : 0;
  const str = money(net);
  const isRed = fx.moneyFlashMs > 0 && fx.moneyFlashColor === "red";
  const prefix = isRed ? "wages/digit_red_" : "wages/digit_green_";

  // Subtle backing plate inside brick strip for money readability
  ctx.save();
  ctx.fillStyle = "rgba(8, 12, 10, 0.78)";
  ctx.fillRect(mr.x - 2, mr.y - 2, mr.w + 4, mr.h + 4);
  ctx.strokeStyle = isRed ? "rgba(229, 57, 53, 0.75)" : "rgba(74, 222, 128, 0.45)";
  ctx.lineWidth = 1;
  ctx.strokeRect(mr.x - 1.5, mr.y - 1.5, mr.w + 3, mr.h + 3);
  ctx.restore();

  const charMap = { "$": "dollar", ".": "dot", "+": "plus", "-": "minus" };
  const cellW = 16 * k;
  const cellH = 24 * k;
  const adv = 14 * k;
  let cx = mr.x + 2 * k;
  let drewSprite = false;
  for (const ch of str) {
    const suffix = charMap[ch] || ch;
    const ok = atlas.drawFrame(ctx, "wages", prefix + suffix, cx, mr.y, cellW, cellH);
    if (ok) drewSprite = true;
    cx += adv;
  }
  if (!drewSprite) {
    ctx.save();
    ctx.font = `bold ${14 * k}px ui-monospace, monospace`;
    ctx.fillStyle = isRed ? "#E53935" : "#4ADE80";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(str, mr.x + 4 * k, mr.y + mr.h * 0.5);
    ctx.restore();
  }

  if (snap.overtimeActive) {
    const frame = `wages/overtime_badge_${settings.reduceFlashing ? 0 : Math.floor(now / 500) % 2}`;
    const ok = atlas.drawFrame(ctx, "wages", frame, br.x, br.y, br.w, br.h);
    if (!ok) {
      ctx.save();
      ctx.fillStyle = "rgba(42, 26, 8, 0.9)";
      ctx.fillRect(br.x, br.y, br.w, br.h);
      ctx.strokeStyle = "#E8A838";
      ctx.lineWidth = 2;
      ctx.strokeRect(br.x + 1, br.y + 1, br.w - 2, br.h - 2);
      ctx.restore();
    }
    const safeL = br.x + 44 * k;
    const safeR = br.x + br.w - 12 * k;
    const safeW = safeR - safeL;
    ctx.save();
    ctx.font = `bold ${11 * k}px ui-monospace, monospace`;
    ctx.fillStyle = "#F5E6C4";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(WAGES_COPY.overtimeBadge, safeL + safeW * 0.5, br.y + br.h * 0.5, safeW);
    ctx.restore();
  }
}

function drawBottomPad(snap, now) {
  const pad = layout.swipePad;

  // 1. Tabletop background sprite
  atlas.drawImage(ctx, "tabletop", pad.x, pad.y, pad.w, pad.h);

  // 2. Maya's v1.2 Cumulative Shift Wear Overlay, region-aligned (see drawShiftWear)
  drawShiftWear(snap);

  // 2b. v1.4 Night Wages HUD (money counter + overtime badge in brick strip)
  drawWagesHud(snap, now);

  // Subtle swipe zone reticle
  ctx.save();
  ctx.strokeStyle = "rgba(199, 214, 181, 0.08)";
  ctx.lineWidth = 1;
  ctx.strokeRect(pad.x + 10, pad.y + 10, pad.w - 20, pad.h - 20);
  ctx.restore();

  // 3. Left: Intake Bin
  const binW = Math.round(Math.min(pad.w * 0.24, 128));
  const binH = Math.round(binW * (256 / 224));
  const binX = 8;
  const binY = pad.y + pad.h - binH - (deviceClass === "ipad" ? 26 : 16);
  let intakeFrame = "intake_bin/empty";
  if (snap.binCount === 1) intakeFrame = "intake_bin/low";
  else if (snap.binCount === 2) intakeFrame = "intake_bin/medium";
  else if (snap.binCount >= 3) intakeFrame = "intake_bin/full";
  atlas.drawFrame(ctx, "env", intakeFrame, binX, binY, binW, binH);

  ctx.save();
  ctx.font = "bold 10px ui-monospace, monospace";
  ctx.textAlign = "center";
  const binCap = Math.min(RULES.intakeBinCapacity, RULES.intakeHoldThreshold);
  const binLabel = COPY.HUD_COPY?.bin ? COPY.HUD_COPY.bin(snap.binCount) : `BIN ${snap.binCount}/${binCap}`;
  ctx.fillStyle = snap.binCount >= binCap ? "#E53935" : "#8A9880";
  ctx.fillText(binLabel, binX + binW * 0.5, binY - 6);
  ctx.restore();

  if (snap.chutePausedFull) {
    const pw = Math.min(128, binW + 16);
    const ph = Math.round(pw * 48 / 128);
    const pFrame = settings.reduceFlashing || Math.floor(now / 500) % 2 === 0 ? "chute/paused_full" : "chute/paused_full_blink";
    atlas.drawFrame(ctx, "wages", pFrame, binX, binY - ph - 18, pw, ph);
  }

  // 4. Right: Completed Basket
  const basketX = stageW - binW - 8;
  const progress = snap.quota > 0 ? snap.processed / snap.quota : Math.min(1, snap.processed / 20);
  let basketFrame = "completed_basket/empty";
  if (progress > 0.72) basketFrame = "completed_basket/full";
  else if (progress > 0.35) basketFrame = "completed_basket/medium";
  else if (progress > 0) basketFrame = "completed_basket/low";
  atlas.drawFrame(ctx, "env", basketFrame, basketX, binY, binW, binH);

  ctx.save();
  ctx.font = "bold 10px ui-monospace, monospace";
  ctx.textAlign = "center";
  ctx.fillStyle = "#8A9880";
  ctx.fillText(`STACK ${snap.processed}`, basketX + binW * 0.5, binY - 6);
  ctx.restore();

  // 5. Center: Active Garment (or Practice Towel)
  const active = getEffectiveActive(snap);
  if (active) {
    const gSize = Math.round(Math.min(pad.w * 0.56, pad.h * 0.60, 260));
    const scale = fx.garmentScale;
    const dw = Math.round(gSize * scale);
    const dh = Math.round(gSize * scale);
    const errJitterX = fx.garmentFailedMs > 0 ? (Math.random() - 0.5) * 14 : 0;
    const errJitterY = fx.garmentFailedMs > 0 ? (Math.random() - 0.5) * 10 : 0;
    const gx = Math.round(pad.x + (pad.w - dw) * 0.5 + fx.garmentKickX + errJitterX);
    const gy = Math.round(pad.y + (pad.h - dh) * 0.44 + fx.garmentKickY + errJitterY);

    ctx.save();
    ctx.fillStyle = "rgba(0, 0, 0, 0.38)";
    ctx.beginPath();
    ctx.ellipse(gx + dw * 0.5, gy + dh * 0.84, dw * 0.36, dh * 0.1, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    const frame = garmentFrameForProgress(active.type, active.stepIndex, active.steps.length, fx.garmentFailedMs > 0);
    atlas.drawFrame(ctx, "garments", frame, gx, gy, dw, dh);

    if (active.contaminated) {
      const pulse = 0.4 + 0.3 * Math.sin(now * 0.018);
      ctx.save();
      ctx.strokeStyle = `rgba(229, 57, 53, ${pulse.toFixed(2)})`;
      ctx.lineWidth = 3;
      ctx.strokeRect(gx + 6, gy + 6, dw - 12, dh - 12);
      ctx.restore();
    }
  }

  // 6. Diegetic Strike Escalation: Rusted Collar Tether Cable along bottom tabletop edge (Strike 1 & 2)
  if (snap.strikeLevel >= 1 && !ritual.practiceActive) {
    const taut = snap.strikeLevel >= 2;
    const sag = taut ? 2 : 14;
    const yBase = stageH - 10;
    const vib = (taut || fx.tetherClinkMs > 0) ? Math.sin(now * 0.06) * (taut ? 2.5 : 1.5) : 0;
    ctx.save();
    ctx.strokeStyle = taut ? "#8E221C" : "#6B2D22";
    ctx.lineWidth = taut ? 5 : 3.5;
    ctx.beginPath();
    ctx.moveTo(0, yBase);
    ctx.quadraticCurveTo(stageW * 0.5, yBase - sag + vib, stageW, yBase);
    ctx.stroke();
    ctx.strokeStyle = "#8E9B94";
    ctx.lineWidth = 1;
    ctx.setLineDash([5, 4]);
    ctx.stroke();
    ctx.restore();
  }

  // 7. Maya's v1.2 Fold Micro-VFX Bursts (lint_puff, grime_burst, fold_snap)
  for (const b of fx.vfxBursts) {
    const frameIdx = Math.min(b.frames, Math.floor((b.elapsedMs / 1000) * b.fps) + 1);
    const key = `vfx/${b.kind}_${frameIdx}`;
    atlas.drawFrame(ctx, "vfx", key, b.x - b.size * 0.5, b.y - b.size * 0.5, b.size, b.size);
  }

  // 8. Live Phosphor Touch-Trails & Maya's Rotated vfx/trail_green + vfx/trail_red_jagged
  for (const tr of fx.trails.values()) {
    if (tr.points.length < 2) continue;
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "rgba(232, 168, 56, 0.65)";
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(tr.points[0].x, tr.points[0].y);
    for (let i = 1; i < tr.points.length; i++) ctx.lineTo(tr.points[i].x, tr.points[i].y);
    ctx.stroke();
    ctx.strokeStyle = "rgba(238, 243, 230, 0.85)";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }

  for (const ft of fx.fadingTrails) {
    const alpha = Math.max(0, ft.lifeMs / ft.maxMs);
    if (ft.status === "ok") {
      atlas.drawFrameRotated(ctx, "vfx", "vfx/trail_green", ft.x, ft.y, 128, 36, ft.angle, 0.9, 0.5, alpha);
    } else {
      atlas.drawFrameRotated(ctx, "vfx", "vfx/trail_red_jagged", ft.x, ft.y, 128, 42, ft.angle, 0.88, 0.5, alpha);
    }
  }
}

function drawSteadyAlarmTint(alpha = 0.25) {
  if (atlas.getFrame("hud", "ui/alarm_steady_tint")) {
    atlas.drawFrame(ctx, "hud", "ui/alarm_steady_tint", 0, 0, stageW, stageH, alpha);
    return;
  }
  ctx.save();
  ctx.fillStyle = `rgba(229, 57, 53, ${alpha})`;
  ctx.fillRect(0, 0, stageW, stageH);
  ctx.restore();
}

function drawLightingAndFx(snap, now) {
  // Overhead lighting overlays
  if (snap.lamp === "LIT") {
    atlas.drawImage(ctx, "overlay_light_cone_lit", 0, 0, stageW, stageH, 0.52);
  } else if (snap.lamp === "FLICKER" || snap.lamp === "RELIGHTING") {
    const a = settings.reduceFlashing ? 0.45 : (Math.floor(now / 75) % 2 === 0 ? 0.75 : 0.3);
    atlas.drawImage(ctx, "overlay_light_flicker", 0, 0, stageW, stageH, a);
  } else if (snap.lamp === "BLACKOUT") {
    atlas.drawImage(ctx, "overlay_blackout_85", 0, 0, stageW, stageH, 0.92);

    // Cole QA Fix #1 (MAJOR): Keep sequence arrows >= 35% visible during BLACKOUT (46% contrast pass)
    const active = getEffectiveActive(snap);
    if (active && !active.contaminated) {
      const midH = Math.round(stageH * 0.20);
      const midY = layout.swipePad.y - midH;
      const barTop = midY + 24;
      const timerH = Math.max(18, Math.round(midH * 0.19));
      const timerY = midY + midH - timerH - 8;
      const arrowZoneH = timerY - barTop - 4;
      // Cole QA (MINOR): upcoming/completed arrows redrawn at 0.95 above the blackout layer (>= 2.2:1).
      drawArrowSequence(active, barTop, arrowZoneH, now, 0.46, 0, 0, 0.95);
    }
  }

  // v1.4 Lint Widow: drawn AFTER overlay_blackout_85 so its glowing eyes pierce the dark
  if (snap.widow === "STAGE1" || snap.widow === "STAGE2" || fx.widowRetreatMs > 0) {
    const dw = Math.round(Math.min(stageW * 0.88, 360));
    const dh = Math.round(dw * 192 / 320);
    const wx = Math.round(stageW * 0.5 - dw * 0.5);
    const wy = Math.round(layout.swipePad.y + 18 - dh);
    let wFrame = null;
    if (snap.widow === "STAGE1") {
      wFrame = `widow/stage1_${settings.reduceFlashing ? 0 : Math.floor(now / 250) % 3}`;
    } else if (snap.widow === "STAGE2") {
      wFrame = `widow/stage2_${settings.reduceFlashing ? 0 : Math.floor(now / 167) % 3}`;
    } else if (fx.widowRetreatMs > 0) {
      const elapsed = fx.widowRetreatTotalMs - fx.widowRetreatMs;
      if (!settings.reduceFlashing && elapsed < 100) wFrame = "widow/retreat_flash";
      else wFrame = `widow/scuttle_${Math.min(3, Math.floor(Math.max(0, elapsed - (settings.reduceFlashing ? 0 : 100)) / 83.33))}`;
    }
    if (wFrame) atlas.drawFrame(ctx, "widow", wFrame, wx, wy, dw, dh);
  }

  // Base tension vignette (boosted during 5:00 AM Final-Hour Sprint or Strike 1+)
  const vigStrength = Math.max(
    snap.finalHourActive ? 0.55 : 0,
    snap.strikeLevel === 1 ? 0.42 : snap.strikeLevel >= 2 ? 0.72 : 0
  );
  if (vigStrength > 0) {
    atlas.drawImage(ctx, "overlay_vignette_tension", 0, 0, stageW, stageH, vigStrength);
  }

  // Maya's v1.2 Strike 2 Critical Tension Overlay (layered above base vignette)
  if (snap.strikeLevel >= 2 && !ritual.practiceActive) {
    const s2Pulse = 0.65 + 0.25 * Math.sin(now * 0.014);
    atlas.drawImage(ctx, "overlay_strike2_tension", 0, 0, stageW, stageH, s2Pulse);
  }

  // Watcher Stage 3 lead-in visual tell (Item 9)
  if (snap.watcherStage3Warning) {
    const topH = Math.round(stageH * 0.25);
    const winW = Math.round(Math.min(stageW * 0.44, topH * 1.18));
    const winH = Math.round(winW * 0.68);
    const winX = Math.round((stageW - winW) * 0.5);
    const winY = Math.max(6, Math.round((topH - winH) * 0.42));
    const pulse = settings.reduceFlashing ? 0.75 : (0.55 + 0.45 * Math.abs(Math.sin(now * 0.018)));
    ctx.save();
    ctx.strokeStyle = `rgba(229, 57, 53, ${pulse.toFixed(2)})`;
    ctx.lineWidth = 4;
    ctx.strokeRect(winX - 3, winY - 3, winW + 6, winH + 6);
    ctx.restore();
  }

  // Red alarm strobe during Watcher Stage 3 or Crawler Critical (Item 4: steady tint when reduceFlashing)
  if (snap.watcher === 3 || snap.crawler === "CRITICAL") {
    if (settings.reduceFlashing) {
      drawSteadyAlarmTint(0.25);
    } else {
      const strobe = 0.22 + 0.38 * Math.abs(Math.sin(now * 0.012));
      atlas.drawImage(ctx, "overlay_red_alarm_strobe", 0, 0, stageW, stageH, strobe);
    }
  }

  // Wrong-swipe red flash
  if (fx.redFlashAlpha > 0.01) {
    const a = settings.reduceFlashing ? Math.min(0.25, fx.redFlashAlpha * 0.45) : fx.redFlashAlpha;
    ctx.save();
    ctx.fillStyle = `rgba(229, 57, 53, ${a.toFixed(2)})`;
    ctx.fillRect(0, 0, stageW, stageH);
    ctx.restore();
  }

  // Floating feedback cues
  drawFloaters();

  // CRT scanlines overlay (faint red tint at Strike 1+)
  atlas.drawImage(ctx, "overlay_crt_scanlines", 0, 0, stageW, stageH, 0.28);
  if (snap.strikeLevel >= 1 && !ritual.practiceActive) {
    ctx.save();
    ctx.fillStyle = snap.strikeLevel >= 2 ? "rgba(229, 57, 53, 0.07)" : "rgba(229, 57, 53, 0.035)";
    ctx.fillRect(0, 0, stageW, stageH);
    ctx.restore();
  }

  // CRT static glitch bands on strike or Strike 2 spikes (suppressed when reduceFlashing)
  if (!settings.reduceFlashing && (fx.crtGlitchMs > 0 || (snap.strikeLevel >= 2 && Math.random() < 0.035))) {
    ctx.save();
    for (let i = 0; i < 4; i++) {
      const gy = Math.random() * stageH;
      const gh = 5 + Math.random() * 14;
      ctx.fillStyle = i % 2 === 0 ? "rgba(229, 57, 53, 0.25)" : "rgba(199, 214, 181, 0.22)";
      ctx.fillRect(0, gy, stageW, gh);
    }
    ctx.restore();
  }
}

function drawJumpscare(snap, now) {
  ctx.fillStyle = "#050706";
  ctx.fillRect(0, 0, stageW, stageH);

  let prefix = "trap_execution";
  if (snap.deathCause === "WATCHER") prefix = "watcher_breach";
  else if (snap.deathCause === "CHUTE_CRAWLER") prefix = "chute_crawler_lunge";
  else if (snap.deathCause === "LIGHTS_OUT") prefix = "lights_out";

  const frac = Math.min(0.999, fx.jumpscareElapsedMs / fx.jumpscareDurationMs);
  const frameIdx = Math.min(4, Math.floor(frac * 5));
  const scale = Math.max(stageW / 192, stageH / 416) * (1.02 + frac * 0.08);
  const dw = Math.round(192 * scale);
  const dh = Math.round(416 * scale);
  const jitterX = (Math.random() - 0.5) * 22;
  const jitterY = (Math.random() - 0.5) * 22;
  const dx = Math.round((stageW - dw) * 0.5 + jitterX);
  const dy = Math.round((stageH - dh) * 0.5 + jitterY);

  atlas.drawFrame(ctx, "jumpscares", `${prefix}/${frameIdx}`, dx, dy, dw, dh);
  if (settings.reduceFlashing) {
    drawSteadyAlarmTint(0.25);
  } else {
    const strobe = Math.floor(now / 55) % 2 === 0 ? 0.72 : 0.18;
    atlas.drawImage(ctx, "overlay_red_alarm_strobe", 0, 0, stageW, stageH, strobe);
  }
  atlas.drawImage(ctx, "overlay_crt_scanlines", 0, 0, stageW, stageH, 0.4);
}

/** v1.3 floaters: stacked, backing plate + 1px outline placeholder (see FLOATER_STYLE hook). Build 4: fitted plates. */
function drawFloaters() {
  if (!fx.floaters.length) return;
  layoutFloaters();
  const st = FLOATER_STYLE;
  for (const fl of fx.floaters) {
    const fit = fl.fit;
    const t = 1 - fl.lifeMs / fl.maxMs; // 0..1 elapsed fraction
    const alpha = t <= st.holdFrac ? 1 : Math.max(0, 1 - (t - st.holdFrac) / (1 - st.holdFrac));
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = "bold " + fit.fontPx + "px " + floaterFontFamily();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const bx = Math.round(fl.x - fit.bw / 2), by = Math.round(fl.y - fit.bh / 2), rw = Math.round(fit.bw), rh = Math.round(fit.bh);
    fl.plate = { x: bx, y: by, w: rw, h: rh };
    ctx.fillStyle = hexToRgba(st.plateColor, st.plateAlpha);
    ctx.fillRect(bx, by, rw, rh);
    if (st.borderWidth > 0) {
      ctx.lineWidth = st.borderWidth;
      ctx.strokeStyle = st.borderColor;
      ctx.strokeRect(bx + st.borderWidth / 2, by + st.borderWidth / 2, rw - st.borderWidth, rh - st.borderWidth);
    }
    if (st.accentWidth > 0) {
      ctx.fillStyle = FLOATER_STYLE.colors[fl.category] || fl.color;
      ctx.fillRect(bx, by, st.accentWidth, rh);
    }
    ctx.lineWidth = st.outlineWidth * 2;
    ctx.lineJoin = "round";
    ctx.strokeStyle = st.outlineColor;
    const n = fit.lines.length;
    fit.lines.forEach((line, i) => {
      const ly = n === 1 ? fl.y : fl.y + (i - (n - 1) / 2) * fit.lineH;
      ctx.strokeText(line, fl.x, ly);
      ctx.fillStyle = FLOATER_STYLE.colors[fl.category] || fl.color;
      ctx.fillText(line, fl.x, ly);
    });
    ctx.restore();
  }
}

/** v1.3 caption: DISABLED = none, IDLE = ~40% alpha, LIVE = full with pulse. */
function drawControlCaption(control, state, liveColor, x, y, now) {
  if (state === "DISABLED") return;
  const text = controlCaption(control, state);
  if (!text) return;
  ctx.save();
  ctx.font = "bold 9px ui-monospace, monospace";
  ctx.textAlign = "center";
  if (state === "LIVE") {
    ctx.globalAlpha = 0.75 + 0.25 * Math.sin(now * 0.012);
    ctx.fillStyle = liveColor;
  } else {
    ctx.globalAlpha = 0.4;
    ctx.fillStyle = "#8A9880";
  }
  ctx.fillText(text, x, y);
  ctx.restore();
}

// v1.3 chain art (Clara): pull_chain/* frames are full lamp composites, 192x336 source px.
const CHAIN_SRC = { w: 192, h: 336, maxPullPx: 40 };
const chainFx = { snapUntil: 0, wasPast: false };
function chainFrameFor(snap, chainState, pull, now) {
  if (chainState === "DISABLED") return CONTROL_FRAMES.chainInert;
  const lamp = snap.lamp;
  // unlit look on BLACKOUT, and on the off beat of FLICKER / RELIGHTING
  // Build 4 (I): REDUCE FLASHING holds the lit look during FLICKER / RELIGHTING (no 90 ms toggle).
  const offBeat = !settings.reduceFlashing && Math.floor(now / 90) % 2 !== 0;
  const unlit = lamp === "BLACKOUT" || ((lamp === "FLICKER" || lamp === "RELIGHTING") && offBeat);
  const thr = swipeEngine.chainPullThreshold || 0.5;
  if (pull >= thr - 1e-9) return unlit ? CONTROL_FRAMES.chainPastUnlit : CONTROL_FRAMES.chainPastLit;
  if (pull > 0.001) return unlit ? CONTROL_FRAMES.chainMidUnlit : CONTROL_FRAMES.chainMidLit;
  return unlit ? CONTROL_FRAMES.chainRestUnlit : CONTROL_FRAMES.chainRestLit;
}
/**
 * Draw the lamp with its single chain. Uses Clara's pull_chain/* composites when present;
 * otherwise falls back to the v1.2 lamp frame (plus the old icon only if composites are missing).
 */
function drawLampAndChain(snap, lampFrame, lampX, lampW, lampH, chainState, now) {
  const pull = swipeEngine.chainPullFrac || 0;
  const thr = swipeEngine.chainPullThreshold || 0.5;
  const past = pull >= thr - 1e-9;
  if (past && !chainFx.wasPast) chainFx.snapUntil = now + 120;
  chainFx.wasPast = past;
  if (!hasControlFrame("hud", CONTROL_FRAMES.chainRestLit)) {
    atlas.drawFrame(ctx, "env", lampFrame, lampX, 2, lampW, lampH);
    return;
  }
  const dh = Math.round(lampW * CHAIN_SRC.h / CHAIN_SRC.w);
  drawControlFrame("hud", chainFrameFor(snap, chainState, pull, now), lampX, 2, lampW, dh);
  if (chainState === "LIVE" && snap.lamp === "BLACKOUT" && pull <= 0.001) {
    // Build 4 (I): REDUCE FLASHING holds hint_1 steady instead of cycling hint_0..2.
    const hi = settings.reduceFlashing ? 1 : Math.floor(now / 180) % 3;
    drawControlFrame("hud", CONTROL_FRAMES.chainHint[hi], lampX, 2, lampW, dh);
  }
  if (past && now < chainFx.snapUntil) drawControlFrame("hud", CONTROL_FRAMES.chainSnap, lampX, 2, lampW, dh);
}

// ---- Main Loop -------------------------------------------------------------

let lastFrameT = performance.now();

function tick(now) {
  const dtMs = Math.min(50, Math.max(0, now - lastFrameT));
  lastFrameT = now;

  if (atlas.ready) {
    if (pause.paused) {
      // v1.3: frozen. No engine/threat/clock timers, no fx decay.
      lastFrameT = now;
      drawPausedFrame(now);
      requestAnimationFrame(tick);
      return;
    }
    swipeEngine.updateChainSpring(now);
    if (engine.state === "SHIFT_ACTIVE") {
      engine.update(dtMs);
      processEngineEvents();
      audio.tick(engine.snapshot().shiftClock);
    } else if (engine.state === "JUMPSCARE_DEATH") {
      fx.jumpscareElapsedMs += dtMs;
      audio.tick();
      if (fx.jumpscareElapsedMs >= fx.jumpscareDurationMs) {
        engine.jumpscareComplete();
        processEngineEvents();
        syncOverlays();
      }
    }

    // Decay animation fx
    if (fx.shakeMs > 0) fx.shakeMs = Math.max(0, fx.shakeMs - dtMs);
    if (fx.redFlashAlpha > 0) fx.redFlashAlpha = Math.max(0, fx.redFlashAlpha - dtMs * 0.0022);
    if (fx.crtGlitchMs > 0) fx.crtGlitchMs = Math.max(0, fx.crtGlitchMs - dtMs);
    if (fx.chainPullMs > 0) fx.chainPullMs = Math.max(0, fx.chainPullMs - dtMs);
    if (fx.arrowErrorMs > 0) fx.arrowErrorMs = Math.max(0, fx.arrowErrorMs - dtMs);
    if (fx.garmentFailedMs > 0) fx.garmentFailedMs = Math.max(0, fx.garmentFailedMs - dtMs);
    if (fx.tetherClinkMs > 0) fx.tetherClinkMs = Math.max(0, fx.tetherClinkMs - dtMs);
    if (fx.flowReliefGlowMs > 0) fx.flowReliefGlowMs = Math.max(0, fx.flowReliefGlowMs - dtMs);
    if (fx.moneyFlashMs > 0) fx.moneyFlashMs = Math.max(0, fx.moneyFlashMs - dtMs);
    if (fx.droppedOverlayMs > 0) fx.droppedOverlayMs = Math.max(0, fx.droppedOverlayMs - dtMs);
    if (fx.widowRetreatMs > 0) fx.widowRetreatMs = Math.max(0, fx.widowRetreatMs - dtMs);
    fx.garmentKickX *= Math.pow(0.001, dtMs / 1000);
    fx.garmentKickY *= Math.pow(0.001, dtMs / 1000);
    fx.garmentScale += (1 - fx.garmentScale) * Math.min(1, dtMs * 0.018);

    for (let i = fx.floaters.length - 1; i >= 0; i--) {
      fx.floaters[i].lifeMs -= dtMs;
      if (fx.floaters[i].lifeMs <= 0) fx.floaters.splice(i, 1);
    }
    for (let i = fx.fadingTrails.length - 1; i >= 0; i--) {
      fx.fadingTrails[i].lifeMs -= dtMs;
      if (fx.fadingTrails[i].lifeMs <= 0) fx.fadingTrails.splice(i, 1);
    }
    for (let i = fx.vfxBursts.length - 1; i >= 0; i--) {
      fx.vfxBursts[i].elapsedMs += dtMs;
      const maxMs = (fx.vfxBursts[i].frames / fx.vfxBursts[i].fps) * 1000;
      if (fx.vfxBursts[i].elapsedMs >= maxMs) fx.vfxBursts.splice(i, 1);
    }
    updateVac(now);

    const snap = engine.snapshot();
    syncPauseButton(snap);
    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.imageSmoothingEnabled = false;

    if (fx.shakeMs > 0) {
      const s = fx.shakeAmp * (fx.shakeMs / 400);
      ctx.translate((Math.random() - 0.5) * s, (Math.random() - 0.5) * s);
    }

    if (snap.state === "JUMPSCARE_DEATH") {
      drawJumpscare(snap, now);
    } else {
      drawTopBand(snap, now);
      drawMiddleBand(snap, now);
      drawBottomPad(snap, now);
      drawLightingAndFx(snap, now);
    }
    ctx.restore();
  }

  requestAnimationFrame(tick);
}

// ---- v1.3 Pause ------------------------------------------------------------
const pause = { paused: false, reason: null, practiceWasActive: false };

function pauseAllowed() {
  return engine.state === "SHIFT_ACTIVE" || ritual.practiceActive;
}
function emitAppEvent(ev) {
  try { audio.handleEvents([ev]); } catch {}
}
function pauseGame(reason = "MENU") {
  if (pause.paused || !pauseAllowed()) return false;
  pause.paused = true;
  pause.reason = reason;
  swipeEngine.cancelAllTouches();
  swipeEngine.drain();
  if (engine.snapshot().crawler !== undefined) engine.setLatchHeld(false);
  fx.trails.clear();
  showPausePanel(reason);
  emitAppEvent({ type: "GAME_PAUSED", reason, t: engine.now });
  lastFrameT = performance.now();
  return true;
}
function resumeGame() {
  if (!pause.paused) return false;
  const reason = pause.reason;
  pause.paused = false;
  pause.reason = null;
  hidePausePanel();
  lastFrameT = performance.now();
  emitAppEvent({ type: "GAME_RESUMED", reason, t: engine.now });
  return true;
}
function showPausePanel(reason) {
  const panel = document.getElementById("screen-pause");
  if (!panel) return;
  const c = pauseCopy();
  document.getElementById("pause-title").textContent = c.title;
  const lines = reason === "MENU" ? c.lines : c.autoPauseLines;
  document.getElementById("pause-lines").innerHTML = lines.map((l) => `<p>${escapeHtml(l)}</p>`).join("");
  document.getElementById("btn-pause-resume").textContent = c.buttons.resume;
  const restart = document.getElementById("btn-pause-restart");
  restart.textContent = c.buttons.restart;
  restart.classList.toggle("hidden", ritual.practiceActive);
  document.getElementById("btn-pause-quit").textContent = c.buttons.quit;
  syncVolumeSliders();
  panel.classList.remove("hidden");
  drawPausePanelArt();
}
/** v1.3: draw Clara's ui/pause_panel 9-slice (24px insets) behind the pause content. */
// Build 4 (F): 9-slice size from sprites/ui-panels.json (panels.*.frame -> slice); fallback 24.
const PANEL_SLICE = {};
async function loadPanelSlices() {
  try {
    const res = await fetch("./sprites/ui-panels.json");
    if (!res.ok) return;
    const spec = await res.json();
    for (const p of Object.values(spec.panels ?? {})) {
      if (p && typeof p.frame === "string" && typeof p.slice === "number" && p.slice > 0) PANEL_SLICE[p.frame] = p.slice;
    }
  } catch {}
}
function panelSlice(frameName, frame) {
  const v = PANEL_SLICE[frameName] ?? frame?.slice ?? frame?.nineSlice;
  return typeof v === "number" && v > 0 ? v : 24;
}

function drawNineSlicePanel(canvasId, panelSelector, sheet, frameName) {
  const cv = document.getElementById(canvasId);
  const panel = document.querySelector(panelSelector);
  if (!cv || !panel) return;
  const f = atlas.getFrame(sheet, frameName);
  if (!f) { panel.classList.remove("art-ready"); return; }
  const w = panel.clientWidth, h = panel.clientHeight;
  if (!w || !h) return;
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  cv.width = Math.round(w * ratio);
  cv.height = Math.round(h * ratio);
  const g = cv.getContext("2d");
  g.setTransform(ratio, 0, 0, ratio, 0, 0);
  g.imageSmoothingEnabled = false;
  g.clearRect(0, 0, w, h);
  const { x, y, w: sw, h: sh } = f.rect;
  const i = Math.min(panelSlice(frameName, f), Math.floor(sw / 2), Math.floor(sh / 2));
  const k = deviceClass === "ipad" ? 3 : 2;
  const c = Math.min(i * k, Math.floor(w / 2), Math.floor(h / 2));
  const sx = [x, x + i, x + sw - i], sy = [y, y + i, y + sh - i];
  const ssz = [i, sw - 2 * i, i], tsz = [i, sh - 2 * i, i];
  const dx = [0, c, w - c], dy = [0, c, h - c];
  const dw = [c, w - 2 * c, c], dh = [c, h - 2 * c, c];
  for (let r = 0; r < 3; r++) for (let q = 0; q < 3; q++) {
    if (ssz[q] <= 0 || tsz[r] <= 0 || dw[q] <= 0 || dh[r] <= 0) continue;
    g.drawImage(f.img, sx[q], sy[r], ssz[q], tsz[r], dx[q], dy[r], dw[q], dh[r]);
  }
  panel.classList.add("art-ready");
}
function drawPayStubCardArt() {
  const cv = document.getElementById("pay-stub-art");
  const box = document.getElementById("clear-pay-stub");
  if (!cv || !box) return;
  const f = atlas.getFrame("wages", "wages/pay_stub_card");
  if (!f) { box.classList.remove("art-ready"); return; }
  const w = box.clientWidth, h = box.clientHeight;
  if (!w || !h) return;
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  cv.width = Math.round(w * ratio);
  cv.height = Math.round(h * ratio);
  const g = cv.getContext("2d");
  g.setTransform(ratio, 0, 0, ratio, 0, 0);
  g.imageSmoothingEnabled = false;
  g.clearRect(0, 0, w, h);
  const { x, y, w: sw, h: sh } = f.rect;
  g.drawImage(f.img, x, y, sw, sh, 0, 0, w, h);
  box.classList.add("art-ready");
}
function drawWithheldStampArt() {
  const cv = document.getElementById("withheld-stamp-art");
  if (!cv) return;
  const f = atlas.getFrame("wages", "wages/withheld_stamp");
  if (!f) return;
  const w = cv.clientWidth || 192, h = cv.clientHeight || 66;
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  cv.width = Math.round(w * ratio);
  cv.height = Math.round(h * ratio);
  const g = cv.getContext("2d");
  g.setTransform(ratio, 0, 0, ratio, 0, 0);
  g.imageSmoothingEnabled = false;
  g.clearRect(0, 0, w, h);
  const { x, y, w: sw, h: sh } = f.rect;
  g.drawImage(f.img, x, y, sw, sh, 0, 0, w, h);
}
function drawPausePanelArt() {
  drawNineSlicePanel("pause-panel-art", "#screen-pause .pause-panel", "hud", "ui/pause_panel");
  return;
  const cv = document.getElementById("pause-panel-art");
  const panel = document.querySelector("#screen-pause .pause-panel");
  if (!cv || !panel) return;
  const f = atlas.getFrame("hud", "ui/pause_panel");
  if (!f) { panel.classList.remove("art-ready"); return; }
  const w = panel.clientWidth, h = panel.clientHeight;
  if (!w || !h) return;
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  cv.width = Math.round(w * ratio);
  cv.height = Math.round(h * ratio);
  const g = cv.getContext("2d");
  g.setTransform(ratio, 0, 0, ratio, 0, 0);
  g.imageSmoothingEnabled = false;
  g.clearRect(0, 0, w, h);
  const { x, y, w: sw, h: sh } = f.rect;
  const i = 24;
  const k = deviceClass === "ipad" ? 3 : 2;
  const c = Math.min(i * k, Math.floor(w / 2), Math.floor(h / 2));
  const sx = [x, x + i, x + sw - i], sy = [y, y + i, y + sh - i];
  const ssz = [i, sw - 2 * i, i], tsz = [i, sh - 2 * i, i];
  const dx = [0, c, w - c], dy = [0, c, h - c];
  const dw = [c, w - 2 * c, c], dh = [c, h - 2 * c, c];
  for (let r = 0; r < 3; r++) for (let q = 0; q < 3; q++) {
    if (ssz[q] <= 0 || tsz[r] <= 0 || dw[q] <= 0 || dh[r] <= 0) continue;
    g.drawImage(f.img, sx[q], sy[r], ssz[q], tsz[r], dx[q], dy[r], dw[q], dh[r]);
  }
  panel.classList.add("art-ready");
}
function hidePausePanel() {
  document.getElementById("screen-pause")?.classList.add("hidden");
}
function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]);
}
function drawPausedFrame(now) {
  const snap = engine.snapshot();
  syncPauseButton(snap);
  ctx.save();
  ctx.scale(dpr, dpr);
  ctx.imageSmoothingEnabled = false;
  if (snap.state === "JUMPSCARE_DEATH") drawJumpscare(snap, now);
  else {
    drawTopBand(snap, now);
    drawMiddleBand(snap, now);
    drawBottomPad(snap, now);
    drawLightingAndFx(snap, now);
  }
  ctx.restore();
}
function syncPauseButton(snap) {
  const btn = document.getElementById("btn-pause");
  const show = !pause.paused && (snap.state === "SHIFT_ACTIVE" || ritual.practiceActive);
  if (btn) btn.classList.toggle("hidden", !show);
  const coBtn = document.getElementById("btn-clock-out");
  if (coBtn) coBtn.classList.toggle("hidden", !(snap.canClockOut && !ritual.practiceActive && !pause.paused));
}
document.getElementById("btn-pause")?.addEventListener("click", () => { pauseGame("MENU"); });
document.getElementById("btn-pause-resume")?.addEventListener("click", () => { resumeGame(); });
document.getElementById("btn-pause-restart")?.addEventListener("click", () => {
  resumeGame();
  fx.lastStrikeReason = null;
  ritual.practiceActive = false;
  engine.restartShift();
  processEngineEvents();
  syncOverlays();
});
document.getElementById("btn-pause-quit")?.addEventListener("click", () => {
  resumeGame();
  ritual.practiceActive = false;
  swipeEngine.reset();
  engine = new GameEngine({ seed: Date.now() & 0xffff, device: deviceClass, swipeEngine });
  syncOverlays();
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden) pauseGame("VISIBILITY");
});
window.addEventListener("blur", () => { heldKeys.clear(); pauseGame("BLUR"); });
// State changes that leave play (death, clear) drop any pause.
function clearPauseIfNotPlaying() {
  if (pause.paused && !pauseAllowed()) {
    pause.paused = false;
    pause.reason = null;
    hidePausePanel();
    emitAppEvent({ type: "GAME_RESUMED", reason: "MENU", t: engine.now });
  }
}

// ---- Boot ------------------------------------------------------------------

async function boot() {
  try {
    applyScreenCopy();
    syncPrefsButtons();
    bindVolumeSliders();
    syncOvertimeGate();
    await atlas.loadAll();
    await loadFloaterStyle();
    await loadPanelSlices();
    elLoading.classList.add("hidden");
    checkCareerMilestones();
    renderCareerMemos();
    syncOverlays();
    requestAnimationFrame(tick);
  } catch (err) {
    elLoading.textContent = `BOOT ERROR: ${err.message}`;
    console.error("SPIN CYCLE boot error:", err);
  }
}

window.__SPIN_CYCLE__ = {
  getSnapshot: () => engine.snapshot(),
  getLayout: () => ({ ...layout }),
  getDeviceClass: () => deviceClass,
  isReady: () => atlas.ready,
  isPracticeActive: () => ritual.practiceActive,
  getPracticeStep: () => ritual.practiceStep,
  isPaused: () => pause.paused,
  pauseReason: () => pause.reason,
  pause: (reason = "MENU") => pauseGame(reason),
  resume: () => resumeGame(),
  getFloaters: () => fx.floaters.map((f) => ({ ...f })),
  getCareerMemos: () => getUnlockedMemos(),
  getCareerMemoEvents: () => careerMemoEvents.map((e) => ({ ...e })),
  getCareerPay: () => getCareerPay(),
  getFloaterPlates: () => fx.floaters.map((f) => ({ text: f.text, plate: f.plate ? { ...f.plate } : null, lines: f.fit?.lines ?? null, fontPx: f.fit?.fontPx ?? null })),
  getStageSize: () => ({ w: stageW, h: stageH }),
  getFloaterFontPx: () => floaterFontPx(),
  getChain: () => ({ offsetPt: swipeEngine.chainOffsetPt, frac: swipeEngine.chainPullFrac, maxPullPt: swipeEngine.chainMaxPullPt, threshold: swipeEngine.chainPullThreshold }),
  getEngine: () => engine,
  getSwipeEngine: () => swipeEngine,
  getWagesHudRects: () => computeWagesHudRects(),
  getAudioLevels: () => audio.getLevels(),
  setAudioLevels: (l) => { audio.setLevels(l); syncVolumeSliders(); },
  triggerTestWidowRetreat: () => { fx.widowRetreatMs = 433; fx.widowRetreatTotalMs = 433; },
  triggerTestDroppedOverlay: () => { fx.droppedOverlayMs = 650; },
  getFloaterAnchorRect: () => computeFloaterAnchorRect(),
  getArrowZoneRect: () => getArrowZoneRect(),
  setReduceFlashing: (v) => { settings.reduceFlashing = Boolean(v); saveReduceFlashing(settings.reduceFlashing); syncPrefsButtons(); },
  getReduceFlashing: () => settings.reduceFlashing,
  addTestFloater: (text, cat = "critical") => addFloater(text, cat),
  getFadingTrails: () => fx.fadingTrails.map((t) => ({ ...t })),
};

boot();
