# SPIN CYCLE — Build 1 (v1.3 "Hands-On")
Tag: build-1 · Base: 6eb2833 (Build 0, v1.2) · Date: 2026-12-22 (ET)
Merged: dev/nora dce711f, dev/liam 23945c3, dev/clara fcf672d, dev/marcus 32101cf
On-screen label: "BUILD 1 · v1.3" (title CRT). Clear localStorage `spin_cycle_*` before testing.

## A. Heavy arrow mismatch
- [Clara] 20 double_* frames in hud-controls-sheet.png rotated 90° CCW, all 5 states; now match arrow_* orientation.
- [Nora] TUNING.heavyMaxGapMs Infinity -> 800; heavyWindowMiss IGNORE -> RESET_STEP.
- [Marcus] Missed heavy window resets current step only (no penalty). tools/check-arrow-frames.mjs (20/20 pass).
## B. Pop-up messages
- [Nora] TUNING.floaterLifeMs {info 1600, warning 2200, critical 2600}; FLOATER_COPY with categories; "FINAL WARNING", "FLOW RELIEF +8S".
- [Clara] sprites/floater-style.json: 24px phone / 28px iPad, 70% plate, outline, category colours.
- [Marcus] Floaters read FLOATER_COPY + lifetime by category; full opacity 70% then fade; max 3 stacked, oldest dropped.
## C. Controls inert until needed
- [Marcus] Latch/chain gated DISABLED/IDLE/LIVE incl. C and L keys; inert touch emits LATCH_IGNORED / PULL_CHAIN_IGNORED, no strike. Hold-trap fix: latch held before Crawler goes live arms immediately.
- [Clara] chute_latch/disabled, active_alert, active_alert_pulse; pull_chain/inert.
- [Nora] CONTROL_CAPTIONS; S4 tip "SWIPE DOWN OR LEFT TO REJECT WITHIN 2.5S."
- [Liam] DEAD_CLICK (-12 dB vs UI tick) on both IGNORED events.
## D. Lamp pull-chain
- [Marcus] Drag-down chain replaces tap; fires at 50% of maxPull (40 src px); early release springs back; one pull per gesture; never a fold swipe; L stays instant. Events CHAIN_DRAG_PROGRESS {progress}, CHAIN_PULL_THRESHOLD, CHAIN_PULL_CANCELLED. Duplicate chain icon removed.
- [Clara] pull_chain rest/mid/past lit+unlit, hint_0..2, snap.
- [Nora] TUNING.chainPullThreshold 0.5; S1 tip "DRAG THE TOP-RIGHT CHAIN DOWN TO RELIGHT THE LAMP."; label "PULL DOWN"; "[BLACKOUT — PULL CHAIN DOWN]".
- [Liam] CHAIN_RATTLE by progress, CHAIN_RATCHET + haptic at threshold, CHAIN_SPRINGBACK on cancel.
## E. Also
- [Nora] S5 tip "3 CLEAN FOLDS IN A ROW TRIGGER FLOW RELIEF."; S4/S5 tip numbers read from RULES; PAUSE_COPY.
- [Marcus] Keyboard parity (arrows/WASD through touch buffer + post-fold lock). Pause menu (II, P, Esc) + auto-pause on visibilitychange/blur; Resume / Restart Shift / Exit to Title; GAME_PAUSED / GAME_RESUMED.
- [Clara] ui/pause_panel 9-slice.
- [Liam] Buses duck 24 dB on GAME_PAUSED; new UI_TICK for menu buttons.

## Hazel fix list
A1–A6 from the v1.3 blueprint.
## Known issues
- Not tested on a real touch device.
- Chain drag must start on the upper chain; fully-extended knob is outside the hit box.
- RELIGHTING shows unlit frame on its off beat (spec says rest_lit). Minor.
## Regression focus
Watcher stage 3, Flow Relief, quota + 6:00 AM end, Endless.
