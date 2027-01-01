#!/bin/bash
# Manual build (no Gradle): javac + d8 + aapt2 + zipalign + apksigner.
set -euo pipefail
cd "$(dirname "$0")"
SDK="${ANDROID_SDK_ROOT:-$HOME/workspace/android-sdk}"
BT="$SDK/build-tools/34.0.0"; PLAT="$SDK/platforms/android-34/android.jar"
OUT=build; rm -rf "$OUT"; mkdir -p "$OUT/classes" "$OUT/dex"
"$BT/aapt2" compile --dir app/src/main/res -o "$OUT/res.zip"
"$BT/aapt2" link -o "$OUT/unsigned.apk" -I "$PLAT" --manifest app/src/main/AndroidManifest.xml "$OUT/res.zip" --java "$OUT/gen" --min-sdk-version 24 --target-sdk-version 34
javac -encoding UTF-8 -source 11 -target 11 -classpath "$PLAT" -d "$OUT/classes" $(find app/src/main/java "$OUT/gen" -name '*.java')
"$BT/d8" --lib "$PLAT" --min-api 24 --output "$OUT/dex" $(find "$OUT/classes" -name '*.class')
cd "$OUT" && zip -q unsigned.apk -j dex/classes.dex && cd ..
"$BT/zipalign" -f 4 "$OUT/unsigned.apk" "$OUT/aligned.apk"
[ -f debug.keystore ] || keytool -genkeypair -keystore debug.keystore -alias androiddebugkey -keypass android -storepass android -dname "CN=YOwen Studios Debug" -keyalg RSA -keysize 2048 -validity 10000
"$BT/apksigner" sign --ks debug.keystore --ks-pass pass:android --key-pass pass:android --out YOwenTV-debug.apk "$OUT/aligned.apk"
"$BT/apksigner" verify --verbose YOwenTV-debug.apk; ls -lh YOwenTV-debug.apk
