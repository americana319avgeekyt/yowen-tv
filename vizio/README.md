# YOwen TV — Vizio SmartCast

Milestone 001 foundation, version 0.1.1. Hosted HTML5 app that mirrors the
YOwen TV website (left rail, info header, pills, two-channel guide grid,
cards, footer — exact site palette) in a 1920×1080 10-foot TV layout.

## How SmartCast differs from Fire TV
- No APK/package and no consumer sideloading: SmartCast apps are hosted web
  apps (Chromium runtime) loaded from a registered HTTPS URL.
- Distribution/onboarding is partner-gated (VIZIO Preferred Developer
  Program, assigned App Integration Manager, pre-prod + prod URL
  registration, certification). Nothing here is published to VIZIO.
- Runtime floor targeted: Chrome 72 (older firmware) to 108 (newest).
- The TV serves `vizio-companion-lib.js` from localhost; the app includes it
  guarded and runs without it in a desktop browser.

## How it updates
Schedule, guide, logos, lock image and media stream live from
https://americana319avgeekyt.github.io/yowen-tv/ on every launch, so the
nightly broadcast update reaches the TV with no app update. Only app-code
changes need a new hosted deploy.

## Broadcast rules preserved
1 YOWEN / 2 HUNT only (Hunting Masters never on Main), wall-clock join,
bumper → rating → Up Next → program order from the real schedule events,
3:00 AM–11:30 PM ET broadcast, On Demand 11:30 PM–3:00 AM ET with the exact
bilingual lock image, no Master Control, no analytics/secrets.

## Test
- Desktop: serve this folder (`python3 -m http.server`) and open index.html;
  arrow keys / Enter / Back / Play-Pause are handled.
- Physical Vizio: requires VIZIO developer whitelisting / dev mode or the
  partner program; not yet verified on hardware.

## v0.1.1 fixes
- Focus no longer resets on the 60-second clock/guide refresh (stable focus
  identity restored after re-render; rail and card focus survive).
- Autoplay: unmuted attempt, muted fallback so the picture moves, then a
  focused "Press OK for sound" overlay; watchdog never fights a user pause.
- On Demand actually plays: shows -> episodes -> video, multi-part episodes
  auto-advance, Back steps episodes -> shows -> home; lock window unchanged.
