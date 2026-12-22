/**
 * SPIN CYCLE — Shift balance configuration (Shifts 1–5 + Endless Overtime).
 *
 * Synced to Derek's Master Spec v1.1:
 *  - Full clock to 6:00 AM (2:30–3:30 real time); quota must be met by 6:00 AM.
 *  - Watcher & Chute Crawler mutually exclusive on ALL shifts (2.0 s buffer S1–4, 1.0 s buffer S5).
 *  - Narrative Relics (HOSPITAL_GOWN, BLOOD_SPECKLED_APRON) & CONTAMINATED_RAG are reject-only
 *    and excluded from folding quota.
 *  - Watcher Stage 3 pauses active garment timer (0% speed) + 0.5 s post-inspection grace.
 *  - Wrong-swipe penalty: -0.8 s off active garment timer only (no separate Trap Tension bar for v1).
 *  - Queue-gated intake chute (<2 waiting in bin + shift delivery cap); Shift 5 timer locked to 3.5 s.
 */

                                                         
export const DIRECTIONS                       = ["UP", "LEFT", "RIGHT", "DOWN"];

                         
                  
                      
                        
                      
                   
                          
                           
                       

export const REJECT_ONLY_TYPES                         = [
  "CONTAMINATED_RAG",
  "HOSPITAL_GOWN",
  "BLOOD_SPECKLED_APRON",
  "TORN_SECURITY_UNIFORM",
];

                                                              

                               
                        
                        
                                                                                   
                           
                            
                            
                              
                            
                           
                           
 

                                    
                                                                                 
                      
                                                                             
                        
                                                                                                   
                             
 

                              
             
               
                                                                             
                
                                                                                     
                          
                                                                                                
                       
                       
                       
                         
                          
                                   
                       
                          
                          
                               
                                      
                                                                                    
                                     
                        
              
                              
                                
                              
                                
                               
    
 

// ---- Global constants (Master Spec v1.1) --------------------------------------

export const RULES = {
  /** v1.5: Intake bin capacity = real queue cap (chute pauses when full; HUD shows BIN x/cap). */
  intakeBinCapacity: 2,
  /** Queue-gated chute threshold: autonomous drops only when <2 waiting in bin. */
  intakeHoldThreshold: 2,
  strikesToDeath: 3,
  /** Wrong swipe garment-timer deduction (-0.8 s). */
  wrongSwipeTimerPenaltyMs: 800,
  /** Wrong swipes on one garment that equal +1 Strike. */
  wrongSwipesPerStrike: 3,
  /** Reject-only garment (Contaminated / Narrative Relic) reject window. */
  contaminatedRejectWindowMs: 2500,
  /** Flow Relief: consecutive clean folds to trigger lamp stabilization & chute pause (v1.2). */
  flowReliefStreak: 3,
  /** Flow Relief lamp blackout delay (v1.2: +8.0 s, stacks once per cycle). */
  flowReliefLampDelayMs: 8000,
  /** Minimum time remaining before 6:00 AM to start a guaranteed final-hour threat check (v1.2). */
  finalHourMinRemainingMs: 4500,
  /** Flow Relief chute pause. */
  flowReliefChutePauseMs: 1500,
  /** Lamp FLICKER warning duration. */
  lampFlickerMs: 2000,
  /** Lamp relight (flicker-on) duration after Pull-Chain. */
  lampRelightMs: 600,
  /** Watcher stage 3 (Red Inspection Bulb) duration range. */
  watcherStage3MinMs: 2500,
  watcherStage3MaxMs: 3500,
  /** v1.1: Garment timer pauses (0% speed) during Watcher Stage 3. */
  watcherInspectionTimerScale: 0,
  /** v1.1: Post-inspection timer grace after Red Bulb clears (+0.5 s). */
  watcherPostInspectionGraceMs: 500,
  /** Chute Crawler warning (scrape + rattle). */
  crawlerWarningMs: 3000,
  /** Chute Crawler critical window (eyes/claws). */
  crawlerCriticalMs: 2500,
  /** Chute Latch hold needed to repel the Crawler. */
  latchHoldMs: 1200,
  /** v1.1: Mutual exclusion buffer on Shifts 1–4 between Watcher Stage 3 and Crawler critical. */
  threatMutualExclusionBufferMs: 2000,
  /** v1.1: Mutual exclusion buffer on Shift 5 (and Endless) between Watcher Stage 3 and Crawler critical. */
  shift5MutualExclusionBufferMs: 1000,
  /** Alias for compatibility. */
  shift5StaggerGraceMs: 1000,
  /** v1.4: Lint Widow approach stage length (STAGE1, STAGE2), each. */
  blackoutStageMs: 1500,
  /** v1.6: Stage length (STAGE1, STAGE2) on a blackout that follows a MISSED flicker (engine: Marcus). */
  missedFlickerStageMs: 750,
}         ;

export const TUNING = {
  foldAnimMs: 120,
  heavyMinGapMs: 0,
  /** v1.3: Heavy (double-chevron) second swipe must land within 800 ms of the first. */
  heavyMaxGapMs: 800,
  /** v1.3: Missed heavy window resets the step's swipe count to 0, no penalty (engine branch: Marcus). */
  heavyWindowMiss: "RESET_STEP"                      ,
  /** v1.1: Any touch/swipe on Swipe Pad during Watcher Stage 3 = instant Watcher Jumpscare. */
  watcherSwipeDuringStage3: "INSTANT_FAIL"                                   ,
  contaminatedTimeoutStrike: true,
  /** v1.1: Reject-only items (Contaminated & Narrative Relics) are excluded from folding quota. */
  contaminatedRejectCountsForQuota: false,
  nextGarmentDelayMs: 0,
  shiftClockStartHour: 0,
  shiftClockEndHour: 6,
  /** v1.3: Floater lifetime per category (ms). Full opacity first 70%, fade last 30%. */
  floaterLifeMs: { info: 1600, warning: 2200, critical: 2600 },
  /** v1.3: Lamp chain fires when drag passes this fraction of maxPull. */
  chainPullThreshold: 0.5,
  /** v1.4: Multiplies lamp/Watcher/Crawler idle ranges after quota is met (1.0 = off; 0.9 held for playtest). */
  postQuotaThreatScale: 1.0,
  /** v1.4: When table AND bin are empty, the next chute drop comes after at most this delay (fixes S1 dead time). */
  emptyTableDropMs: 700,
  /** v1.5: Flow Relief adds this to the NEXT garment's timer. */
  flowReliefGarmentMs: 1000,
}

// ---- v1.4: Night Wages ----------------------------------------------------
export const WAGES = {
  foldPay: 1.2,
  heavyBonus: 0.4,
  hazardPay: 0.5,
  strikeDock: 5,
  /** In-shift overtime (story shifts 1–5, after quota): pay multiplier. */
  overtimeMult: 1.5,
  /** Shift net pay never goes below this. */
  netFloor: 0,
  /** v1.6: Pay multiplier per shift id (6 = Graveyard), applied to every PAY_EARNED (engine: Marcus). */
  shiftPayMult: { 1: 1.0, 2: 1.1, 3: 1.25, 4: 1.5, 5: 2.0, 6: 1.5 },
  /** v1.6: Career-pay milestones; crossing one unlocks the matching CAREER_UNLOCK_COPY memo (engine: Marcus). */
  careerMilestones: [100, 250, 500, 1000, 2000],
}         ;

const baseThreats               = {
  lampIdleMinMs: 9000,
  lampIdleMaxMs: 16000,
  lampStartAfterMs: 0,
  /** v1.6: Silent grace after BLACKOUT before the Lint Widow's STAGE1 (was 4000). */
  blackoutGraceMs: 2000,
  /** v1.6: Blackout after a missed flicker gets no Widow grace; stages use RULES.missedFlickerStageMs (engine: Marcus). */
  widowOnMissedFlicker: true,
  watcherStageMinMs: 4000,
  watcherStageMaxMs: 8000,
  watcherStage3Chance: 0.5,
  watcherCooldownMs: 6000,
  crawlerIdleMinMs: 10000,
  crawlerIdleMaxMs: 18000,
  /** v1.5: Lint Widow active (S1 keeps it on; S1 blackoutGraceMs 2500). */
  widowEnabled: true,
  /** v1.5: Stage 3 swipe = strike instead of death on the first violation (S2 only). */
  watcherFirstViolationStrike: false,
  /** v1.5: WATCHER_STAGE3_WARNING lead before Red Bulb. */
  watcherStage3LeadMs: 600,
};

export const SHIFTS                         = [
  {
    id: 1,
    name: "Shift 1",
    quota: 15,
    shiftDurationMs: 150000, // 2:30
    deliveredCap: 18, // 15 + 3 spares
    seqLengthMin: 3,
    seqLengthMax: 4,
    garmentTimerMs: 6000, // fallback only
    timer: { baseMs: 4500, perSwipeMs: 650 }, // v1.6 (was 4000/550); v1.5: timer = baseMs + perSwipeMs x total swipesRequired (heavy step = 2)
    chuteIntervalMs: 5500,
    wrongSwipeReset: "CURRENT_STEP",
    lampEnabled: true,
    watcherEnabled: false,
    crawlerEnabled: false,
    modifiers: { heavyChance: 0, reverseChance: 0, contaminatedChance: 0 },
    garmentPool: ["GRIMY_TSHIRT", "INDUSTRIAL_TOWEL"],
    rejectPool: [],
    threats: { ...baseThreats, lampIdleMinMs: 14000, lampIdleMaxMs: 22000, lampStartAfterMs: 30000, blackoutGraceMs: 2500 },
  },
  {
    id: 2,
    name: "Shift 2",
    quota: 20,
    shiftDurationMs: 165000, // 2:45
    deliveredCap: 23, // 20 + 3 spares
    seqLengthMin: 4,
    seqLengthMax: 4,
    garmentTimerMs: 5200, // fallback only
    timer: { baseMs: 3000, perSwipeMs: 550 }, // v1.5: timer = baseMs + perSwipeMs x total swipesRequired (heavy step = 2)
    chuteIntervalMs: 4900,
    wrongSwipeReset: "CURRENT_STEP",
    lampEnabled: true,
    watcherEnabled: true,
    crawlerEnabled: false,
    modifiers: { heavyChance: 0, reverseChance: 0, contaminatedChance: 0 },
    garmentPool: ["GRIMY_TSHIRT", "INDUSTRIAL_TOWEL", "STAINED_WORK_SHIRT"],
    rejectPool: [],
    threats: { ...baseThreats, blackoutGraceMs: 2000, watcherFirstViolationStrike: true, watcherStage3LeadMs: 1000 },
  },
  {
    id: 3,
    name: "Shift 3",
    quota: 24,
    shiftDurationMs: 180000, // 3:00
    deliveredCap: 27, // 24 + 3 spares
    seqLengthMin: 4,
    seqLengthMax: 5,
    garmentTimerMs: 4600, // fallback only
    timer: { baseMs: 2400, perSwipeMs: 550 }, // v1.5: timer = baseMs + perSwipeMs x total swipesRequired (heavy step = 2)
    chuteIntervalMs: 4300,
    wrongSwipeReset: "CURRENT_STEP",
    lampEnabled: true,
    watcherEnabled: true,
    crawlerEnabled: true,
    modifiers: { heavyChance: 0.2, reverseChance: 0, contaminatedChance: 0.1 }, // first Narrative Relics
    garmentPool: ["INDUSTRIAL_TOWEL", "STAINED_WORK_SHIRT", "HEAVY_WORK_PANTS"],
    rejectPool: ["HOSPITAL_GOWN"],
    threats: { ...baseThreats, crawlerIdleMinMs: 12000, crawlerIdleMaxMs: 20000, blackoutGraceMs: 2000 },
  },
  {
    id: 4,
    name: "Shift 4",
    quota: 28,
    shiftDurationMs: 195000, // 3:15
    deliveredCap: 32, // 28 + 4 spares
    seqLengthMin: 5,
    seqLengthMax: 5,
    garmentTimerMs: 4000, // fallback only
    timer: { baseMs: 2300, perSwipeMs: 550 }, // v1.5: timer = baseMs + perSwipeMs x total swipesRequired (heavy step = 2)
    chuteIntervalMs: 3600,
    wrongSwipeReset: "CURRENT_STEP", // v1.4: FULL_GARMENT is S5-only
    lampEnabled: true,
    watcherEnabled: true,
    crawlerEnabled: true,
    modifiers: { heavyChance: 0.25, reverseChance: 0.2, contaminatedChance: 0.15 },
    garmentPool: ["STAINED_WORK_SHIRT", "HEAVY_WORK_PANTS", "LAB_COAT"],
    rejectPool: ["CONTAMINATED_RAG", "HOSPITAL_GOWN"],
    threats: { ...baseThreats, lampIdleMinMs: 7000, lampIdleMaxMs: 13000, crawlerIdleMinMs: 9000, crawlerIdleMaxMs: 15000, blackoutGraceMs: 1500 },
  },
  {
    id: 5,
    name: "Shift 5 (Final)",
    quota: 35,
    shiftDurationMs: 210000, // 3:30
    deliveredCap: 39, // 35 + 4 spares
    seqLengthMin: 5,
    seqLengthMax: 6,
    garmentTimerMs: 3500, // fallback only
    timer: { baseMs: 1900, perSwipeMs: 520 }, // v1.5: timer = baseMs + perSwipeMs x total swipesRequired (heavy step = 2)
    chuteIntervalMs: 3000,
    wrongSwipeReset: "FULL_GARMENT",
    lampEnabled: true,
    watcherEnabled: true,
    crawlerEnabled: true,
    modifiers: { heavyChance: 0.3, reverseChance: 0.25, contaminatedChance: 0.18 },
    garmentPool: ["STAINED_WORK_SHIRT", "HEAVY_WORK_PANTS", "LAB_COAT"],
    rejectPool: ["CONTAMINATED_RAG", "HOSPITAL_GOWN", "BLOOD_SPECKLED_APRON", "TORN_SECURITY_UNIFORM"],
    threats: {
      ...baseThreats,
      lampIdleMinMs: 5000,
      lampIdleMaxMs: 9000,
      watcherStageMinMs: 2800,
      watcherStageMaxMs: 5500,
      watcherStage3Chance: 0.65,
      crawlerIdleMinMs: 6500,
      crawlerIdleMaxMs: 11000,
      blackoutGraceMs: 1500,
    },
  },
];

export const ENDLESS_OVERTIME              = {
  // v1.5: Graveyard starts at Shift 4 pressure (S5 relics kept) and ramps from there.
  ...SHIFTS[3],
  rejectPool: SHIFTS[4].rejectPool,
  id: 6,
  name: "Endless Overtime",
  quota: Number.POSITIVE_INFINITY,
  shiftDurationMs: Number.POSITIVE_INFINITY,
  deliveredCap: Number.POSITIVE_INFINITY,
  /** v1.6: Bank Graveyard pay to career every N cleared items; a death loses only pay since the last bank (engine: Marcus). */
  bankEveryItems: 10,
  overtime: {
    rampEveryGarments: 10,
    /** v1.5: each ramp cuts timer.baseMs by this, down to minGarmentTimerBaseMs. */
    timerDecayPerRampMs: 100,
    minGarmentTimerBaseMs: 1000,
    minGarmentTimerMs: 3000,
    chuteDecayPerRampMs: 100,
    minChuteIntervalMs: 2400,
  },
};

export function getShiftConfig(shiftId        )              {
  if (shiftId === 6) return ENDLESS_OVERTIME;
  const s = SHIFTS.find((c) => c.id === shiftId);
  if (!s) throw new Error(`Unknown shift id ${shiftId}`);
  return s;
}

export function isRejectOnlyType(t             )          {
  return REJECT_ONLY_TYPES.includes(t);
}

export function opposite(d           )            {
  switch (d) {
    case "UP": return "DOWN";
    case "DOWN": return "UP";
    case "LEFT": return "RIGHT";
    case "RIGHT": return "LEFT";
  }
}

export function createRng(seed        )               {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
