# SPIN CYCLE: Build 4 (v1.6, Build 2 tester fixes + Hazel Build 2/3 fails)
Date: 2026-12-22. Tag: build-4. Base: build-3 (435933c).
Merges, in order: b4/nora d4dafb4, b4c/clara 276c00c (replaces b4/clara aeb3437), b4/liam 3bc4527, b4/marcus 679ffee (code identical to 6e41a59). No conflicts.
Item numbers refer to the combined Build 2 tester report.

## Tester items (Build 2 report)
- **1. The Widow can now kill (Nora, Marcus).** `blackoutGraceMs` is 2000 in the base, S1 2500, S2 2000, S3 2000, S4 1500 and S5/Graveyard 1500. `baseThreats.widowOnMissedFlicker` is true. A blackout after a missed flicker (a FLICKER that ends with no chain pull or Flow Relief) gets no grace, and STAGE1 and STAGE2 each last `RULES.missedFlickerStageMs` 750. `WIDOW_STAGE` carries `durationMs`. New S1 tip: "SOMETHING MOVES IN THE DARK. RELIGHT FAST."
- **3. Practice floaters (Marcus).** SKIP WARM-UP and the start of the live shift clear leftover practice floaters.
- **4. Pay stakes (Nora, Marcus).** `WAGES.shiftPayMult` is {1: 1.0, 2: 1.1, 3: 1.25, 4: 1.5, 5: 2.0, 6: 1.5} on every PAY_EARNED; strike docks aren't scaled. Graveyard banks pay every `ENDLESS_OVERTIME.bankEveryItems` = 10 items, emitting the new event `PAY_BANKED {amount, level}` with floater "PAY BANKED +$X.XX". The Graveyard death stub shows PAY BANKED, PAY FORFEITED and CAREER EARNINGS (`WAGES_COPY.graveyardStub`).
- **5. Career unlocks (Nora, Marcus).** `WAGES.careerMilestones` [100, 250, 500, 1000, 2000] unlocks lore memos permanently (save key `spincycle.careerMemos.v1`). It emits the event `CAREER_MEMO_UNLOCKED {milestone}` and the floater "MEMO UNLOCKED: $X.XX". The boot terminal gets a "PERSONNEL FILE // UNIT 06" memo list, with locked entries showing "[ RESTRICTED: CAREER EARNINGS $X.XX ]", and the list scrolls at 320. No gameplay unlocks.
- **6. S1 timer (Nora).** The S1 timer changes from 4000/550 to 4500/650. In the sim, novice S1 wins go from 88% to 93.5%, with no timeout losses.
- **2. S1 risk-free overtime.** Not addressed this build; still open.
- **Timer fallback (Marcus).** The `perStepMs` timer fallback is removed.

## Hazel Build 2/3 fails
- **A2, $NaN floaters (Nora, Marcus, Clara).** `money()` passes "$…" strings through, and app.js passes the raw amount. Floaters use Clara's floater-style `fit` rule: phone font 22px, minimum 16px, plate padding 6/5. They're 22px at 390 and 18–21px at 320.
- **W6, panel clipping (Clara, Marcus, Nora).** New corner brackets on ui/briefing_panel, clear_panel and retry_panel. The panel slice is read from ui-panels.json, iPad panel padding is 40px, and the header gap is 4 at 320. The Graveyard briefing reads "SHIFT 6 // GRAVEYARD" / "QUOTA: NONE". The retry header reads `SCREEN_COPY.incidentHeader`.
- **C9 (Marcus).** Career pay is credited once per run on CLOCK OUT or a clear (100 + 18 = 118).
- **C4 (Marcus).** REDUCE FLASHING now holds steady frames for the lamp (lamp_flicker; blackout stays lamp_off), the pull-chain hint_1 and *_lit frames, the chute rattle, crawler, latch alert, final-hour clock, overtime badge, paused-full and the Widow stage frames. The slow fade pulses are unchanged.
- **C8 (Marcus).** The final-hour forced Watcher stage 3 (about 5:15 AM) goes through `WATCHER_STAGE3_WARNING` and its lead.
- **C6 (Marcus).** The idle timer runs from shift start, so the first S1 flicker comes at about 30 s, with lampStartAfterMs at 30000.
- **Pay stub seal (Clara).** The seal moved 10 source px down in sprites/wages-sheet.png (frame wages/pay_stub_card). It no longer covers the CAREER EARNINGS digits.

## Audio (Liam)
- New PAY_BANKED cue (cash-drawer slide then ka-ching, UI bus).
- New MEMO_UNLOCK cue (teleprinter then carriage bell, UI bus).
- Each WIDOW_STAGE now cuts the previous stage's sound, and its length follows `durationMs` (fallback 1500, clamped 400–3000).

## Label
- The title now reads "BUILD 4 · v1.6".

## Verification (Owen, on the merged build)
- `node --check` passes on all 24 .js and .mjs files.
- Mechanics tests 31/31 and audio checks 17/17. All 15 sprite JSON files parse. Clara's arrow check passes 20/20.
- No whole-word "NaN" in js/, index.html, styles.css or sprites/.
- C6: S1 `lampStartAfterMs` is 30000, and the first S1 LAMP_FLICKER lands at 30000 ms for seeds 1–20.
- Headless boot-to-shift runs at 430x900, 390x844, 320x568, 820x1180 and 1280x800 show 0 console errors.

## Hazel: acceptance (Build 4)
- D1 (item 1, Widow grace): check `blackoutGraceMs` in js/mechanics/shiftConfig.js: base 2000, S1 2500, S2 2000, S3 2000, S4 1500, S5 1500, Graveyard 1500. In play, a blackout you don't relight shows the Widow and kills after grace + stages.
- D2 (item 1, missed flicker): let an S1–S5 FLICKER expire with no chain pull and no Flow Relief. The blackout gets no grace: STAGE1 starts at once and STAGE1/STAGE2 last about 750 ms each (`RULES.missedFlickerStageMs`), with `widowOnMissedFlicker` true. A flicker answered by a chain pull gives no blackout. Each `WIDOW_STAGE` event carries `durationMs`.
- D3 (item 1, tip): the S1 briefing shows "SOMETHING MOVES IN THE DARK. RELIGHT FAST."
- D4 (item 3): start the warm-up, make some practice floaters, then press SKIP WARM-UP. No practice floaters remain. Repeat by letting the warm-up run into the live shift: none remain at shift start.
- D5 (item 4, shift multiplier): on each shift, a paid fold's PAY_EARNED is scaled by `WAGES.shiftPayMult` {1: 1.0, 2: 1.1, 3: 1.25, 4: 1.5, 5: 2.0, 6: 1.5}. A perfect S1 still nets $18.00. Strike docks are the same size as before (not scaled).
- D6 (item 4, Graveyard banking): in Graveyard, every 10 cleared items emits `PAY_BANKED {amount, level}`, shows "PAY BANKED +$X.XX" and plays the PAY_BANKED cue.
- D7 (item 4, Graveyard death stub): die in Graveyard after at least one bank. The stub shows PAY BANKED, PAY FORFEITED and CAREER EARNINGS with correct amounts (no NaN).
- D8 (item 5, memos): raise career earnings past 100, 250, 500, 1000 and 2000. Each crossing emits `CAREER_MEMO_UNLOCKED {milestone}`, shows "MEMO UNLOCKED: $X.XX" and plays the MEMO_UNLOCK cue. Unlocked memos stay unlocked after a reload (save key `spincycle.careerMemos.v1`).
- D9 (item 5, memo list): the boot terminal shows "PERSONNEL FILE // UNIT 06". Locked entries read "[ RESTRICTED: CAREER EARNINGS $X.XX ]". At 320 the list may run below the fold but scrolls. No gameplay changes come with the memos.
- D10 (item 6): S1 `timer` is baseMs 4500, perSwipeMs 650 in shiftConfig.js.
- D11 (timer fallback): `perStepMs` no longer appears in js/.
- D12 (A2): no floater shows "$NaN" on paid folds, hazard pay, strike docks, PAY BANKED or MEMO UNLOCKED, at 390 and 320. Long floaters stay on one line inside the anchor rect: 22px at 390, 18–21px at 320.
- D13 (W6): briefing, clear and retry panels show the slim corner brackets with no clipping at 1280x800, 820x1180, 390x844 and 320x568. S1–S6 briefing headers stay on one line at 320 and 390. The Graveyard briefing reads "SHIFT 6 // GRAVEYARD" and "QUOTA: NONE". The retry header reads `SCREEN_COPY.incidentHeader`.
- D14 (C9 re-check): with career pay at 100, clear a perfect S1 (18) by a normal clear: career shows 118, not more. Repeat ending the shift with CLOCK OUT: career shows 118. Credit happens once per run.
- D15 (C4 re-check): turn REDUCE FLASHING on. These hold one steady frame: lamp_flicker (blackout stays lamp_off), pull-chain hint_1 and *_lit frames, chute rattle, crawler, latch alert, final-hour clock, overtime badge, paused-full and the Widow stage frames. It still persists after a reload, and there is no strobe in the alarm or jumpscare.
- D16 (C8 re-check): reach the final hour (about 5:15 AM). The forced Watcher stage 3 is preceded by `WATCHER_STAGE3_WARNING`, the pulsing red border and the pre-freeze audio cue, after its lead.
- D17 (C6 re-check): on S1, the first lamp flicker comes at about 30 s (not 14–22 s), and never before `lampStartAfterMs` 30000.
- D18 (pay stub seal): on the clear panel, the red seal on the pay stub no longer touches the CAREER EARNINGS digits, at 1280x800, 820x1180, 390x844 and 320x568.
- D19 (Graveyard death stub art): die in Graveyard and check the death stub on the retry screen, which uses the same wages/pay_stub_card art. The seal must not cover the CAREER EARNINGS digits.
- D20 (audio): PAY_BANKED and MEMO_UNLOCK cues play on the UI bus. Each WIDOW_STAGE cuts the previous stage's sound, and stage sounds last as long as `durationMs` (750 ms after a missed flicker).
- D21 (label): the boot terminal reads "BUILD 4 · v1.6" on one line at 320 and 390.
- Regressions: C1–C11, W1–W6 and A1–A6 still hold (including the Build 3 C6 expectation of the first S1 lamp event at about 30 s, as updated by D17).

## Known issues and open items
- Item 2 (S1 risk-free overtime) is still open.
- The Build 3 tester findings (Graveyard overshoot, S5 cliff, S3 novice wall, Ethan's overtime-drop dock) aren't in this build.
- CLOCK OUT has no confirm step, so `CLOCK_OUT_COPY.confirm` is unused.
- Not tested on a real touch device. Local only, not on GitHub.
- At 320, the memo list and the Graveyard death stub are partly below the fold; both scroll.
- Correction to the Build 3 note: Ryan has decided item 6 (S5 keeps the full-garment reset, current timer, no extra headroom).
