"""TypeSafe Jev client for discovery ranking (CAP-41 / CAP-45).

Jev is a typed-decision model served through OpenRouter's Decisions API.
Everything is asked in one request. The viewer's *reference games* are the
games they follow plus the games by studios they follow. For each candidate
game:

- ``score``: where the game sits on LEVELS, which encode our recommendation
  rules. The feed sorts by the weighted score.
- ``noul`` (yes/no): is the game clearly similar in theme, setting or genre to
  a reference game? Much more stable run to run than the score, so it gates
  the "Similar to ..." label.
- ``choice`` (only when there are 2+ reference games): which reference game is
  it closest to? Names the game in the label.

The client never raises past ``JevUnavailable``. Callers treat that as
"use the rules ranker instead".
"""

from __future__ import annotations

import logging
import os
import time
from dataclasses import dataclass, field

import httpx

logger = logging.getLogger(__name__)

DECISIONS_URL = "https://openrouter.ai/api/alpha/decisions"
# Pinned so ranking behaviour cannot shift under us before the demo.
MODEL = "typesafe/jev-1.13"
TIMEOUT_SECONDS = 2.0

# Index order is the score scale Jev returns (0 = lowest).
LEVEL_UNRELATED = 0
LEVEL_LOOSE = 1
LEVEL_SIMILAR = 2
LEVEL_FOLLOWED_DEVELOPER = 3
LEVEL_FOLLOWED_GAME = 4

LEVELS = [
    "Unrelated to anything the viewer follows.",
    "Loosely related in theme or genre to a game the viewer follows or a game by a studio they follow.",
    "Clearly similar in theme or genre to a game the viewer follows or a game by a studio they follow.",
    "Made by a developer the viewer follows.",
    "Is a game the viewer follows.",
]

# Short names for LEVELS, for display.
LEVEL_NAMES = ["Unrelated", "Loosely related", "Similar", "Followed studio", "Followed game"]


class JevUnavailable(Exception):
    """Jev could not answer: no key, network error, non-200, or bad payload."""


@dataclass(frozen=True)
class CatalogGame:
    key: str
    title: str
    developer_username: str
    description: str


@dataclass(frozen=True)
class JevScore:
    score: float  # weighted mean over LEVELS, 0.0 – 4.0
    level: int  # most likely level
    similar: float = 0.0  # P(clearly similar to a reference game), 0.0 – 1.0
    closest: str | None = None  # reference game title Jev picked, if asked
    level_probabilities: tuple[float, ...] = ()  # one per LEVELS entry
    closest_probabilities: dict[str, float] = field(default_factory=dict)


@dataclass(frozen=True)
class JevResult:
    """One Jev call: per-game answers plus what the call cost."""

    scores: dict[str, JevScore]
    decisions: int = 0  # questions Jev answered
    latency_ms: int = 0
    cost_usd: float = 0.0
    model: str = MODEL


def reference_games(
    followed_developers: list[str],
    followed_games: list[str],
    catalog: list[CatalogGame],
    liked_games: list[str] | None = None,
) -> list[str]:
    """Liked games, then followed games, then games by followed studios."""
    studios = set(followed_developers)
    titles: list[str] = []
    for title in [*(liked_games or []), *followed_games]:
        if title not in titles:
            titles.append(title)
    for game in sorted(catalog, key=lambda g: g.title):
        if game.developer_username in studios and game.title not in titles:
            titles.append(game.title)
    return titles


def score_games(
    followed_developers: list[str],
    followed_games: list[str],
    catalog: list[CatalogGame],
    api_key: str | None = None,
    saved_games: list[str] | None = None,
    *,
    liked_games: list[str] | None = None,
) -> JevResult:
    """Score every catalog game for one viewer in a single Jev call."""
    key = api_key or os.getenv("JEV_API_KEY")
    if not key:
        raise JevUnavailable("JEV_API_KEY is not set")
    if not catalog:
        return JevResult(scores={})

    # Same request on every machine: games in title order under positional
    # keys. Database UUIDs differ per install and their order nudged the
    # borderline answers.
    slots = {
        f"g{i}": game
        for i, game in enumerate(sorted(catalog, key=lambda g: (g.title, g.key)))
    }
    liked = [title for title in (liked_games or []) if title]
    follow_references = reference_games(followed_developers, followed_games, catalog)
    references = reference_games(
        followed_developers, followed_games, catalog, liked_games=liked
    )
    reference_slots = {f"r{i}": title for i, title in enumerate(references)}

    viewer_state = {
        "follows_developers": [f"@{name}" for name in followed_developers],
        "follows_games": followed_games,
        "saved_games": list(saved_games or []),
        "games_by_followed_studios": follow_references[len(followed_games):],
    }
    if liked:
        viewer_state["liked_games"] = liked
    state = {
        "viewer": viewer_state,
        "catalog": {
            slot: {
                "title": game.title,
                "developer": f"@{game.developer_username}",
                "description": game.description,
            }
            for slot, game in slots.items()
        },
    }
    questions = {}
    for slot, game in slots.items():
        questions[slot] = {
            "type": "score",
            "instructions": (
                f"Rank how strongly to recommend '{game.title}' "
                f"(by @{game.developer_username}) to this viewer. "
                + (
                    "Games the viewer liked outrank games they follow. "
                    if liked
                    else ""
                )
                + "Follows outrank similarity; similarity outranks nothing. "
                "A saved game is an explicit interest, below a follow and above "
                "loose similarity. A save is not a follow. "
                "Similarity means theme, setting and genre; sharing a studio "
                "only counts when the viewer follows that studio."
            ),
            "criteria": LEVELS,
        }
        questions[f"similar_{slot}"] = {
            "type": "noul",
            "instructions": (
                "Judge only theme, setting and genre, ignoring who made it. "
                f"Is '{game.title}' clearly similar to "
                + (
                    "a game the viewer liked, a game the viewer follows, "
                    if liked
                    else "a game the viewer follows "
                )
                + "or a game by a studio they follow?"
            ),
            "criteria": {
                "true": (
                    "A fan of that game would see an obvious resemblance "
                    "in theme, setting or genre."
                ),
                "false": "Different theme, setting and genre, or only loosely related.",
            },
        }
        if len(reference_slots) >= 2 and game.title not in references:
            questions[f"closest_{slot}"] = {
                "type": "choice",
                "instructions": (
                    f"Which of these games is '{game.title}' closest to in "
                    "theme, setting and genre?"
                ),
                "criteria": reference_slots,
            }

    started = time.monotonic()
    try:
        response = httpx.post(
            DECISIONS_URL,
            headers={"Authorization": f"Bearer {key}"},
            json={"model": MODEL, "state": state, "questions": questions},
            timeout=TIMEOUT_SECONDS,
        )
    except httpx.HTTPError as exc:
        raise JevUnavailable(f"request failed: {exc}") from exc

    latency_ms = round((time.monotonic() - started) * 1000)
    if response.status_code != 200:
        raise JevUnavailable(f"HTTP {response.status_code}")

    try:
        body = response.json()
        answers = body["answers"]
        scores = {}
        for slot, game in slots.items():
            answer = answers[slot]
            probabilities = answer["probabilities"]
            level = int(max(probabilities, key=lambda i: probabilities[i]))
            closest = None
            closest_probabilities: dict[str, float] = {}
            if f"closest_{slot}" in questions:
                choice = answers[f"closest_{slot}"]
                closest = reference_slots[choice["choice"]]
                closest_probabilities = {
                    reference_slots[k]: float(v) for k, v in choice["probabilities"].items()
                }
            scores[game.key] = JevScore(
                score=float(answer["score"]),
                level=level,
                similar=float(answers[f"similar_{slot}"]["noul"]),
                closest=closest,
                level_probabilities=tuple(
                    float(probabilities.get(str(i), 0.0)) for i in range(len(LEVELS))
                ),
                closest_probabilities=closest_probabilities,
            )
        usage = body.get("usage") or {}
        result = JevResult(
            scores=scores,
            decisions=len(questions),
            latency_ms=latency_ms,
            cost_usd=float(usage.get("cost") or 0.0),
            model=str(body.get("model") or MODEL),
        )
    except (KeyError, TypeError, ValueError) as exc:
        raise JevUnavailable(f"unexpected response shape: {exc}") from exc

    return result
