#!/usr/bin/env bash
# Install a self-contained Release app on a physical device with a free
# Xcode Personal Team. Never uninstall: that would erase its local journal.
set -euo pipefail
cd "$(dirname "$0")/.."
usage() {
  echo "Usage: pnpm ios:install [--latest] <Xcode device UDID>" >&2
  echo "List paired devices: xcrun devicectl list devices; select the UDID in Xcode Devices and Simulators." >&2
  echo "Optional: APPLE_DEVELOPMENT_TEAM=YOUR_TEAM_ID for signing." >&2
}
latest=false
if [[ "${1:-}" == "--latest" ]]; then latest=true; shift; fi
if [[ "${1:-}" == "--help" || "${1:-}" == "-h" ]]; then usage; exit 0; fi
if [[ $# -ne 1 || ! "$1" =~ ^[A-Za-z0-9-]+$ ]]; then usage; exit 2; fi
device="$1"
if [[ "$(uname -s)" != Darwin ]]; then echo "Run this on your Mac with Xcode installed." >&2; exit 1; fi
for tool in xcodebuild xcrun rustup pnpm node; do
  command -v "$tool" >/dev/null || { echo "Missing prerequisite: $tool" >&2; exit 1; }
done
xcrun --find devicectl >/dev/null || { echo "Xcode 15 or newer is required." >&2; exit 1; }
if $latest; then
  [[ "$(git branch --show-current)" == main ]] || { echo "Switch to main before using --latest." >&2; exit 1; }
  [[ -z "$(git status --porcelain)" ]] || { echo "Working tree has changes; commit/stash them before --latest." >&2; exit 1; }
  git pull --ff-only origin main
fi

pnpm install --frozen-lockfile
node scripts/check-native-env.mjs
rustup target add aarch64-apple-ios

# Keep the generated project and its existing signing setup if already present.
shopt -s nullglob
projects=(src-tauri/gen/apple/*.xcodeproj)
if [[ ${#projects[@]} -eq 0 ]]; then
  pnpm tauri ios init
  pnpm tauri icon public/icon-512x512.png
  projects=(src-tauri/gen/apple/*.xcodeproj)
fi
[[ ${#projects[@]} -eq 1 ]] || { echo "Expected exactly one generated iOS project." >&2; exit 1; }
project="${projects[0]}"
project_name="$(basename "$project" .xcodeproj)"
pnpm build:native
# Release configuration loads bundled assets, not a dev server. Build for the
# selected physical device; no archive/export or distribution certificate used.
derived="$(mktemp -d "${TMPDIR:-/tmp}/upwards-ios.XXXXXX")"
trap 'rm -rf "$derived"' EXIT
team_args=()
if [[ -n "${APPLE_DEVELOPMENT_TEAM:-}" ]]; then team_args+=("DEVELOPMENT_TEAM=$APPLE_DEVELOPMENT_TEAM"); fi
xcodebuild -project "$project" -scheme "${project_name}_iOS" \
  -configuration Release -destination "id=$device" \
  -derivedDataPath "$derived" -allowProvisioningUpdates -allowProvisioningDeviceRegistration \
  CODE_SIGN_STYLE=Automatic ${team_args[@]+"${team_args[@]}"} build

products="$derived/Build/Products/Release-iphoneos"
shopt -s nullglob
apps=("$products"/*.app)
[[ ${#apps[@]} -eq 1 ]] || { echo "Expected one signed iOS app in $products" >&2; exit 1; }
app="${apps[0]}"
bundle_id="$(/usr/libexec/PlistBuddy -c 'Print CFBundleIdentifier' "$app/Info.plist")"
[[ "$bundle_id" == "live.upwards.app" ]] || { echo "Unexpected bundle ID: $bundle_id. Refusing to install." >&2; exit 1; }
codesign --verify --strict "$app"
xcrun devicectl device install app --device "$device" "$app"
echo "Installed Upwards over the existing app. Open it on your device. Free signing expires after 7 days; rerun this command before expiration."
