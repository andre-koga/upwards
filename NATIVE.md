# Upwards native preview (Tauri 2)

This is an experimental build of the full Upwards app for macOS, iPhone
and iPad. The website and its PWA are unchanged. The same frontend, Dexie
schema, sync engine and Supabase project are used. No schema migration or
new backend is involved.

Native builds bundle local assets in `app/dist-native`. They do not install
a service worker, ask to install a PWA, or send Vercel browser analytics.
The existing phone layout is retained for this first iteration, including
the centered phone-width layout on iPad/large windows. Desktop/tablet layout
redesigns are separate work.

## Before building

On a Mac, install Xcode (the full app for iOS) and launch it once to accept
the license and install components. Install a current stable Rust toolchain
(Rust 1.92 or newer), Node.js 22+ and pnpm (the version in the root
`package.json`). See the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/).

For iOS:

```sh
rustup target add aarch64-apple-ios aarch64-apple-ios-sim x86_64-apple-ios
brew install cocoapods
```

From the repository root:

```sh
cd app
pnpm install --frozen-lockfile
cp .env.example .env.local # only if you don't already have one
```

Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in
`app/.env.local` to your existing hosted Supabase project's URL and public
publishable (or anon) key. Never use a service-role key. Use the hosted
project, not localhost, on a real device. Do not commit the environment file.

Native email confirmation and password reset intentionally use
`https://app.upwards.live` (and its existing recovery route), so you finish
in the browser, then sign in to the installed app. No custom URL scheme or
Supabase redirect allow-list change is required. This avoids handing tokens
to an unverified application URL scheme. Native deep links are a future
enhancement.

## macOS

From `app/`:

```sh
# Development window, with hot reload:
pnpm tauri dev

# Installable local release bundle:
pnpm tauri build --bundles app,dmg
```

The release `.app` and `.dmg` are under
`src-tauri/target/release/bundle/`. Drag Upwards.app into Applications. The
bundle identifier is `live.upwards.app`; keep this stable across updates.
For distribution to others, sign and notarize the app using Apple Developer
credentials. Never disable Gatekeeper system-wide.

## iPhone and iPad

The iOS Xcode project is generated locally by the macOS-only Tauri CLI;
the shared native Rust project, configuration and Apple icons are checked
in. Both iPhone and iPad use the same iOS target. From `app/`:

```sh
pnpm tauri ios init
# Refresh the generated target's assets with the Upwards brand:
pnpm tauri icon public/icon-512x512.png

# Run on a selected simulator:
pnpm tauri ios dev

# Alternatively, open the generated project in Xcode for a connected device:
pnpm tauri ios dev --open --host
```

For the Xcode run: keep the CLI running, choose the Upwards target, select
your Apple account's Team in Signing & Capabilities, select your iPhone
or iPad as the run destination, enable Developer Mode on the device if
prompted, and press Run. The development app needs the Mac's dev server
on the same network.

For a self-contained build rather than a development-server app:

```sh
pnpm tauri ios build --open
```

Use Xcode to select signing and the physical device, or archive/distribute
the build. See [Tauri iOS distribution](https://v2.tauri.app/distribute/app-store/).
A free Apple Personal Team can provision an app on your devices; provisioning
expires periodically (typically seven days). TestFlight/App Store distribution
requires Apple Developer Program membership and review. No signing credentials
are stored here.

## Existing data and verification

The installed app has a different WebView storage container from Safari and
the PWA. It cannot automatically read their IndexedDB or unsynced data. Before
using the preview:

1. Sync the existing Upwards web/PWA session, confirm there are no pending
   edits or sync issues, and export a full backup.
2. Use the same account in the installed app. Allow its initial sync to finish.
   Compare a few old journal entries, attachments, habits, and time periods
   to the web app before writing anything important.
3. Test a new harmless entry across devices, offline editing and resync, restart
   persistence, and a timer while the device sleeps or the app is backgrounded.
4. Test photos, videos, location permissions, backup import/export (native
   WebView file downloads and media API support can differ from Safari).
5. Verify light/dark mode, keyboard navigation, and iPad layout in portrait
   and landscape.

A dev-server build and a packaged build can have different local storage
origins: do not rely on the dev build for irreplaceable unsynced records.
See the free native update setup below for configuring Mac updates and
re-signing iOS builds. Install new builds over existing ones without
uninstalling or changing the bundle ID. The server's protocol gate remains
intact and tells native users to upgrade without discarding queued writes.

## Development checks

```sh
pnpm test
pnpm build
pnpm build:native
```

The native build must not emit the PWA service worker/registration files.
The existing web build must still emit them. The macOS native preview CI
build needs no account secrets; it only checks compilation. Physical-device
signing, installation, storage and sync verification are still required.

## Free native updates

### Mac: one-time signed updater setup

The `Native macOS release` workflow builds a universal Apple Silicon/Intel
DMG and a Tauri-signed update archive on GitHub Actions. The release's
frontend uses the hosted Supabase project. The update signature is separate
from Apple code signing: the app is ad-hoc signed, not notarized, and is
intended for personal installation. GitHub Releases is public; never put
private data or service-role keys in the build.

1. In `app/` on your Mac, generate and securely back up the signing key:
   ```sh
   pnpm tauri signer generate -w ~/.tauri/upwards.key
   ```
   Keep the private key and its password private. Losing the private key
   prevents existing installations from accepting future updates.
2. Open the repository's Settings → Secrets and variables → Actions.
   Add these **repository variables**:
   - `UPWARDS_UPDATE_PUBLIC_KEY`: contents of `~/.tauri/upwards.key.pub`
   - `VITE_SUPABASE_URL`: your hosted HTTPS Supabase URL
   - `VITE_SUPABASE_PUBLISHABLE_KEY`: the public publishable or anon key
   Add these **repository secrets**:
   - `TAURI_SIGNING_PRIVATE_KEY`: contents of `~/.tauri/upwards.key`
   - `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`: the key password, if set
3. In Actions, run **Native macOS release** on `main`. Download the DMG
   from the published GitHub Release, sync and back up your current app,
   then install the new Upwards.app into Applications without uninstalling
   the old one. If macOS blocks the first launch, use its per-app Privacy &
   Security → Open Anyway option for this trusted build; do not disable
   Gatekeeper globally.
4. Run the workflow again to test an update. The signed app checks when
   launched, prompts to install a newer version, and lets you restart after
   saving edits. Settings → App updates also supports checking manually.
   Once the first update works, set repository variable
   `UPWARDS_NATIVE_AUTO_RELEASE` to `true` to publish releases automatically
   after changes to `app/` are merged to main. Without it, releases are manual.

The old native preview and debug builds do not contain an updater key: the
first signed DMG must be installed manually. Existing PWA/web deployments
are unaffected. No Apple Developer Program or paid update server is needed.

### iPhone/iPad: rebuild and refresh the free signing in one command

Use Xcode 15 or newer, a paired and unlocked physical device with Developer
Mode enabled, and the same Personal Team used to sign the installed app.
In Xcode, select your team under Signing & Capabilities if not already set;
optionally set `APPLE_DEVELOPMENT_TEAM` in the shell. The hosted `.env.local`
setup above is required. After the initial `git pull`, from `app/`:

```sh
xcrun devicectl list devices
pnpm ios:install <Xcode-device-UDID>
# Later, on a clean main checkout, pull updates, build, sign and install:
pnpm ios:install --latest <Xcode-device-UDID>
```

Use the physical device UDID from Xcode's Devices and Simulators window
(not a simulator ID). Run separately for your iPhone and iPad. The script
uses a self-contained release build and installs it over the existing app,
without deleting it or requiring an IPA export. If Xcode needs first-time
signing approval, open the generated project and select your team there.
Free Personal Team provisioning expires after seven days; rerun the command
before expiry, even if there were no source changes. This is not an
unattended iOS updater: Apple does not allow self-updating native binaries
through Tauri's updater on iOS. No Mac is needed while using the installed
app, only when building/re-signing it. Always sync and back up before the
first installation or switching between development and release builds.
