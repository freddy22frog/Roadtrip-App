#!/bin/bash
# Builds the test APK. About 11 minutes the first time, under a minute when only app code changed. Run in the background.
# Use "fresh" as the first word after changing the version, app.json or a package.
. "$(dirname "$0")/env.sh"; cd "$REPO"; export CI=1 EXPO_OFFLINE=1 EXPO_NO_TELEMETRY=1 NODE_ENV=production
[ -n "$GOOGLE_MAPS_ANDROID_KEY" ] || { echo "GOOGLE_MAPS_ANDROID_KEY is not set, so the map would be blank"; exit 1; }
[ -s "$ROADTRIP_KEYSTORE" ] && [ -s "$ROADTRIP_KEYSTORE_PASSWORD_FILE" ] || { echo "Signing key or password file missing (see tools/android/env.sh)"; exit 1; }
if [ "$1" = fresh ] || [ ! -d android ]; then
  NODE_ENV= npx expo prebuild -p android --no-install 2>&1 | tail -1; git checkout -q AGENTS.md   # prebuild rewrites a part of it
fi
cd android; ./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a,x86_64 -Dorg.gradle.jvmargs="-Xmx4g -XX:MaxMetaspaceSize=1g" --console=plain > /tmp/roadtrip-build.log 2>&1; r=$?
grep -A25 "What went wrong" /tmp/roadtrip-build.log | cut -c1-300; tail -3 /tmp/roadtrip-build.log; [ $r = 0 ] || exit $r
apk=app/build/outputs/apk/release/app-release.apk; b="$SDK/build-tools/37.0.0"
"$b/aapt2" dump badging "$apk" | head -1 | cut -c1-90
"$b/apksigner" verify --print-certs "$apk" 2>/dev/null | grep -m1 SHA-256   # must start with 29eefbac to install over older versions
echo "$PWD/$apk"
