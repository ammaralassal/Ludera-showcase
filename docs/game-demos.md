# Game demos

The game page Demos tab plays a demo in the page when `games.demo_url` points at a playable web build. Otherwise it shows an outbound link that says where it goes. The rules live in `frontend/lib/demoSource.ts` (unit tested in `demoSource.test.ts`).

## How a demo URL is shown

| `demo_url` | Shown as | Example |
|---|---|---|
| empty | "No demo available yet." | `NULL` |
| `/demos/...` (checked in) | In-page player | `/demos/neon-drift/index.html` |
| itch.io HTML5 player | In-page player | `https://itch.io/embed-upload/1234567`, `https://html-classic.itch.zone/html/1234567/index.html` |
| Any `https://` URL ending in `.html` | In-page player | `https://games.example.com/mygame/index.html` |
| Steam store page | **Play on Steam ↗** link | `https://store.steampowered.com/app/1145360/` |
| itch.io game page or store widget | **Play on itch.io ↗** link | `https://studio.itch.io/game`, `https://itch.io/embed/1234567` |
| Anything else | **Open demo site ↗** link | `https://example.com/demo` |

- Anything that isn't `http(s)` or `/demos/` (`javascript:`, `data:`, `file:`) is never rendered. `POST /games/` also rejects a non-http(s) `demo_url` with 422, so `/demos/` paths can only come from seed data.
- The player is mounted only on a click, so just opening the tab never starts a download or sound.
- **Play Demo** in the game page sidebar opens the Demos tab and starts the player in one click. The homepage hero's **Play Demo** goes to `/game/<id>?tab=demos&play=1`, which does the same. Neither opens a new tab. (`?tab=demos` alone opens the tab with the player waiting for **Play in Ludera**.)
- A store link opens in a new tab.
- Every outbound link uses `target="_blank"` with `rel="noopener noreferrer"`.

## Seed demos

Two seed games ship a tiny playable build in `frontend/public/demos/`, so the public demo doesn't hit a dead link:

- **Neon Drift** (`/demos/neon-drift/index.html`): a three-lane dodging racer. Start screen with instructions, you lose on a crash, and a click or Space restarts. Arrow keys or A/D, or tap a side.
- **Circuit Breaker** (`/demos/circuit-breaker/index.html`): a 5×5 lights-out puzzle. One-line instructions, you win by turning every node off, and **New grid** restarts. Every grid is solvable. Click nodes, or move with the arrow keys and press Space.

Both are single HTML files (about 10 KB together) with no network calls and no storage, so they work offline and in the packaged app (`prepare-desktop.js` copies `public/`). The other seed games have no demo. On databases seeded before this change, `db/migrations.py` replaces the old `https://ludera.dev/demo/...` placeholders on startup.

## iframe sandbox

The player iframe gets `sandbox="allow-scripts allow-pointer-lock allow-forms"`, `allow="fullscreen; gamepad; autoplay"` and `referrerPolicy="no-referrer"`.

- **Checked-in builds** (`/demos/`) do **not** get `allow-same-origin`. They are served from Ludera's own origin, and allowing it would let their scripts read Ludera's `localStorage` (where the demo user IDs live) and reach the parent page. They run with an opaque (`null`) origin instead, so `localStorage` and `parent.document` throw `SecurityError`. A checked-in build must not rely on storage.
- **Third-party builds** (itch.io, hosted `.html`) get `allow-same-origin` for their *own* origin. Many web games, including itch.io's player, need it for saves and asset loading, and it gives no access to Ludera because the origins differ.
- No `allow-popups` or `allow-top-navigation`: a demo can't open windows or navigate Ludera away. Links inside a demo that try to open a new tab do nothing.
- Chromium puts sandboxed frames in their own process, so a heavy or crashing demo doesn't take the page down with it.

## Limitations

- **Sites that forbid framing** (`X-Frame-Options: DENY` or a `frame-ancestors` CSP) show a blank or error frame, and Ludera can't detect this. Steam and itch.io *game pages* do this, which is why they are links, not embeds. For itch.io, use the HTML5 **embed** URL from the game's "Embed game" option.
- **Keyboard focus:** a game only gets key presses after the player clicks into it. The tab says so under the player. Both seed games call `preventDefault()` on their game keys (arrows, Space), so playing never scrolls the Ludera page behind them. A third-party build has to do the same, because a key it doesn't handle can scroll the parent page.
- **Size:** the games scale to the 16:9 player. Checked at 1024px and 1280px wide; the frame content matches the frame exactly, with no overflow.
- **Fullscreen** uses the browser Fullscreen API on the player. It works in browsers and in Electron. Esc exits.
- Ludera itself sends no CSP header today, so nothing on our side blocks a frame. If a CSP is added later, it needs `frame-src 'self' https:` (or a list of allowed hosts) to keep demos working.

## Electron

The desktop app shows the same player. Tested with `pnpm run dev:electron`: Neon Drift and Circuit Breaker play in the window, keyboard input reaches the game after a click, and the sandbox gives the frame a `null` origin.

- Electron's `will-navigate` handler (`frontend/electron/main.js`) only watches the main window, so navigation *inside* a demo frame isn't touched by it.
- **Play on Steam / itch.io** links use `target="_blank"`, which `setWindowOpenHandler` sends to the system browser.
- Checked-in demos are bundled in the installer and need no network. Third-party embeds need internet, like the rest of the API.
