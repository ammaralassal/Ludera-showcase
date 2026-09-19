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
  `NEXT_PUBLIC_API_URL=https://<demo-api> pnpm run dist:mac`. Default is `http://localhost:8000` (developer with local stack).
- Backend CORS is `allow_origins=["*"]`, so the packaged app origin (`http://127.0.0.1:<port>`) is accepted.
- Packaged app needs internet (or a reachable local backend). Offline: the UI shell still loads (it is bundled), but data fetches fail and pages show their own error/empty states. If the bundled server itself fails to start, a "Ludera couldn't start" page is shown.
- Follow-up (not done): a GitHub Actions matrix (macOS/Windows/Linux runners) to build all installers without needing each OS locally; a friendlier offline banner; and a runtime-configurable API URL if we need to change it without rebuilding.

## Verified

- `pnpm run dist:mac` produces `frontend/dist/Ludera-0.1.0-mac-arm64.dmg` and `.zip`.
- Launching the unpacked app with no dev server running serves `/`, `/feed`, `/search`, `/game/<id>` (HTTP 200) and static assets.
- Not verified here: live calls to a real backend (no backend was reachable from the build machine), Windows and Linux builds (config only, need those OSes), the DMG on a second machine.

## Gotchas

- `ELECTRON_RUN_AS_NODE=1` (set by VS Code/Claude Code terminals) makes Electron act like plain Node; the app exits silently. Run `unset ELECTRON_RUN_AS_NODE` first.
- pnpm 10 blocks Electron's postinstall; `pnpm.onlyBuiltDependencies` in package.json allows it.
