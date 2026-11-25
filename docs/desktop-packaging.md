# Desktop Packaging (CAP-40 research / CAP-44 implementation)

## Decision

**electron-builder + Next.js `output: "standalone"` server bundled inside the app.**

| | |
|---|---|
| Packager | electron-builder (`^26`, needs Node >= 20.19 / 22 / 24) |
| Artifacts | macOS: `.dmg` + `.zip`. Windows: NSIS `.exe` (x64). Linux: `.AppImage` + `.deb` (x64). Build each on its own OS (`dist:mac` / `dist:win` / `dist:linux`) |
| Runtime | Electron main process starts the bundled Next server on a free `127.0.0.1` port and loads it |
| Backend | Hosted API URL baked in at build time via `NEXT_PUBLIC_API_URL` |

## Why not static export?

The app has dynamic routes (`/game/[gameId]`, `/dev/[username]`, `/user/[username]`) whose IDs are unknown at build time.
`output: "export"` + `loadFile` cannot serve them, so the packaged app runs the Next server locally instead.
This is also what fixes the old `loadFile('app/index.html')` bug.

## Comparison

| | electron-builder | Electron Forge | Next standalone + hand-rolled wrapper |
|---|---|---|---|
| Config | One `build` block in package.json | `forge.config.js` + makers/plugins | Custom scripts |
| Outputs | dmg, zip, nsis, AppImage... | dmg, zip, squirrel, deb... | Whatever you script |
| pnpm support | OK (needs `!**/node_modules/**` + copy server manually) | Weaker (Forge's Vite/webpack plugins assume npm/yarn layouts) | n/a |
| Cross-build | Mac -> mac/win possible (win needs wine for some steps) | Must build per OS | n/a |
| Auto-update | electron-updater | built-in update.electronjs.org | none |
| Verdict | **Chosen**: least config, best fit for a bundled server + pnpm | Fine, more ceremony than needed | Reinvents packaging (icons, dmg, signing) |

"Next standalone" is not a competing packager: it is the *app payload*. It is combined with electron-builder here.

## macOS signing limitations (student demo)

- Proper distribution needs an Apple Developer Program membership (US$99/yr) for a Developer ID certificate + notarization. We do **not** have one.
- Build is **unsigned** (`mac.identity: null`). On macOS 15+/Sequoia, Gatekeeper blocks it on first open ("Ludera is damaged" / "cannot be verified").
- Workaround for classmates (documented in README): unzip/drag to Applications, then run
  `xattr -dr com.apple.quarantine /Applications/Ludera.app`
  (or System Settings > Privacy & Security > "Open Anyway").
- Apple Silicon requires at least an ad-hoc signature; electron-builder ad-hoc signs the bundled Electron binaries, which is enough to launch after the quarantine flag is cleared.
- Auto-update is not possible without signing; not needed for the demo.
- Windows: unsigned NSIS installer triggers SmartScreen ("More info" > "Run anyway").

## Backend connectivity and offline behaviour

- The API base URL is a **build-time** value (`NEXT_PUBLIC_API_URL`, inlined in the client bundle). Build the demo with the hosted URL:
  `NEXT_PUBLIC_API_URL=https://<demo-api> pnpm run dist:mac`. `scripts/check-api-url.js` runs first and fails the build if the variable is missing or not a URL. Set `LUDERA_ALLOW_LOCAL_API=1` to build against `http://localhost:8000` on purpose.
- Backend CORS is `allow_origins=["*"]`, so the packaged app origin (`http://127.0.0.1:<port>`) is accepted.
- Packaged app needs internet (or a reachable local backend). Offline: the UI shell still loads (it is bundled), but data fetches fail and pages show their own error/empty states. If the bundled server itself fails to start, a "Ludera couldn't start" page is shown.
- Follow-up (not done): a friendlier offline banner, and a runtime-configurable API URL if we need to change it without rebuilding.

## Publishing a release

`.github/workflows/release-desktop.yaml` builds the installers on GitHub's macOS and Windows runners and publishes them as a GitHub release. The hosted API URL is set in that file (`NEXT_PUBLIC_API_URL`).

**Usual way:** Actions tab → **Release desktop app** → **Run workflow** (branch `main`). Leave the version blank to bump the patch number of the latest release (`v1.0.0` → `v1.0.1`; the first release is `v1.0.0`), or type one such as `1.1.0`. The workflow creates the tag on the commit it built. It refuses versions that already exist and runs from other branches.

From a terminal, the same thing:

```bash
gh workflow run release-desktop.yaml --ref main                    # next patch version
gh workflow run release-desktop.yaml --ref main -f version=1.1.0   # a specific version
```

Or push a tag yourself:

```bash
git switch main && git pull
git tag v1.0.0
git push origin v1.0.0
```

Release when frontend or Electron changes should reach classmates. Backend changes reach installed apps through the API deploy and don't need a new installer. Each release uses a fair amount of the org's Actions minutes (macOS and Windows runners on a private repo).

The tag sets the app version (`v1.0.0` becomes `1.0.0`). The release contains:

| File | For |
|---|---|
| `Ludera-<version>-mac-arm64.dmg` / `.zip` | Apple Silicon Macs (M1 and later) |
| `Ludera-<version>-mac-x64.dmg` / `.zip` | Intel Macs |
| `Ludera-<version>-win-x64.exe` | Windows 10/11 |

The release notes include the unsigned-app steps (`xattr` on macOS, SmartScreen on Windows). Only the API URL is baked in; games and clips are loaded at runtime, so backend changes don't need a new installer. Rebuild only for frontend or Electron changes, or if the API URL changes.

To redo a release, delete it and its tag (`gh release delete v1.0.0 --cleanup-tag`) and run the workflow again with that version.

## Window, server, and link lifecycle

- The bundled Next server is started once per app launch (`getServerUrl()` memoizes it). On macOS, closing the window leaves the app and server running; clicking the Dock icon opens a new window on the same port.
- If the server process exits, the memo is cleared so the next window starts a fresh server instead of loading a dead port.
- `app.requestSingleInstanceLock()` makes a second launch (Finder, `open -n`, Start menu) focus the running window instead of starting another app and server.
- Navigation policy lives in `electron/navigation.js` (unit tested). Same-origin routes stay in the window. Links to any other origin, from `<a href>` or `window.open` / `target="_blank"`, open in the system browser. Only `http:`, `https:`, and `mailto:` are handed to the OS; other schemes are dropped.
- Electron 40 does not set `event.sender` on `will-navigate`, so the handler reads the URL from the window's own `webContents`.

## Verified

- `pnpm run dist:mac` produces `frontend/dist/Ludera-0.1.0-mac-arm64.dmg` and `.zip`.
- Launching the unpacked app with no dev server running serves `/`, `/feed`, `/search`, `/game/<id>` (HTTP 200) and static assets.
- Packaged app built with `NEXT_PUBLIC_API_URL` pointing at a stub API: homepage and `/feed` render the stub's games and clips, with no dev server running.
- Closing the window and reopening via `open` reuses the same server port; `open -n` does not start a second instance.
- An external `<a href>` and `window.open` open in the browser and leave the window on its route; an in-app link navigates inside the window.
- `LUDERA_ALLOW_LOCAL_API=1 pnpm run dist:win` on an Apple Silicon Mac produces `frontend/dist/Ludera-0.1.0-win-x64.exe` (NSIS, x64, unsigned). Wine is not needed. The bundled Next server from that build serves `/`, `/feed`, `/search`, `/game/<id>` (HTTP 200).
- Not verified here: the hosted demo backend itself, running the Windows installer on Windows, Linux builds (config only), the DMG on a second machine.

## Gotchas

- `ELECTRON_RUN_AS_NODE=1` (set by VS Code/Claude Code terminals) makes Electron act like plain Node; the app exits silently. Run `unset ELECTRON_RUN_AS_NODE` first.
- pnpm 10 blocks Electron's postinstall; `pnpm.onlyBuiltDependencies` in package.json allows it.
- electron-builder 26 needs Node >= 20.19 (it `require()`s an ES module). On 20.17 it fails with `ERR_REQUIRE_ESM` from `@noble/hashes`. Use Node 22 or 24.
- `scripts/prepare-desktop.js` leaves out `sharp` and its `@img/*` native binaries. The app does not use `next/image`, and those binaries are for the build machine's OS, so a cross-built Windows installer would ship macOS files. It also skips pnpm links to optional packages that were never installed (e.g. `@img/sharp-wasm32`), which made the copy fail. If the app starts using `next/image`, put sharp back and build each installer on its own OS.
