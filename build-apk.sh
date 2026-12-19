#!/usr/bin/env bash
# Build APK Sổ tay Mì Muối. Cần: Node >= 24, JDK 21, mạng tới dl.google.com (Android SDK).
# Dùng: ./build-apk.sh [đường dẫn index.html gốc]   -> dist/MiMuoi-<version>.apk
set -euo pipefail
cd "$(dirname "$0")"
SRC="${1:-app/index.html}"
export ANDROID_HOME="${ANDROID_HOME:-$HOME/android-sdk}"
if [ ! -x "$ANDROID_HOME/cmdline-tools/latest/bin/sdkmanager" ]; then
  mkdir -p "$ANDROID_HOME/cmdline-tools" && cd /tmp
  curl -fsSLo clt.zip https://dl.google.com/android/repository/commandlinetools-linux-13114758_latest.zip
  rm -rf cmdline-tools && unzip -q clt.zip && rm -rf "$ANDROID_HOME/cmdline-tools/latest" && mv cmdline-tools "$ANDROID_HOME/cmdline-tools/latest"
  cd - >/dev/null
fi
yes | "$ANDROID_HOME/cmdline-tools/latest/bin/sdkmanager" --licenses >/dev/null || true
CSDK=$(grep compileSdkVersion android/variables.gradle | grep -o '[0-9]\+')
# Từ API 37 gói SDK tên "platforms;android-37.0" (không còn "android-37")
"$ANDROID_HOME/cmdline-tools/latest/bin/sdkmanager" "platform-tools" >/dev/null
"$ANDROID_HOME/cmdline-tools/latest/bin/sdkmanager" "platforms;android-$CSDK" 2>&1 | grep -q "Failed to find" && \
  "$ANDROID_HOME/cmdline-tools/latest/bin/sdkmanager" "platforms;android-$CSDK.0" >/dev/null
npm ci --no-audit --no-fund
node build.mjs "$SRC"
npx cap sync android
[ -f keys/keystore.properties ] && cp keys/keystore.properties keys/mimuoi-release.jks android/
export MM_VERSION_CODE="${MM_VERSION_CODE:-$(date +%y%m%d%H)}" MM_VERSION_NAME="${MM_VERSION_NAME:-1.0.$(date +%y%m%d%H%M)}"
cd android && chmod +x gradlew && ./gradlew --no-daemon -I mirror.gradle assembleRelease && cd ..
mkdir -p dist && cp android/app/build/outputs/apk/release/app-release.apk "dist/MiMuoi-$MM_VERSION_NAME.apk"
ls -la dist
