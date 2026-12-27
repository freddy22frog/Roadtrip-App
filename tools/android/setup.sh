#!/bin/bash
# Installs the Android build tools. Add "emulator" to install the emulator too. Run in the background.
. "$(dirname "$0")/env.sh"; set -e; mkdir -p "$SDK/dl" "$SDK/cmdline-tools"
if [ ! -d "$SDK/cmdline-tools/latest" ]; then
  z=$(curl -sS https://dl.google.com/android/repository/repository2-3.xml | grep -o 'commandlinetools-linux-[0-9]*_latest.zip' | sort -t- -k3 -V | tail -1)
  curl -sS -o "$SDK/dl/tools.zip" "https://dl.google.com/android/repository/$z"; unzip -q "$SDK/dl/tools.zip" -d "$SDK/dl"
  mv "$SDK/dl/cmdline-tools" "$SDK/cmdline-tools/latest"
fi
m="$SDK/cmdline-tools/latest/bin/sdkmanager --sdk_root=$SDK"
yes | $m --licenses > /dev/null 2>&1 || true
$m "platforms;android-37.0" "build-tools;37.0.0" "build-tools;36.0.0" "ndk;27.1.12297006" "cmake;3.22.1" "platform-tools" > "$SDK/setup.log" 2>&1
if [ "$1" = emulator ]; then
  $m "emulator" "system-images;android-30;default;x86_64" "platforms;android-30" >> "$SDK/setup.log" 2>&1; mkdir -p "$ANDROID_AVD_HOME"
  echo no | "$SDK/cmdline-tools/latest/bin/avdmanager" create avd -n t -k "system-images;android-30;default;x86_64" -d pixel_4 --force > /dev/null 2>&1
fi
echo "Android tools ready in $SDK"
