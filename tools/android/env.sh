# Where the Android tools live. They're about 8 GB with the emulator, and a new cloud session starts without them.
export SDK=${SDK:-/tmp/roadtrip-android} ; export ANDROID_HOME=$SDK ANDROID_SDK_ROOT=$SDK ANDROID_AVD_HOME=$SDK/avd
export ADB=$SDK/platform-tools/adb REPO=$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)
# The private signing key and its password, kept outside the repo. Put them here or point these elsewhere.
export ROADTRIP_KEYSTORE=${ROADTRIP_KEYSTORE:-$HOME/.roadtrip-signing/roadtrip-release.keystore}
export ROADTRIP_KEYSTORE_PASSWORD_FILE=${ROADTRIP_KEYSTORE_PASSWORD_FILE:-$HOME/.roadtrip-signing/pass}
