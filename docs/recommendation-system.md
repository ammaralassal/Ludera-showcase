# Discovery ranking (CAP-41 spike / CAP-45)

## Decision

**TypeSafe Jev ranks the feed, guided by our rules. A rules ranker and plain recency are the fallbacks.**

`GET /videos/feed?viewer_id=<user uuid>` returns the same active clips as the public feed, reordered for that viewer when the viewer follows a game or a studio. With no such follow, with no `viewer_id`, or with `game_id`, the feed sorts by recent watch volume and then by upload time. See [Watch time](#watch-time-cap-54).

Code: `backend/services/recommendations.py` (ranking), `backend/services/jev.py` (API client).

## How a ranked feed is built

1. Load every active clip with its game title, description and developer username.
2. Load what the viewer follows: studios (`user_follows_user`) and games (`user_follows_game`). Also load clips they liked (`clip_likes`) and games they saved (`users_game_list`). A like is the stronger signal. See Signals.
3. Send Jev one request. The state is the viewer's follows, their **reference games** (games they follow, then games by studios they follow), and the catalog (one entry per game, not per clip). Games are listed in title order under positional keys (`g0`, `g1`, …), so the request is identical on every machine; database UUIDs differ per install and their order nudged borderline answers. Each game gets up to three questions:
   - **`score`**: where it sits on five levels that encode our rules. The instructions add that similarity means theme, setting and genre, and that a shared studio only counts if the viewer follows that studio. Without that line, Jev ranked the cozy *Greenhouse* high for a horror fan just because it shares a studio with *Hollow Signal*.

     | Level | Meaning |
     |---|---|
     | 4 | Is a game the viewer follows |
     | 3 | Made by a developer the viewer follows |
     | 2 | Clearly similar in theme or genre to a game the viewer follows |
     | 1 | Loosely related in theme or genre |
     | 0 | Unrelated |

   - **`noul` (yes/no)**: "Is this game clearly similar in theme, setting or genre to a game the viewer follows or a game by a studio they follow?" This is only used for the label.
   - **`choice`** (only when there are 2+ reference games, and only for games that are not references themselves): "Which reference game is this closest to?" This names the game in the label.

4. Jev returns a weighted score from 0 to 4 and a similarity probability per game. Clips inherit their game's values. Sort by score, then newest first on ties. **Jev decides the order**; the code does not force follows to the top.
5. Rank the whole pool, then apply `offset` / `limit`.

### Labels on each clip (`recommendation_reason`)

Follow labels come from the data, not from the model, so they are never wrong about a follow:

| Condition | Label |
|---|---|
| Viewer follows the game | Because you follow {game} |
| Viewer follows the studio | Because you follow @username |
| Neither, similarity ≥ 0.4 **and** score ≥ 1.2 | Similar to {game}: Jev's closest pick, or the only reference game. Generic text (Similar to games you follow / games by @username / studios you follow) only if Jev gave no pick |
| Otherwise | no label |

Why two signals: the score moves by about ±0.15 between identical calls, so any score cut-off makes a borderline game's label come and go. The yes/no answer moves by about ±0.03. Requiring both keeps out games that rank high for another reason (a shared studio) and games Jev half-likes but ranks with the unrelated pack. The cut-offs were tuned on the seed catalog (4 viewer profiles, 3+ runs each); revisit them when the catalog grows.

### Fallbacks

| Situation | `ranker` in the response | Order |
|---|---|---|
| No `viewer_id`, unknown viewer, viewer follows nothing, has saved nothing and has liked nothing, or `game_id` filter, and no watch event in the last 7 days | `recency` | `uploaded_at DESC` |
| Same situation, with watch events in the last 7 days | `watch` | recent `watched_seconds` sum, then `uploaded_at DESC` |
| Jev fails: no `JEV_API_KEY`, timeout (2 s), non-200 (401 key, 402 credits, 429, 5xx), bad payload | `rules` | liked clip, then another clip of a liked game, then followed game, then saved game, then followed studio, then newest |
| Jev answers | `jev` | Jev score, then newest |

Jev results are cached in memory for 5 minutes per follow set and catalog, so scrolling and reloads do not call the API again. Failed calls are not cached.

The frontend (`app/feed/page.tsx`) sends `localStorage.currentUserId` as `viewer_id`. If that request fails, it retries without `viewer_id` and still renders clips. Posts are slotted in after every second clip instead of re-sorting the merged feed by date, which would undo the ranking.

## Demo drawer (`/feed`)

The "✦ Jev" button (bottom right of `/feed`) opens a drawer that shows the exact Jev call behind the feed on screen:

- **Status:** live, cached, fallback or newest-first, plus latency, number of decisions and cost. "Ask Jev again" repeats the call without the cache.
- **Follows:** every studio and game as a toggle. A toggle writes a real follow, then re-ranks with a fresh Jev call. The feed and the drawer reorder together, and changed labels flash.
- **Ranking:** each game's score (blue = you follow it, amber = Jev says similar, gray = placed by score) and its move against the newest-first feed.
- **One decision opened up:** the level mix, the similarity answer against its threshold, Jev's closest-game pick, and the rule that produced (or withheld) the label.

It reads `GET /videos/feed?viewer_id=…&explain=true` (add `fresh=true` to skip the cache). The feed also refreshes when the tab regains focus, so following someone on a profile page and coming back shows the new decision.

Game follows are now writable: `POST` / `DELETE /follows/games/{game_id}?current_user_id=…` and `GET /follows/games/{game_id}/status`, with a Follow game button on the game page.

**Demo script:** open `/feed` as `demo_player`, then open the drawer. *Starfall Valley* shows "Similar to Glyph Quest" with its reasoning. Tap "+ @aurora_studio": Jev answers live in about 300 ms, and *Tide Keeper* and *Starfall Valley* jump up. Tap it again to put it back.

## Measured results (seed catalog, 29 Sept 2026)

`uv run python scripts/compare_rankers.py` calls the live API with five viewer profiles and fails if a followed game or studio ever ranks below an unfollowed one.

- **Latency:** 220–340 ms per call; about 20 ms when cached.
- **Cost:** about $0.00013 per call (22 questions, about 3,100 input tokens for 8 games).
- **Stability:** three back-to-back runs of the final request gave the same labels for every profile. Followed items always scored 3.0–4.0.
- **Follow check:** 5/5 profiles passed on every run.

Seeded `demo_player` (follows @neon_games and *Glyph Quest*):

| Rules ranker (follows, then date) | Jev ranker (score, P(similar)) | Label |
|---|---|---|
| Glyph Quest | Glyph Quest (4.00, 0.89) | Because you follow Glyph Quest |
| Circuit Breaker | Circuit Breaker (3.01–3.02, 0.20–0.22) | Because you follow @neon_games |
| Starfall Valley | Starfall Valley (1.40–1.52, 0.49) | Similar to Glyph Quest |
| Tide Keeper | Chrono Blade (1.17–1.30, 0.28–0.30) | |
| Chrono Blade | Neon Drift (0.98–1.04) | |
| Neon Drift | Tide Keeper (0.64–0.67) | |
| Hollow Signal | Hollow Signal (0.36–0.38) | |
| Greenhouse | Greenhouse (0.14–0.15) | |

The two rankers agree on follows; that part is simple. The difference is everything below them. The rules ranker sorts the rest by date and cannot say why anything is there. Jev reads the game descriptions:

- *Starfall Valley* (ancient ruins, celestial puzzles) is labelled similar to *Glyph Quest* (ancient glyphs, magic) on every run. In the rules ranker it is 3rd only because of its upload time.
- A horror fan following *Hollow Signal* gets *Circuit Breaker* (a rogue AI) first among unfollowed games. The cozy *Greenhouse* shares a studio with *Hollow Signal* but lands mid-pack (0.83–0.92) with a similarity of 0.06.
- A viewer who follows only a studio (@aurora_studio) gets that studio's games first, then *Glyph Quest*, which Jev says is closest to *Starfall Valley* (ancient glyphs next to ancient ruins). Its similarity is 0.39 and its score 1.04, just under both cut-offs, so it is ranked up but not labelled. Jev judges nothing in the seed catalog clearly similar to that studio's games; a closer game would get "Similar to Starfall Valley" (covered by a unit test).
- A cozy fan following *Greenhouse* gets no "Similar" labels, because nothing else in the catalog is cozy. That is the right answer, not a failure.

## Why Jev, and not the other options

| | Prompt a chat LLM | Embeddings | Collaborative filtering | Rules on follows | **Jev** |
|---|---|---|---|---|---|
| What it needs | Catalog in a prompt, provider key | Embedding model, stored vectors | Many users with overlapping likes | Follow rows we already have | Follow rows + game descriptions, OpenRouter key |
| Output | Free text we would have to parse; can name games that do not exist | Similarity numbers | "People like you" lists | Fixed tiers | A typed score per game we supplied; cannot invent a game |
| Latency | Seconds | Milliseconds after indexing | Milliseconds | Instant | 220–340 ms, cached 5 min |
| Cost | Per-token output | Free locally | Free | Free | ~$0.00013 per ranked feed |
| Demo-day risk | Key, rate limit, hallucination | Extra install on every laptop | Seed data has a handful of users, so results are noise | None | Key or network; falls back to rules automatically |
| Verdict | No | Deferred until likes/watch time exist | Deferred: backlog item #21 assumed signals we do not have | **Kept as the fallback** | **Shipped in CAP-45** |

## Signals

Used now:

- `clip_likes`: the like button on `/feed` writes one row per gamer and clip. This is the main preference signal. A liked clip sorts above every follow, and another clip of a liked game sorts above follows. The label is "Because you liked {game}". Jev's 0-4 levels are unchanged. When the viewer has likes, those game titles are an extra `liked_games` field on the Jev state and they lead the reference list. The sort, not a new level, is what makes a like win.
- `user_follows_user`: follow button on profiles
- `user_follows_game`: the Follow game button on the game page and the demo drawer write it; ranking and "friends are playing" read it. The demo viewer's starting follows come from `seed.py`.
- `users_game_list`: a saved game. The rules ranker places it under a followed game and above a followed studio, and the label is "Because you saved {title}". Jev sees the titles on `viewer.saved_games`. A follow label wins when the viewer both follows and saved the game.
- Game title, description and developer on each clip
- Watch time (CAP-54) is stored on `clip_watch_events`. The public feed and homepage trending sort by it. Jev does not read it yet. The stored row is what a later ranker reads.

Not built yet: none of the planned signals are missing now. A new one would be one more field in Jev's state, not a redesign.

## Running it

1. Put an OpenRouter key in `backend/.env` as `JEV_API_KEY` (see `.env.example`). Without it the feed uses the rules ranker.
2. Start the backend. The log prints `Demo viewer UUID ...`.
3. In the browser console on the app: `localStorage.setItem("currentUserId", "<that uuid>")`, then open `/feed`.
4. Before a demo: `cd backend && uv run python scripts/compare_rankers.py` should end with `OK`.
5. Unit tests (no key, no network): `cd backend && uv run pytest tests/test_recommendations.py`.

## Known limits

- Jev is two weeks old; the model is pinned to `typesafe/jev-1.13` so it cannot change before the demo.
- **Studio-only viewers rarely get "Similar" labels on the seed catalog.** Their studios' games are reference games, so the mechanism works, but no seed game is similar enough to clear the cut-offs. More games in the catalog should fix this without code changes.
- Nothing in code forces followed items to the top. The live check script is how we verify it.
- The drawer's "Fallback" state only appears when Jev fails (no key, no network). Rehearse it once by blanking `JEV_API_KEY` if the venue's Wi-Fi is doubtful.
- Games that are only somewhat similar can still move a little in the order between cache refreshes; the labels are the stable part.
- The whole catalog goes into one Jev request, and OpenRouter caps a request at 32k tokens. At about 390 tokens per game (three questions each), that tops out around 80 games. Past that the call fails and the feed quietly uses the rules ranker. The fix then is to shortlist candidates (for example the newest 50 plus all followed) before calling Jev.
- Homepage trending clips sort by the same 7-day watch volume as the public feed. The other homepage sections stay newest-first. They have no viewer.
- The viewer is identified by `localStorage.currentUserId` until sign-in (CAP-46) exists. The `explain` trace is unauthenticated like the rest of the feed.
- `explain=true` with a `viewer_id` still runs this ranker, including when that viewer follows nothing. The public feed without `explain` uses watch volume in that case.

## Watch time (CAP-54)

A watch is an append-only row in `clip_watch_events`. Code lives in `backend/services/watch_time.py` and `backend/routers/watch.py`. The client beacon lives in `frontend/lib/clipWatch.ts`.

### Stored event

| Field | Type | Meaning |
|---|---|---|
| `clip_id` | uuid | Clip that was playing. Unknown clips are rejected. |
| `user_id` | uuid or null | Active user from the `X-User-Id` header. Null when the header is absent. |
| `watched_seconds` | number | Seconds since the previous beacon, after clamping. Always greater than 0 in the table. |
| `created_at` | timestamp | When the row was stored. Ranking keeps rows from the last 7 days (`RECENT_WATCH_WINDOW`). |

`POST /videos/{clip_id}/watch` body:

```json
{ "watched_seconds": 5 }
```

The header `X-User-Id` is optional. A missing header stores `user_id` null. A header that is not an active user's UUID is 401, and nothing is stored. A clip that does not exist, or is not `active`, is 404.

The server clamps `watched_seconds` to the range 0 through the clip's `duration_seconds`. When `duration_seconds` is null, the cap is the upload maximum, `MAX_CLIP_DURATION_SECONDS` (120). A non-finite number is 422. A value that clamps to 0 is not stored, and the response is 204. A stored row is 201 and returns the event (`clip_id`, `user_id`, `watched_seconds`, `created_at`).

Each POST adds to the sum. The client sends a delta once.

`GET /videos/{clip_id}/watch` returns the all-time aggregate:

```json
{ "clip_id": "...", "watched_seconds": 12.5, "event_count": 3 }
```

A clip with no rows returns zeros. An unknown clip is 404. The 7-day window applies to ranking, not to this sum.

### Who sorts on it

Homepage `trending_clips` and `GET /videos/feed` (no personalization) order by the 7-day sum descending, then `uploaded_at` descending, then `clip_id` ascending. If every active clip sums to 0, that order is newest-first and `ranker` is `recency`. If any active clip has a row in the window, `ranker` is `watch`.

A viewer who follows a game or a studio still gets `jev` or `rules`. Watch volume does not reorder that feed.

### Client beacon

The feed (`app/feed/page.tsx`), the game-page player (`app/game/[gameId]/page.tsx`), and `VideoCard` attach `attachClipWatch`.

`timeupdate` only adds to a local counter. The beacon fires when that counter reaches 5 seconds (`WATCH_FLUSH_SECONDS`), and on pause, ended, a loop back to the start, or unmount. A forward jump longer than that 5 seconds counts as a seek and is not added.

The request is `fetch` with `keepalive: true`, so the optional `X-User-Id` header is sent. `sendBeacon` cannot set that header. A thrown or rejected request is ignored. Playback continues.
