# Changelog — SPIN CYCLE
Newest first. Full notes per build in patch-notes/.

## Build 4 — v1.6 — 2026-12-22 — tag build-4
- Changed: the Widow can kill; shorter blackout grace, and no grace after a missed flicker (Nora, Marcus).
- Fixed: leftover practice floaters after SKIP WARM-UP; $NaN pay floaters; panel clipping; career pay credited twice; Reduce Flashing gaps; missing final-hour stage-3 warning; early first S1 flicker; pay stub seal over CAREER EARNINGS (Marcus, Nora, Clara).
- Added: shift pay multipliers, Graveyard pay banking, career-earnings lore memos on the boot terminal (Nora, Marcus, Liam).
- Changed: the S1 timer is 4500/650; the `perStepMs` fallback is removed (Nora, Marcus).
- Added: PAY_BANKED and MEMO_UNLOCK cues; Widow stage sounds follow stage length (Liam).
See patch-notes/build-4.md.

## Build 3 — v1.5 — 2026-12-22 — tag build-3
- Fixed: floaters cover the step arrows; wrong keyboard swipe flashes "ok"; C key-up lost while paused; build label wraps on phone (Marcus, Clara).
- Changed: the garment timer is now base plus per-swipe time, and Graveyard starts at S4 pressure (Nora, Marcus).
- Changed: an earlier S1 lamp; Flow Relief adds +1 s to the next garment; the S2 Watcher's first violation is a strike, with a stage-3 warning (Nora, Marcus, Liam).
- Added: REDUCE FLASHING, CLOCK OUT, per-shift progress, a TIMED OUT floater, high-contrast upcoming arrows, the S3 reject tip, and the S5 ending beat (all).
- Changed: the HUD bin reads n/2, and the washer escalates with the shift clock (Nora, Marcus, Liam).
See patch-notes/build-3.md.

## Build 2 — v1.4 "Night Wages" — 2026-12-22 — tag build-2
- Added: shift pay with HUD money, a pay stub and career total; death withholds the shift's pay (Marcus, Nora, Clara, Liam).
- Added: in-shift overtime at 1.5× on S1–S5. Post-quota garments drop unpaid when they time out, and a full bin pauses the chute. Removed: the overflow strike (Marcus, Nora).
- Added: the Lint Widow blackout threat with LIGHTS_OUT death and jumpscare (all).
- Changed: Endless becomes Graveyard Shift; trap tension removed; intake card reads UNIT 06 (Marcus, Nora).
- Added: volume sliders, colorblind cues, 9-slice panels, desktop side fill, S1 early drop (all).
See patch-notes/build-2.md.

## Build 1 — v1.3 "Hands-On" — 2026-12-22 — tag build-1
- Fixed: heavy arrows pointed 90° off (Clara); heavy second swipe window 800 ms, miss resets step (Nora, Marcus).
- Changed: floaters longer, larger, categorized, max 3 stacked (Nora, Clara, Marcus).
- Changed: latch and chain inert until their threat is live, dead click on touch (all).
- Changed: lamp relight is a drag-down pull-chain (all).
- Added: pause menu + auto-pause, keyboard parity, menu UI tick (Marcus, Nora, Clara, Liam).
- Fixed: S4 and S5 tips match the engine (Nora).
See patch-notes/build-1.md.

## Build 0 — v1.2 baseline — 6eb2833
