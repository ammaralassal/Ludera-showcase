"""Live comparison of the rules ranker vs Jev on the seed catalog (CAP-41).

Calls the real Jev API (needs JEV_API_KEY in backend/.env), no database.
Prints both orderings per viewer profile and exits non-zero if Jev ever
ranks a followed game or studio below something the viewer does not follow.
Run it before a demo:

    cd backend && uv run python scripts/compare_rankers.py
"""

from __future__ import annotations

import sys
import time
import uuid
from datetime import datetime, timedelta
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from dotenv import load_dotenv  # noqa: E402

load_dotenv(Path(__file__).resolve().parents[1] / ".env")

from seed import _GAMES, _USERS  # noqa: E402
from services import jev  # noqa: E402
from services import recommendations as rec  # noqa: E402
from services.recommendations import RankInput, Viewer, recommend  # noqa: E402

DEV_INDEX = [0, 0, 1, 1, 2, 2, 3, 3]  # seed.py: two games per studio

# (studios followed, games followed). "demo_player" is what seed.py creates.
PROFILES = {
    "demo_player": (["neon_games"], ["Glyph Quest"]),
    "ember_fan": (["ember_works"], ["Starfall Valley"]),
    "horror_fan": ([], ["Hollow Signal"]),
    "cozy_fan": ([], ["Greenhouse"]),
    # What the app can actually create today: studio follows only.
    "aurora_fan": (["aurora_studio"], []),
}


def build_pool():
    developers = {u["username"]: uuid.uuid4() for u in _USERS}
    names = [u["username"] for u in _USERS]
    now = datetime.now()
    pool, games = [], {}
    for i, game in enumerate(_GAMES):
        username = names[DEV_INDEX[i]]
        game_id = uuid.uuid4()
        games[game["title"]] = game_id
        pool.append(
            RankInput(
                clip_id=uuid.uuid4(),
                game_id=game_id,
                developer_id=developers[username],
                uploaded_at=now - timedelta(hours=i),
                developer_username=username,
                game_title=game["title"],
                game_description=game["description"],
            )
        )
    return pool, developers, games


def main() -> int:
    pool, developers, games = build_pool()
    by_clip = {c.clip_id: c for c in pool}
    failures = 0

    for name, (studios, titles) in PROFILES.items():
        viewer = Viewer(
            followed_developers={developers[s]: s for s in studios},
            followed_games={games[t]: t for t in titles},
        )
        captured: dict[str, jev.JevScore] = {}

        def scorer(devs, followed, catalog):
            result = jev.score_games(devs, followed, catalog)
            captured.update(result.scores)
            return result

        rec.clear_cache()
        rules = rec._by_rules(pool, viewer)
        started = time.monotonic()
        ranking = recommend(pool, viewer, scorer)
        elapsed_ms = (time.monotonic() - started) * 1000

        print(f"\n=== {name}: follows studios={studios} games={titles}")
        print(f"ranker={ranking.ranker}  {elapsed_ms:.0f} ms")
        print(f"{'rules order':<34} | jev order (score, P(similar), label)")
        for rule_row, jev_row in zip(rules, ranking.clips):
            left = by_clip[rule_row.clip_id].game_title
            clip = by_clip[jev_row.clip_id]
            score = captured.get(str(clip.game_id))
            detail = f"{score.score:.2f} p{score.similar:.2f}" if score else "n/a"
            if score and score.closest:
                detail += f" ~{score.closest[:10]}"
            print(f"  {left:<32} |  {clip.game_title:<18} {detail:<23} {jev_row.reason or ''}")

        if ranking.ranker != rec.RANKER_JEV:
            print("  !! Jev did not answer; this run used the fallback")
            failures += 1
            continue

        followed = [
            i for i, row in enumerate(ranking.clips)
            if by_clip[row.clip_id].game_id in viewer.followed_games
            or by_clip[row.clip_id].developer_id in viewer.followed_developers
        ]
        if followed and max(followed) >= len(followed):
            print("  !! a followed game/studio ranked below an unfollowed one")
            failures += 1

    print(f"\n{'FAIL' if failures else 'OK'}: {failures} profile(s) with problems")
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
