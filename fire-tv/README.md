# YOwen TV — Amazon Fire TV App

Milestone 001 — Fire TV App Foundation. Native Android/Fire OS 7 app (Java, no
third-party dependencies, small APK) adapting the existing YOwen TV 3.0 network.
Production website on `main` is untouched; all app work lives in `fire-tv/` on
branch `fire-tv/milestone-001`.

- Package: `com.yowenstudios.yowentv`
- Target: Fire TV Stick (3rd Gen), Fire OS 7, 1920x1080, remote-only navigation
- Backend/source of truth: https://americana319avgeekyt.github.io/yowen-tv/
  (`schedule.json`, `hunt-schedule.json`, `ondemand.json`, same-origin MP4 media)
- Channels: 1 YOWEN, 2 HUNT (Hunting Masters only). No other channels.
- Broadcast 3:00 AM-11:30 PM ET; On Demand 11:30 PM-3:00 AM ET with the
  existing bilingual lock screen. Wall-clock join from schedule events
  (bumper -> rating -> Up Next -> program, exactly as broadcast).

Build: `fire-tv/build-apk.sh` (JDK 17 + Android SDK build-tools/platform 34).
Install (debug): enable ADB debugging on the Fire TV, then
`adb connect <fire-tv-ip>:5555 && adb install -r YOwenTV-debug.apk`.
Not published to the Amazon Appstore. No Master Control, no analytics, no secrets.
