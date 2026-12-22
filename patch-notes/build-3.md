# SPIN CYCLE: Build 3 (v1.5, Build 1 tester fixes)
Date: 2026-12-22. Tag: build-3. Base: build-2 (278b4b4).
Merges, in order: b3/nora fff83c1, b3/clara dfddad2, b3/liam b7101e5, b3/marcus 127ac4c (4 commits). No conflicts.
Item numbers refer to the combined Build 1 tester report.

## Fixes by item
- **1. Floaters no longer cover the arrows (Marcus).** Floaters now sit in the upper tabletop, clear of the step arrows, timer, money and badge, at every size. Floater area (x,y,w,h):
  - 1280x800: (12,452,1256,132)
  - 390x844: (12,465,366,120)
  - 320x568: (12,315,296,120)
  - 820x1180: (12,647,796,132)
- **2. Difficulty wall (Nora, Marcus).** The garment timer is now `shift.timer.baseMs` plus `perSwipeMs` times the garment's total swipes, with heavy steps counting 2.
  - Values (base + per swipe, ms): S1 4000+550, S2 3000+550, S3 2400+550, S4 2300+550, S5 1900+520.
  - In Nora's sim, skilled win rates on S3/S4/S5 went from 99/39/0.5% to 98/95/64%.
- **3. Rejects taught late (Nora).** The S3 card has a reject line and the tip "ITEMS MARKED REJECT: SWIPE DOWN OR LEFT WITHIN 2.5S."
- **4. Reduce flashing (Marcus, Clara).** A REDUCE FLASHING toggle is on the boot settings and the pause panel, saved as `spincycle.reduceFlashing.v1`. When on, a steady `ui/alarm_steady_tint` at 25% replaces the alarm and jumpscare strobes, lamp flicker, wrong-swipe flash, CRT glitch bands and the Widow retreat flash.
- **5. Graveyard Shift (Nora, Marcus).** Starts at S4 pressure with the S5 relics. Each ramp cuts the base timer by 100 ms, down to 1000 ms. Sim median for skilled players: 8 items before, 71 now.
- **7. Early S1 threat (Nora, Marcus).** S1 `lampStartAfterMs` drops from 75000 to 30000. The S1 Widow stays on with its 5000 ms blackout grace. A `threats.widowEnabled` switch now exists.
- **8. Flow Relief (Nora, Marcus).** Flow Relief adds `TUNING.flowReliefGarmentMs` (1000 ms) to the next garment's timer and shows "FLOW RELIEF +1S NEXT ITEM". FLOW_RELIEF now carries `garmentBonusMs`.
- **9. S2 Watcher (Marcus, Liam, Nora).**
  - New THREAT sub-event `WATCHER_STAGE3_WARNING {leadMs, t}` fires before stage 3, with a pulsing red border and Liam's WATCHER_PRE_FREEZE cue (glass taps plus a rising whine). Lead time: 1000 ms on S2, 600 ms from S3 on.
  - On S2 only, the first stage-3 violation gives a strike and docks wages instead of killing, then resets the Watcher.
- **10. CLOCK OUT (Marcus, Nora).** Once quota is met on S1–S5, a CLOCK OUT button appears. It discards any half-folded garment unpaid, emits `SHIFT_CLOCKED_OUT {shift, t}` and then SHIFT_CLEARED, and goes to the clear screen.
- **11. Bin label (Nora, Marcus).** `intakeBinCapacity` is 2 and the HUD reads "BIN n/2".
- **12. Keyboard stamp (Marcus).** A wrong keyboard swipe no longer flashes "ok" before "err".
- **13. C key-up (Marcus).** Letting go of C while paused is tracked, and held keys are re-synced on resume.
- **14. Build label (Marcus).** The label stays on one line at 320 and 390 px.
- **15. Readability (Marcus, Clara, Nora).** A timeout strike shows "TIMED OUT". Upcoming steps use the new high-contrast frames `arrow_upcoming_*` and `double_upcoming_*` at full alpha, raising contrast from 1.27:1 to 7.65:1.
- **16. Shift progress (Marcus, Nora).** Each shift saves cleared, best pay, best overtime, fewest violations and best Graveyard level in `spincycle.shiftBest.v1`, and the boot shift buttons show them.
- **S5 ending beat (Nora).** Before "GRAVEYARD SHIFT AVAILABLE." the S5 clear screen now reads "STATION 06 CERTIFIED. / EMPLOYEE 04 NEVER REACHED THIS LINE. / THE PREVIOUS SHIFT HAS NOT CLOCKED OUT." The panel scrolls.
- **Audio (Liam).** The washer now speeds up with the shift clock instead of trap tension. The dead TENSION_CHANGED case is removed.
- **Art (Clara).** `hud-controls-sheet.png` grows to 1280x2168 with 9 new frames; existing pixels are unchanged.
- **Label.** The title now reads "BUILD 3 · v1.5".

## Verification (Owen, on the merged build)
- `node --check` passes on every .js and .mjs file.
- Mechanics tests 19/19 and audio checks pass. All sprite JSON is valid.
- A headless boot-to-shift run shows 0 console errors.
- Dev-side results (Marcus): headless runs at 1280x800, 390x844, 320x568 and 820x1180 with 0 errors.
- Clara: the arrow check passes 20/20.

## Hazel: acceptance (Build 3)
- C1: a wrong swipe's floater never overlaps the step arrows or the timer, at all 4 sizes.
- C2: the timer equals base + per swipe × total swipes, for both a plain and a heavy garment, on S3 and S5.
- C3: the S3 card shows the reject line and tip.
- C4: REDUCE FLASHING persists after a reload, with no strobe or flicker anywhere, including the jumpscare.
- C5: Graveyard starts at S4 timing and its base timer never drops below 1000 ms.
- C6: the first S1 lamp event comes at about 30 s, and the Widow still needs 5 s of grace in S1.
- C7: Flow Relief shows "+1S NEXT ITEM" and the next garment gets the extra time.
- C8: the stage-3 warning plays visually and in audio before every stage 3. The first S2 violation gives a strike, the second kills, and S3+ violations still kill.
- C9: CLOCK OUT appears only after quota, ends the shift with a clear and pay stub, and updates shift progress.
- C10: the HUD reads "BIN n/2". A wrong keyboard swipe shows no "ok" flash. C released while paused is honoured. The label doesn't wrap at 320 or 390. A timeout shows "TIMED OUT". Upcoming arrows use the new frames.
- C11: the S5 clear shows the ending lines.
- Regressions: Build 2 W1–W6 and Build 1 A1–A6 still hold.

## Known issues and open items
- Item 6 (S5 full-garment reset) waits on Ryan's decision; S5 is still FULL_GARMENT.
- CLOCK OUT has no confirm step, so `CLOCK_OUT_COPY.confirm` is unused.
- The Build 2 tester findings (Widow never kills, S1 overtime padding, pay stakes) aren't in this build.
- Not tested on a real touch device. Local only, not on GitHub.
