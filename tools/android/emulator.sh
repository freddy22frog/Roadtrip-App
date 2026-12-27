#!/bin/bash
# emulator.sh start    Runs the emulator and its proxy. Run in the background; it stays up.
# emulator.sh install  Waits for Android, then installs the built APK and opens it. 5 to 10 minutes after a start. Run in the background.
# emulator.sh stop
. "$(dirname "$0")/env.sh"
case $1 in
start)
  node "$REPO/tools/android/proxy.js" & trap "kill $!" EXIT
  # No hardware speed-up here. Other graphics modes crash.
  ANDROID_I_WANT_MY_TCG=yes "$SDK/emulator/emulator" -avd t -accel off -no-window -no-audio -no-boot-anim -no-snapshot -gpu swiftshader_indirect -memory 3072 -cores 3 -no-metrics > "$SDK/emu.log" 2>&1 ;;
install)
  # Android says it has booted before apps can be installed, and again before they can read their saved data
  ask() { timeout 15 $ADB shell "$1" 2>/dev/null | grep -q "$2"; }
  up() { until ask 'pm path android' package: && ask 'dumpsys user' RUNNING_UNLOCKED; do sleep 4; done; }
  $ADB wait-for-device; up; $ADB root; sleep 4; $ADB wait-for-device; up
  c=/root/.ccr/agent-proxy-ca.crt; h=$(openssl x509 -subject_hash_old -noout -in $c).0; cp $c /tmp/$h; $ADB push /tmp/$h /data/local/tmp/ > /dev/null
  $ADB shell "C=/system/etc/security/cacerts; T=/data/local/tmp/ca; mkdir -p \$T; cp \$C/* \$T/; cp /data/local/tmp/$h \$T/; mount -t tmpfs tmpfs \$C; cp \$T/* \$C/; chmod 644 \$C/*; chcon u:object_r:system_file:s0 \$C/*"
  $ADB shell settings put global http_proxy 10.0.2.2:18080
  $ADB shell 'settings put system screen_off_timeout 1800000; input keyevent 224; wm dismiss-keyguard'
  $ADB push "$REPO/android/app/build/outputs/apk/release/app-release.apk" /data/local/tmp/a.apk > /dev/null; $ADB shell pm install -r /data/local/tmp/a.apk
  $ADB shell dumpsys package app.roadtrip.weather | grep versionName; $ADB shell 'monkey -p app.roadtrip.weather 1 > /dev/null 2>&1'; sleep 45; echo "app open" ;;
stop) $ADB emu kill ;;
esac
