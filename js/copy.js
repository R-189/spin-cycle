// SPIN CYCLE — Cold Industrial CRT Narrative Copy (Elena GDD v1 §4)

import { RULES, TUNING, WAGES, ENDLESS_OVERTIME } from "./mechanics/shiftConfig.js";

/** v1.4: "$1.20" — always two decimals. */
export const money = (n) => (typeof n === "string" && n.startsWith("$") ? n : `$${(Math.round(Number(n) * 100) / 100).toFixed(2)}`);

const sec = (ms) => `${+(ms / 1000).toFixed(1)}S`;

export const BOOT_COPY = {
  title: "SPIN CYCLE",
  subtitle: "LAUNDRY PROCESSING UNIT 06",
  tagline: "EVERY CREASE COUNTS.",
  disclaimer: [
    "NOTICE: THIS UNIT CONTAINS FLASHING LIGHTS",
    "AND SUDDEN LOUD SOUNDS.",
    "AUDIO IS RECOMMENDED. HEADPHONES RECOMMENDED.",
  ],
  intake: [
    "EMPLOYEE INTAKE — NIGHT PROCESSING",
    "YOU HAVE BEEN ASSIGNED TO STATION 06.",
    "REMAIN SEATED. THE RESTRAINT IS FOR YOUR SAFETY.",
    "COMPLETE EACH QUOTA BEFORE 06:00.",
    "COMPLIANCE IS MONITORED.",
  ],
};

export const SHIFT_CARDS = {
  1: {
    label: "SHIFT 1",
    name: "ORIENTATION",
    quotaText: "15 ITEMS",
    lines: [
      "SHIFT 1: ORIENTATION.",
      "FOLD EACH ITEM AS DIRECTED. 15 ITEMS.",
      "IF THE LIGHT FAILS, PULL THE CHAIN.",
      "DO NOT STAY IN THE DARK.",
      "BEGIN AT 00:00.",
    ],
    tips: [
      "SWIPE IN THE DIRECTION OF THE LIT ARROW ON THE TABLETOP.",
      "DRAG THE TOP-RIGHT CHAIN DOWN TO RELIGHT THE LAMP.",
      "SOMETHING MOVES IN THE DARK. RELIGHT FAST.",
    ],
  },
  2: {
    label: "SHIFT 2",
    name: "INSPECTION",
    quotaText: "20 ITEMS",
    lines: [
      "SHIFT 2: WHEN THE RED BULB IS LIT, KEEP YOUR HANDS STILL.",
      "HE CHECKS YOUR WORK.",
      "NOISE WILL BRING HIM CLOSER.",
    ],
    tips: [
      "LIFT HANDS OFF THE TABLETOP WHEN THE WINDOW BULB TURNS RED.",
      "PULLING THE LAMP CHAIN MAKES NOISE AND DRAWS HIM CLOSER.",
    ],
  },
  3: {
    label: "SHIFT 3",
    name: "CONTAINMENT",
    quotaText: "24 ITEMS",
    lines: [
      "SHIFT 3: THE CHUTE IS NOT ALWAYS EMPTY.",
      "WHEN IT SCRAPES, HOLD THE LATCH SHUT.",
      "HEAVY ITEMS REQUIRE A DOUBLE FOLD.",
      "ITEMS MARKED REJECT ARE NOT TO BE FOLDED.",
    ],
    tips: [
      "PRESS & HOLD TOP-LEFT CHUTE LATCH (1.2S) UNTIL THE THUD.",
      "DOUBLE CHEVRON (>>) STEPS REQUIRE TWO RAPID SWIPES.",
      `ITEMS MARKED REJECT: SWIPE DOWN OR LEFT WITHIN ${sec(RULES.contaminatedRejectWindowMs)}.`,
    ],
  },
  4: {
    label: "SHIFT 4",
    name: "BIOHAZARD",
    quotaText: "28 ITEMS",
    lines: [
      "SHIFT 4: RED ARROWS ARE REVERSED. FOLD THE OPPOSITE WAY.",
      "CONTAMINATED ITEMS ARE NOT TO BE FOLDED.",
      "REJECT THEM. DO NOT PROCESS THEM.",
    ],
    tips: [
      "RED REVERSE ARROWS: SWIPE THE OPPOSITE DIRECTION.",
      `CONTAMINATED ITEMS: SWIPE DOWN OR LEFT TO REJECT WITHIN ${sec(RULES.contaminatedRejectWindowMs)}.`,
    ],
  },
  5: {
    label: "SHIFT 5",
    name: "FINAL QUOTA",
    quotaText: "35 ITEMS",
    lines: [
      "SHIFT 5: FINAL QUOTA. 35 ITEMS.",
      "ALL PRIOR RULES REMAIN IN EFFECT.",
      "ADDITIONAL RELICS MAY APPEAR. REJECT THEM.",
      "NO RULE WILL BE REPEATED.",
    ],
    tips: [
      "WRONG SWIPES RESET THE ENTIRE GARMENT.",
      `${RULES.flowReliefStreak} CLEAN FOLDS IN A ROW TRIGGER FLOW RELIEF.`,
    ],
  },
  6: {
    label: "SHIFT 6",
    name: "GRAVEYARD",
    quotaText: "NONE",
    lines: [
      "GRAVEYARD SHIFT AUTHORIZED.",
      "THERE IS NO 06:00.",
      "CONTINUE UNTIL YOU CANNOT.",
    ],
    tips: [
      `SPEED AND THREATS ESCALATE EVERY ${ENDLESS_OVERTIME.overtime.rampEveryGarments} ITEMS PROCESSED.`,
      "SURVIVE AS LONG AS COMPLIANCE HOLDS.",
    ],
  },
};

export function getClearCopy(shiftId, stats, quota) {
  const lines = [
    "06:00. QUOTA MET.",
    `ITEMS PROCESSED: ${stats.processed}/${quota}`,
    `VIOLATIONS: ${stats.strikes}`,
    "YOU ARE RELEASED UNTIL THE NEXT SHIFT.",
  ];
  if (shiftId === 5) {
    // v1.5: Shift 5 ending beat
    return [
      "06:00. FINAL QUOTA MET.",
      `ITEMS PROCESSED: ${stats.processed}/${quota}`,
      `VIOLATIONS: ${stats.strikes}`,
      "STATION 06 CERTIFIED.",
      "EMPLOYEE 04 NEVER REACHED THIS LINE.",
      "THE PREVIOUS SHIFT HAS NOT CLOCKED OUT.",
      "GRAVEYARD SHIFT AVAILABLE.",
    ];
  }
  return lines;
}

export function getTerminationCopy(cause, lastStrikeReason, processed = 0, quota = 0) {
  if (cause === "QUOTA_MISSED") {
    return [
      "06:00. QUOTA NOT MET.",
      `ITEMS PROCESSED: ${processed}/${quota}`,
      "VIOLATION: INSUFFICIENT OUTPUT.",
      "EMPLOYMENT TERMINATED.",
    ];
  }
  if (cause === "WATCHER") {
    return [
      "VIOLATION: MOVEMENT DURING INSPECTION.",
      "YOU WERE OBSERVED.",
      "EMPLOYMENT TERMINATED.",
    ];
  }
  if (cause === "CHUTE_CRAWLER") {
    return [
      "VIOLATION: CHUTE LEFT UNSECURED.",
      "CONTAINMENT FAILED.",
      "EMPLOYMENT TERMINATED.",
    ];
  }
  if (cause === "LIGHTS_OUT") {
    return [
      "VIOLATION: STATION LEFT DARK.",
      "YOU WERE NOT ALONE.",
      "EMPLOYMENT TERMINATED.",
    ];
  }
  if (cause === "OVERFLOW_TRAP") {
    return [
      "VIOLATION: INTAKE BIN OVERFLOW.",
      "STATION JAMMED.",
      "EMPLOYMENT TERMINATED.",
    ];
  }
  if (lastStrikeReason === "CONTAMINATED_FOLDED") {
    return [
      "VIOLATION: CONTAMINATED ITEM PROCESSED.",
      "THREE VIOLATIONS LOGGED.",
      "EMPLOYMENT TERMINATED.",
    ];
  }
  return [
    "THREE VIOLATIONS LOGGED.",
    "OUTPUT DOES NOT MEET STANDARD.",
    "EMPLOYMENT TERMINATED.",
  ];
}

export const GARMENT_LABELS = {
  GRIMY_TSHIRT: "T-SHIRT // LOT 04",
  INDUSTRIAL_TOWEL: "MOTEL TOWEL // LOT 02",
  STAINED_WORK_SHIRT: "WORK SHIRT // EMP. 04",
  HEAVY_WORK_PANTS: "HEAVY PANTS // EMP. 11",
  HOSPITAL_GOWN: "RELIC: GOWN 04 // REJECT",
  BLOOD_SPECKLED_APRON: "RELIC: APRON // REJECT",
  TORN_SECURITY_UNIFORM: "RELIC: UNIFORM // REJECT",
  CONTAMINATED_RAG: "BIOHAZARD // REJECT",
  LAB_COAT: "LAB COAT // EMP. 04",
};

// ---- v1.3: Floaters (category -> TUNING.floaterLifeMs) ---------------------
// Static entries: { text, category }. Dynamic entries: functions returning the same shape.
export const FLOATER_COPY = {
  // Fold loop
  GARMENT_FOLDED:      { text: "STACKED", category: "info" },
  GARMENT_REJECTED:    { text: "REJECTED", category: "info" },
  WRONG_SWIPE:         { text: `WRONG SWIPE (-${sec(RULES.wrongSwipeTimerPenaltyMs)})`, category: "warning" },
  STRIKE:              (strikes) => ({ text: `VIOLATION ${strikes}/${RULES.strikesToDeath}`, category: "critical" }),
  FINAL_WARNING:       { text: "FINAL WARNING", category: "critical" },
  FLOW_RELIEF_LAMP:    { text: `FLOW RELIEF +${sec(RULES.flowReliefLampDelayMs)}`, category: "info" },
  FLOW_RELIEF_CHUTE:   { text: "FLOW RELIEF · CHUTE PAUSED", category: "info" },
  FINAL_HOUR:          { text: "05:00 AM — FINAL HOUR", category: "warning" },
  // Threats
  LAMP_BLACKOUT:       { text: "BLACKOUT", category: "warning" },
  LAMP_RELIGHT_NOISE:  { text: "CLACK — NOISE!", category: "warning" },
  WATCHER_FREEZE:      { text: "FREEZE! HANDS OFF", category: "critical" },
  CRAWLER_CRITICAL:    { text: "HOLD LATCH!", category: "warning" },
  CRAWLER_REPELLED:    { text: "CHUTE SECURED", category: "info" },
  // Shift 1 clock-in test fold
  PRACTICE_START:      { text: "TEST FOLD: SWIPE RIGHT", category: "info" },
  PRACTICE_NEXT:       { text: "GOOD! NOW SWIPE DOWN", category: "info" },
  PRACTICE_RETRY:      (expected) => ({ text: `TRY SWIPING ${expected}`, category: "warning" }),
  PRACTICE_DONE:       { text: "CLOCKED IN — 12:00 AM", category: "info" },
  // v1.4 Night Wages (pay merged into fold/reject floaters; amount = actual paid, incl. heavy/OT)
  GARMENT_FOLDED_PAID:   (amount) => ({ text: `STACKED +${money(amount)}`, category: "info" }),
  GARMENT_REJECTED_PAID: (amount) => ({ text: `REJECTED +${money(amount)} HAZARD`, category: "info" }),
  STRIKE_DOCKED:         (amount = WAGES.strikeDock) => ({ text: `VIOLATION — ${money(amount).replace(".00", "")} DOCKED`, category: "critical" }),
  GARMENT_DROPPED:       { text: "DROPPED — NO PAY", category: "warning" },
  QUOTA_MET:             { text: `QUOTA MET — OVERTIME ${WAGES.overtimeMult}×`, category: "info" },
  GRAVEYARD_LEVEL:       (n) => ({ text: `GRAVEYARD LEVEL ${n}`, category: "warning" }),
  PAY_BANKED:            (amount) => ({ text: `PAY BANKED +${money(amount)}`, category: "info" }),
  // v1.5
  TIMEOUT:               { text: "TIMED OUT", category: "warning" },
  FLOW_RELIEF_TIMER:     { text: `FLOW RELIEF +${sec(TUNING.flowReliefGarmentMs)} NEXT ITEM`, category: "info" },
};

// ---- v1.5: HUD labels ---------------------------------------------------------
export const HUD_COPY = {
  bin: (n) => `BIN ${n}/${RULES.intakeBinCapacity}`,
};

// ---- v1.5: Clock out after quota (story shifts 1–5) ----------------------------
export const CLOCK_OUT_COPY = {
  button: "CLOCK OUT",
  confirm: "END SHIFT NOW? OVERTIME PAY STOPS.",
  confirmYes: "CLOCK OUT",
  confirmNo: "KEEP WORKING",
  clearLine: (overtimeItems) => `CLOCKED OUT EARLY. OVERTIME ITEMS: ${overtimeItems}`,
  newBest: "NEW BEST OVERTIME.",
};

// ---- v1.5: Per-shift progress on shift select ----------------------------------
export const SHIFT_PROGRESS_COPY = {
  cleared: "CLEARED",
  notCleared: "NOT CLEARED",
  bestPay: (amount) => `BEST PAY ${money(amount)}`,
  bestOvertime: (n) => `BEST OVERTIME ${n}`,
  fewestViolations: (n) => `FEWEST VIOLATIONS ${n}`,
  bestGraveyardLevel: (n) => `BEST LEVEL ${n}`,
};

// ---- v1.3: Vacuum-tube threat prompts (triggerVac) --------------------------
export const THREAT_PROMPTS = {
  LAMP_BLACKOUT:    "[BLACKOUT — PULL CHAIN DOWN]",
  WATCHER_FREEZE:   "[RED BULB — FREEZE!]",
  CRAWLER_CRITICAL: "[HOLD CHUTE LATCH!]",
};

// ---- v1.3: Control captions per state (DISABLED = no caption) -------------
// IDLE caption renders dimmed (~40%); LIVE renders full strength with pulse.
export const CONTROL_CAPTIONS = {
  CHUTE_LATCH: { DISABLED: "", IDLE: "HOLD LATCH", LIVE: "HOLD LATCH" },
  LAMP_CHAIN:  { DISABLED: "", IDLE: "PULL DOWN",  LIVE: "PULL DOWN" },
};

// ---- v1.3: Pause panel --------------------------------------------------
export const PAUSE_COPY = {
  title: "STATION PAUSED",
  lines: ["ALL TIMERS HALTED.", "THE NIGHT WILL WAIT. HE WILL NOT FORGET."],
  autoPauseLines: ["SIGNAL LOST.", "STATION PAUSED UNTIL YOU RETURN."],
  buttons: { resume: "RESUME", restart: "RESTART SHIFT", quit: "EXIT TO TITLE" },
};

// ---- v1.4: Night Wages ------------------------------------------------------
export const WAGES_COPY = {
  hudLabel: "WAGES",
  overtimeBadge: `OVERTIME ${WAGES.overtimeMult}×`,
  stubTitle: "PAY STUB // STATION 06",
  stub: {
    base: "BASE PAY",
    overtime: "OVERTIME",
    hazard: "HAZARD PAY",
    deductions: "DEDUCTIONS",
    net: "NET PAY",
    career: "CAREER EARNINGS",
  },
  /** v1.6: Graveyard death stub (item 4 banking). */
  graveyardStub: {
    banked: "PAY BANKED",
    lost: "PAY FORFEITED",
    career: "CAREER EARNINGS",
  },
  withheld: "WAGES WITHHELD PENDING INCIDENT REVIEW.",
  withheldStamp: "WITHHELD",
};

// ---- v1.4: Incident codes (replaces hardcoded strings in gameEngine.resolveIncidentCode) --
// Key = death cause, or lastStrikeReason for THREE_STRIKES deaths; DEFAULT otherwise.
export const INCIDENT_CODES = {
  WATCHER:              "INCIDENT 01: MOVED UNDER RED BULB",
  CHUTE_CRAWLER:        "INCIDENT 02: CHUTE BREACH",
  CONTAMINATED_FOLDED:  "INCIDENT 03: REJECT-ONLY ITEM FOLDED",
  CONTAMINATED_TIMEOUT: "INCIDENT 04: REJECT-ONLY ITEM LEFT ON TABLE",
  QUOTA_MISSED:         "INCIDENT 05: QUOTA MISSED AT 06:00",
  DEFAULT:              "INCIDENT 06: THREE VIOLATIONS LOGGED",
  LIGHTS_OUT:           "INCIDENT 07: LIGHTS OUT",
};
/** Incident report "cause" line per death cause. */
export const INCIDENT_ENTITY = {
  LIGHTS_OUT: "THE PREVIOUS SHIFT",
};

// ---- v1.4: Static screen text (replaces hardcoded strings in index.html) ---------
export const SCREEN_COPY = {
  // v1.5
  clockOut: "CLOCK OUT",
  reduceFlashing: "REDUCE FLASHING",
  docTitle: "SPIN CYCLE — Unit 06",
  practiceBanner: "CLOCK-IN TEST FOLD · NO TIMER · NO THREATS",
  controlsHint: { swipe: "WASD / ARROWS  SWIPE", chain: "L  LAMP CHAIN", latch: "HOLD C  CHUTE LATCH" },
  terminalHeader: "UNIT 06 // NIGHT PROCESSING TERMINAL",
  revision: "BUILD 4 · v1.6",
  selectAssignment: "SELECT ASSIGNMENT",
  modeButton6: { label: "GRAVEYARD", name: "SHIFT" },
  toggles: { sound: "SOUND", visualCues: "VISUAL CUES", colorblind: "COLORBLIND", on: "ON", off: "OFF" },
  graveyardRecord: (n) => `GRAVEYARD RECORD: ${n} ITEMS`,
  careerEarnings: (amt) => `CAREER EARNINGS: ${money(amt)}`,
  clockIn: "CLOCK IN // STATION 06",
  intakeCardHeader: "UNIT #06 // EMPLOYEE INTAKE CARD",
  intakeUnstamped: "UNSTAMPED",
  intakeInstruction: "SIGN / STAMP TO ACCEPT NIGHT SHIFT ASSIGNMENT. REMAIN SEATED AT STATION 06.",
  intakeStampButton: "STAMP INTAKE CARD",
  startSwitch: "FLIP START SWITCH // PLAY",
  changeShift: "CHANGE SHIFT",
  complianceVerified: "COMPLIANCE VERIFIED",
  shiftCleared: (shiftId) => `SHIFT ${shiftId} CLEARED — 06:00 AM // PUNCHED OUT`,
  nextShift: "NEXT SHIFT",
  mainTerminal: "MAIN TERMINAL",
  incidentHeader: "INCIDENT REPORT // UNIT 06",
  terminated: "TERMINATED",
  retryShift: "RETRY SHIFT [INSTANT]",
  crtBoot: "INITIALIZING UNIT 06 CRT...",
};

// ---- v1.6: Career pay unlocks (keyed by WAGES.careerMilestones) ------------
export const CAREER_UNLOCK_COPY = {
  floater: (amount) => ({ text: `MEMO UNLOCKED: ${money(amount)}`, category: "info" }),
  terminalHeader: "PERSONNEL FILE // UNIT 06",
  locked: (amount) => `[ RESTRICTED: CAREER EARNINGS ${money(amount)} ]`,
  memos: {
    100:  { title: "MEMO 01: WELCOME BONUS", body: "YOUR FIRST $100 HAS BEEN ISSUED. DO NOT SPEND IT NEAR THE CHUTE." },
    250:  { title: "MEMO 02: LAMP POLICY", body: "THE LAMP IS NOT FAULTY. REPORTS OF THE LAMP BEING FAULTY WILL BE DOCKED." },
    500:  { title: "MEMO 03: INSPECTION", body: "THE INSPECTOR HAS NO EMPLOYEE NUMBER. DO NOT ASK FOR ONE." },
    1000: { title: "MEMO 04: EMPLOYEE 04", body: "EMPLOYEE 04 EARNED $1,000 IN HIS FIRST WEEK. HIS FINAL PAYCHECK REMAINS UNCLAIMED." },
    2000: { title: "MEMO 05: CLOCKING OUT", body: "THE PREVIOUS SHIFT HAS NOT CLOCKED OUT. NEITHER WILL YOU." },
  },
};
