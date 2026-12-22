// SPIN CYCLE — Maya's v1.2 Sprite Sheet Loader & Nearest-Neighbour Renderer

const SHEET_SPECS = [
  { key: "garments", img: "./sprites/garments-sheet.png", json: "./sprites/garments-sheet.json" },
  { key: "env", img: "./sprites/environment-props-sheet.png", json: "./sprites/environment-props-sheet.json" },
  { key: "hud", img: "./sprites/hud-controls-sheet.png", json: "./sprites/hud-controls-sheet.json" },
  { key: "jumpscares", img: "./sprites/jumpscares-sheet.png", json: "./sprites/jumpscares-sheet.json" },
  { key: "lighting", img: "./sprites/lighting-overlays-sheet.png", json: "./sprites/lighting-overlays-sheet.json" },
  { key: "v12props", img: "./sprites/v12-props-sheet.png", json: "./sprites/v12-props-sheet.json" },
  { key: "vfx", img: "./sprites/vfx-sheet.png", json: "./sprites/vfx-sheet.json" },
  { key: "widow", img: "./sprites/widow-sheet.png", json: "./sprites/widow-sheet.json" },
  { key: "wages", img: "./sprites/wages-sheet.png", json: "./sprites/wages-sheet.json" },
  { key: "backlog_ui", img: "./sprites/backlog-ui-sheet.png", json: "./sprites/backlog-ui-sheet.json" },
];

const STANDALONE_IMAGES = {
  tabletop: "./sprites/tabletop-bg.png",
  overlay_light_cone_lit: "./sprites/overlay-light_cone_lit.png",
  overlay_light_flicker: "./sprites/overlay-light_flicker.png",
  overlay_blackout_85: "./sprites/overlay-blackout_85.png",
  overlay_crt_scanlines: "./sprites/overlay-crt_scanlines.png",
  overlay_vignette_tension: "./sprites/overlay-vignette_tension.png",
  overlay_red_alarm_strobe: "./sprites/overlay-red_alarm_strobe.png",
  overlay_shift_wear_2: "./sprites/overlay-shift_wear_2.png",
  overlay_shift_wear_3: "./sprites/overlay-shift_wear_3.png",
  overlay_shift_wear_4: "./sprites/overlay-shift_wear_4.png",
  overlay_shift_wear_5: "./sprites/overlay-shift_wear_5.png",
  overlay_strike2_tension: "./sprites/overlay-strike2_tension.png",
  desktop_side_fill: "./sprites/desktop-side-fill.png",
};

export const GARMENT_SPRITE_PREFIX = {
  GRIMY_TSHIRT: "tshirt",
  INDUSTRIAL_TOWEL: "towel",
  STAINED_WORK_SHIRT: "work_shirt",
  HEAVY_WORK_PANTS: "work_pants",
  HOSPITAL_GOWN: "hospital_gown",
  BLOOD_SPECKLED_APRON: "apron",
  TORN_SECURITY_UNIFORM: "security_uniform",
  CONTAMINATED_RAG: "biohazard_rag",
  LAB_COAT: "lab_coat",
};

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load image: ${src}`));
    img.src = src;
  });
}

async function loadJson(src) {
  const res = await fetch(src);
  if (!res.ok) throw new Error(`Failed to load JSON (${res.status}): ${src}`);
  return res.json();
}

export class SpriteAtlas {
  constructor() {
    this.sheets = {};
    this.images = {};
    this.ready = false;
  }

  async loadAll() {
    const sheetPromises = SHEET_SPECS.map(async (spec) => {
      const [img, data] = await Promise.all([loadImage(spec.img), loadJson(spec.json)]);
      this.sheets[spec.key] = { img, frames: data.frames || {} };
    });
    const standalonePromises = Object.entries(STANDALONE_IMAGES).map(async ([key, src]) => {
      this.images[key] = await loadImage(src);
    });
    await Promise.all([...sheetPromises, ...standalonePromises]);
    this.ready = true;
  }

  getFrame(sheetKey, frameKey) {
    const sheet = this.sheets[sheetKey];
    if (!sheet) return null;
    const entry = sheet.frames[frameKey];
    if (!entry) return null;
    return { img: sheet.img, rect: entry.frame || entry };
  }

  drawFrame(ctx, sheetKey, frameKey, dx, dy, dw, dh, alpha = 1) {
    const f = this.getFrame(sheetKey, frameKey);
    if (!f) return false;
    const { x, y, w, h } = f.rect;
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    if (alpha < 1) ctx.globalAlpha = alpha;
    ctx.drawImage(f.img, x, y, w, h, Math.round(dx), Math.round(dy), Math.round(dw), Math.round(dh));
    ctx.restore();
    return true;
  }

  drawFrameRotated(ctx, sheetKey, frameKey, anchorX, anchorY, dw, dh, angleRad, pivotX = 0.5, pivotY = 0.5, alpha = 1) {
    const f = this.getFrame(sheetKey, frameKey);
    if (!f) return false;
    const { x, y, w, h } = f.rect;
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    if (alpha < 1) ctx.globalAlpha = alpha;
    ctx.translate(anchorX, anchorY);
    ctx.rotate(angleRad);
    ctx.drawImage(f.img, x, y, w, h, Math.round(-dw * pivotX), Math.round(-dh * pivotY), Math.round(dw), Math.round(dh));
    ctx.restore();
    return true;
  }

  drawFrameClippedX(ctx, sheetKey, frameKey, dx, dy, dw, dh, frac) {
    const f = this.getFrame(sheetKey, frameKey);
    if (!f || frac <= 0) return false;
    const clamped = Math.max(0, Math.min(1, frac));
    const { x, y, w, h } = f.rect;
    const sw = Math.max(1, Math.round(w * clamped));
    const rw = Math.max(1, Math.round(dw * clamped));
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(f.img, x, y, sw, h, Math.round(dx), Math.round(dy), rw, Math.round(dh));
    ctx.restore();
    return true;
  }

  /** Draw a source rectangle (sx, sy, sw, sh) of a standalone image into a destination rect. */
  drawImageRegion(ctx, key, sx, sy, sw, sh, dx, dy, dw, dh, alpha = 1) {
    const img = this.images[key];
    if (!img || sw <= 0 || sh <= 0 || dw <= 0 || dh <= 0) return false;
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    if (alpha < 1) ctx.globalAlpha = alpha;
    ctx.drawImage(img, sx, sy, sw, sh, Math.round(dx), Math.round(dy), Math.round(dw), Math.round(dh));
    ctx.restore();
    return true;
  }

  drawImage(ctx, key, dx, dy, dw, dh, alpha = 1) {
    const img = this.images[key];
    if (!img) return false;
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    if (alpha < 1) ctx.globalAlpha = alpha;
    ctx.drawImage(img, Math.round(dx), Math.round(dy), Math.round(dw), Math.round(dh));
    ctx.restore();
    return true;
  }
}

export function garmentFrameForProgress(garmentType, stepIndex, totalSteps, failed = false) {
  const prefix = GARMENT_SPRITE_PREFIX[garmentType] || "tshirt";
  if (failed) return `${prefix}/crumpled_failed`;
  if (totalSteps <= 0 || stepIndex <= 0) return `${prefix}/unfolded`;
  if (stepIndex >= totalSteps) return `${prefix}/folded_crisp`;
  const ratio = stepIndex / totalSteps;
  if (ratio < 0.34) return `${prefix}/fold_1`;
  if (ratio < 0.67) return `${prefix}/fold_2`;
  return `${prefix}/fold_3`;
}

export function arrowFrameKey(direction, modifier, state) {
  const dir = direction.toLowerCase();
  const base = modifier === "HEAVY" ? `double_${dir}` : `arrow_${dir}`;
  return `${base}/${state}`;
}
