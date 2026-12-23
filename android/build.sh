#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
ANDROID_DIR="$ROOT/android"

# Load signing secrets from the local, gitignored .env file (or the environment).
if [ -f "$ROOT/.env" ]; then
  set -a
  . "$ROOT/.env"
  set +a
fi
if [ -z "${MOYING_KS_PASS:-}" ]; then
  echo "MOYING_KS_PASS is not set. Put it in $ROOT/.env (see .env.example)." >&2
  exit 1
fi

BUILD_DIR="$ANDROID_DIR/build"
SDK="${ANDROID_SDK_ROOT:-/tmp/androidbuild/sdk}"
BUILD_TOOLS="$SDK/build-tools/35.0.0"
ANDROID_JAR="$SDK/platforms/android-35/android.jar"
JAVA_HOME="${JAVA_HOME:-/tmp/androidbuild/jdk}"
export JAVA_HOME
export PATH="$JAVA_HOME/bin:$PATH"
JAVAC="$JAVA_HOME/bin/javac"
KEYTOOL="$JAVA_HOME/bin/keytool"
KEYSTORE="$ANDROID_DIR/keystore.jks"
KS_PASS="$MOYING_KS_PASS"
KS_ALIAS="${MOYING_KS_ALIAS:-moying}"
OUT_APK="$ROOT/public/moying-jianghu.apk"

# 1. Build the web bundle and stage it as APK assets.
cd "$ROOT"
npm run build
rm -rf "$BUILD_DIR"
mkdir -p "$BUILD_DIR/assets/www" "$BUILD_DIR/classes" "$BUILD_DIR/dex" "$BUILD_DIR/gen"
cp -R "$ROOT/dist/." "$BUILD_DIR/assets/www/"
rm -f "$BUILD_DIR/assets/www/moying-jianghu.apk" "$BUILD_DIR/assets/www/moying-jianghu.apk.idsig"

# 2. Compile resources and link the APK skeleton.
VERSION_CODE=$(python3 -c "import json; print(json.load(open('$ROOT/public/version.json'))['versionCode'])")
VERSION_NAME=$(python3 -c "import json; print(json.load(open('$ROOT/public/version.json'))['versionName'])")
"$BUILD_TOOLS/aapt2" compile --dir "$ANDROID_DIR/res" -o "$BUILD_DIR/res.zip"
"$BUILD_TOOLS/aapt2" link \
  -o "$BUILD_DIR/unsigned.apk" \
  -I "$ANDROID_JAR" \
  --manifest "$ANDROID_DIR/AndroidManifest.xml" \
  --version-code "$VERSION_CODE" \
  --version-name "$VERSION_NAME" \
  -A "$BUILD_DIR/assets" \
  "$BUILD_DIR/res.zip"

# 3. Compile Java and convert to DEX.
"$JAVAC" -source 8 -target 8 -Xlint:-options \
  -classpath "$ANDROID_JAR" \
  -d "$BUILD_DIR/classes" \
  "$ANDROID_DIR/src/com/moying/jianghu/"*.java
"$JAVA_HOME/bin/jar" cf "$BUILD_DIR/classes.jar" -C "$BUILD_DIR/classes" .
"$BUILD_TOOLS/d8" --release --lib "$ANDROID_JAR" --min-api 24 \
  --output "$BUILD_DIR/dex" "$BUILD_DIR/classes.jar"

# 4. Add DEX to the APK, align it, and sign it.
cd "$BUILD_DIR/dex"
zip -q -j "$BUILD_DIR/unsigned.apk" classes.dex
"$BUILD_TOOLS/zipalign" -f 4 "$BUILD_DIR/unsigned.apk" "$BUILD_DIR/aligned.apk"

if [ ! -f "$KEYSTORE" ]; then
  "$KEYTOOL" -genkeypair -v \
    -keystore "$KEYSTORE" -storepass "$KS_PASS" -keypass "$KS_PASS" \
    -alias "$KS_ALIAS" -keyalg RSA -keysize 2048 -validity 10000 \
    -dname "CN=MoYing JiangHu, OU=Game, O=MoYing, L=JiangHu, C=CN"
fi

"$BUILD_TOOLS/apksigner" sign \
  --ks "$KEYSTORE" --ks-key-alias "$KS_ALIAS" \
  --ks-pass "pass:$KS_PASS" --key-pass "pass:$KS_PASS" \
  --v4-signing-enabled false \
  --out "$OUT_APK" "$BUILD_DIR/aligned.apk"
rm -f "$OUT_APK.idsig"

"$BUILD_TOOLS/apksigner" verify --verbose "$OUT_APK"

# 5. Rebuild web output so dist/ contains the fresh APK and version.json.
npm run build > /dev/null
ls -lh "$OUT_APK" "$ROOT/dist/moying-jianghu.apk"
