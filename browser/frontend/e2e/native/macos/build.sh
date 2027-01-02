#!/usr/bin/env sh
# Called from the repository root with a new, private build directory.
set -eu
WORK="${1:?missing build directory}"
APP="${WORK}/Waves.app"
BUNDLE_ID="com.wavenav.${NATIVE_E2E_RUN_ID:?}"

# Keep the test object, identifier and private WebView out of normal Cargo builds.
pnpm --dir browser/frontend run build --outDir "${WORK}/dist"
clang -fobjc-arc -c browser/frontend/e2e/native/macos/driver.m -o "${WORK}/driver.o"
clang -fobjc-arc -framework AppKit browser/frontend/e2e/native/macos/activate.m -o "${WORK}/activate"
TAURI_CONFIG="$(node -e '
  const [window] = require("./browser/src-tauri/tauri.conf.json").app.windows;
  console.log(JSON.stringify({
    identifier: process.argv[1],
    build: { frontendDist: process.argv[2] },
    app: { windows: [{ ...window, incognito: true, title: "Waves address test" }] }
  }));
' "${BUNDLE_ID}" "${WORK}/dist")"
export TAURI_CONFIG
CARGO_TARGET_DIR="${WORK}/target" cargo rustc --locked \
  --manifest-path browser/src-tauri/Cargo.toml --bin wavenav_host -- \
  -C "link-arg=${WORK}/driver.o" -C link-arg=-framework -C link-arg=WebKit \
  -C link-arg=-framework -C link-arg=Cocoa

mkdir -p "${APP}/Contents/MacOS"
cp "${WORK}/target/debug/wavenav_host" "${APP}/Contents/MacOS/Waves"
cat >"${APP}/Contents/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0"><dict>
  <key>CFBundleIdentifier</key><string>${BUNDLE_ID}</string>
  <key>CFBundleExecutable</key><string>Waves</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleVersion</key><string>1</string>
  <key>NSHighResolutionCapable</key><true/>
</dict></plist>
PLIST
codesign --force --sign - "${APP}"
