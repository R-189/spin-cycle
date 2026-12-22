# SPIN CYCLE: Build 2 (v1.4 "Night Wages")
Date: 2026-12-22. Tag: build-2. Base: build-1 (8e846b9).
Merges, in order: b2/nora ea2b985, b2/clara 62d66f4, b2/liam 7f0d80e (integration b39f12b); b2/nora e5ac5f6; b2/marcus 5f328a7 (43e4520, 5f328a7); b2/nora e4a7496.
Rulings applied (Ryan, via Henry): a chain pull still advances the Watcher by 1; relighting is allowed during Watcher stage 3; the intake card reads UNIT 06 and EMP. 04 is the previous worker; all backlog items are in.

## 1. Salary (Marcus, Nora, Clara, Liam)
- Pay ledger with base, overtime, hazard, deductions and net, driven by WAGES. Net never goes below netFloor.
- Events: PAY_EARNED {amount, reason FOLD|HEAVY|HAZARD|OVERTIME}, where amount is final; PAY_DOCKED {amount, reason STRIKE}.
- HUD money total uses Clara's 16x24 digits with a 14 px advance, green normally and red on a dock. Scale is x1 on phones and x2 on iPad. Rects:
  - 390x844: money (8,408,100,24), badge (112,396,192,48)
  - 320x568: money (8,271,100,24), badge (112,259,192,48)
  - 820x1180: money (20,562,200,48), badge (228,538,384,96)
- The overtime badge reads WAGES_COPY.overtimeBadge, "OVERTIME 1.5×". The QUOTA_MET floater keeps the full "QUOTA MET — OVERTIME 1.5×".
- The clear screen shows a pay stub card with base, overtime, hazard, deductions, net and career, and plays the tally audio.
- Career total is saved in localStorage under spincycle.careerPay.v1.
- Death forfeits the shift's pay: WAGES WITHHELD stamp, the withheld line, the withheld audio, and $0 added to career.
- Pay floaters are merged into the fold floater (GARMENT_FOLDED_PAID, GARMENT_REJECTED_PAID, STRIKE_DOCKED). Floater eviction respects priority (info < warning < critical).

## 2. Overtime, S1–S5 (Marcus, Nora)
- When quota is met, OVERTIME_STARTED fires along with the QUOTA_MET floater and the badge. deliveredCap no longer gates spawns, and TUNING.postQuotaThreatScale is applied.
- After quota, a garment's timer starts on its first swipe.
- A started garment that times out emits GARMENT_DROPPED: dropped overlay, no pay, no strike.
- A garment mid-fold at 6:00 AM is discarded unpaid.
- A full bin pauses the chute and shows the chute/paused_full indicator. The overflow strike is removed.

## 3. Graveyard Shift (Marcus, Nora)
- Endless is renamed Graveyard Shift and has no overtime. Ramp level-ups show the GRAVEYARD_LEVEL floater and emit GRAVEYARD_LEVEL {level}.

## 4. Lint Widow (Marcus, Clara, Liam, Nora)
- New states: IDLE, then BLACKOUT_GRACE (threats.blackoutGraceMs), then STAGE1 and STAGE2 (each blackoutStageMs), then ATTACK.
- Events: WIDOW_STAGE {stage}, WIDOW_RETREAT {fromStage} (only after grace), WIDOW_JUMPSCARE. Death emits DEATH {cause LIGHTS_OUT} with INCIDENT 07 and THE PREVIOUS SHIFT.
- ATTACK is gated against Watcher stage 3 and Crawler CRITICAL, with a 2000 ms buffer on S1–S4 and 1000 ms on S5 and Graveyard. While blocked, the Widow holds at STAGE2.
- A relight at any stage resets the Widow and still advances the Watcher by 1. Relighting is allowed during Watcher stage 3.
- Widow sprites draw above overlay_blackout_85. A right-edge TENDRIL colorblind cue is added.
- Jumpscares use portrait 192x416 cover scaling. LIGHTS_OUT uses frames lights_out/0..4.

## 5. Backlog (all)
- S1 early drop: when the table and bin are both empty, the next garment arrives after TUNING.emptyTableDropMs.
- Trap tension is removed, along with the TENSION_CHANGED event. Removed keys: RULES.maxTrapTension, RULES.wrongSwipeTensionPct, TUNING.wrongSwipePenaltyMode, TUNING.flowReliefTensionCoolPct, TUNING.overflowTrapTensionThreshold.
- Incident codes come from INCIDENT_CODES and screen text from SCREEN_COPY. The intake card reads UNIT 06.
- New sheets: widow, wages, backlog_ui, desktop_side_fill. Art added: 9-slice briefing, clear and retry panels; integer timecard; start switch; colorblind cb_cue overlays; desktop sidebar fill.
- Audio: audio.setShift(n) runs before SHIFT_ACTIVE. The pause menu has four saved volume sliders: Master, Ambience, SFX, Threats.
- New test harness: tests/mechanics/run.mjs.
- The title label reads "BUILD 2 · v1.4" (SCREEN_COPY.revision).

## Verification (Owen, on the cut)
- node --check passes on every .js and .mjs file.
- tests/mechanics passes 12/12; the audio cue-overlap test passes.
- A headless boot-to-shift run shows 0 console errors.
- No reads of the removed trap-tension keys are left.
- Dev-side results (Marcus): arrow check 20/20; headless runs at 390x844, 320x568 and 820x1180 with 0 errors; HUD rects match.

## Hazel: acceptance (Build 2)
- W1: a perfect S1 (15 folds) nets $18.00 on the pay stub, and career pay goes up by the same amount.
- W2: overtime starts once at quota, with the badge and floater. Post-quota timers wait for the first swipe. A timeout drops the garment unpaid with no strike. A full bin pauses the chute, and the overflow strike never fires.
- W3: Lint Widow goes from blackout to grace, stage 1, stage 2, then LIGHTS_OUT death. A relight resets it. It never attacks within the buffer of Watcher stage 3 or Crawler CRITICAL.
- W4: death shows WAGES WITHHELD and adds $0 to career.
- W5: Graveyard Shift has no overtime and shows level-up floaters.
- W6: backlog. Intake reads UNIT 06. The four volume sliders persist after a reload. The S1 early drop works. Colorblind cues appear. Panels are 9-sliced.
- Regressions: Build 1 items A1–A6 still hold.

## Known issues
- Not tested on a real touch device.
- js/audio/eventRouter.js still has a TENSION_CHANGED case. It is dead code because the event is no longer emitted (Liam).
- Not on GitHub: no write access to RafyTaf/spin-cycle. Build is local only.
