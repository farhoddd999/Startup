#!/usr/bin/env bash
# Builds Hearth's Android app for Google Play:
#   android/out/hearth.aab   upload this to Google Play
#   android/out/hearth.apk   install this directly on a test phone
#
# Needs Java 17 or newer, the Android SDK (ANDROID_HOME), and your upload key, given
# through environment variables (never put the key or its passwords in the repository):
#   HEARTH_KEYSTORE=/path/to/upload.keystore
#   HEARTH_KEYSTORE_PASSWORD=...   HEARTH_KEY_PASSWORD=...   HEARTH_KEY_ALIAS=upload
#
# Run "node android/generate.mjs" first whenever mobile/app.json changes.
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
if grep -q "hearth.example" "$HERE/project/app/build.gradle" && [ "${HEARTH_ALLOW_PLACEHOLDER:-}" != "1" ]; then
  echo "The Android project still points at hearth.example. Set siteUrl in mobile/app.json, run node android/generate.mjs, then build." >&2
  echo "(For a throwaway test build only: HEARTH_ALLOW_PLACEHOLDER=1)" >&2
  exit 1
fi
: "${ANDROID_HOME:?Set ANDROID_HOME to your Android SDK folder}"
: "${HEARTH_KEYSTORE:?Set HEARTH_KEYSTORE to your upload key file}"
: "${HEARTH_KEYSTORE_PASSWORD:?Set HEARTH_KEYSTORE_PASSWORD}"
: "${HEARTH_KEY_PASSWORD:=$HEARTH_KEYSTORE_PASSWORD}"
: "${HEARTH_KEY_ALIAS:=upload}"
export HEARTH_KEYSTORE_PASSWORD HEARTH_KEY_PASSWORD

BT="$(ls -d "$ANDROID_HOME"/build-tools/*/ | sort -V | tail -1)"
OUT="$HERE/out"
mkdir -p "$OUT"
cd "$HERE/project"
echo "sdk.dir=$ANDROID_HOME" > local.properties

./gradlew --no-daemon --quiet bundleRelease assembleRelease

# The app bundle for Google Play, signed with the upload key.
cp app/build/outputs/bundle/release/app-release.aab "$OUT/hearth.aab"
jarsigner -sigalg SHA256withRSA -digestalg SHA-256 \
  -keystore "$HEARTH_KEYSTORE" -storepass:env HEARTH_KEYSTORE_PASSWORD -keypass:env HEARTH_KEY_PASSWORD \
  "$OUT/hearth.aab" "$HEARTH_KEY_ALIAS" > /dev/null
jarsigner -verify "$OUT/hearth.aab" > /dev/null

# An installable copy for test phones, aligned and signed the same way.
"$BT/zipalign" -f -p 4 app/build/outputs/apk/release/app-release-unsigned.apk "$OUT/hearth-aligned.apk"
"$BT/apksigner" sign --ks "$HEARTH_KEYSTORE" --ks-pass env:HEARTH_KEYSTORE_PASSWORD --key-pass env:HEARTH_KEY_PASSWORD \
  --ks-key-alias "$HEARTH_KEY_ALIAS" --out "$OUT/hearth.apk" "$OUT/hearth-aligned.apk"
rm -f "$OUT/hearth-aligned.apk" "$OUT/hearth.apk.idsig"
"$BT/apksigner" verify "$OUT/hearth.apk"

echo "Built:"
ls -l "$OUT/hearth.aab" "$OUT/hearth.apk"
echo
echo "Upload key fingerprint (add it to androidCertSha256 in mobile/app.json, with Google Play's app signing key):"
keytool -list -v -keystore "$HEARTH_KEYSTORE" -storepass:env HEARTH_KEYSTORE_PASSWORD -alias "$HEARTH_KEY_ALIAS" 2>/dev/null | grep -m1 "SHA256:" | sed 's/^[[:space:]]*SHA256:[[:space:]]*//'
