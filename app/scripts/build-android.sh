#!/usr/bin/env bash
# Build the signed release APK.
#   JAVA_HOME   -> a JDK 21
#   ANDROID_HOME-> an SDK with platform 35 and build-tools 35.0.0
set -euo pipefail
APP="$(cd "$(dirname "$0")/.." && pwd)"
cd "$APP"
bash scripts/sync-www.sh
npx cap copy android
cd android
./gradlew --no-daemon assembleRelease
APK="$APP/android/app/build/outputs/apk/release/app-release.apk"
OUT="$APP/../releases/VOIDLINE-1.0.0.apk"
mkdir -p "$APP/../releases"
cp "$APK" "$OUT"
echo "APK: $OUT ($(du -h "$OUT" | cut -f1))"
