"""TypeSafe Jev client for discovery ranking (CAP-41 / CAP-45).

Jev is a typed-decision model served through OpenRouter's Decisions API.
For each candidate game we ask two questions in the same request:

- ``score``: where the game sits on LEVELS, which encode our recommendation
  rules. The feed sorts by the weighted score.
- ``noul`` (yes/no): is the game clearly similar in theme, setting or genre to
  a game the viewer follows? Much more stable run to run than the score, so
  it gates the "Similar to ..." label.

The client never raises past ``JevUnavailable``. Callers treat that as
"use the rules ranker instead".
"""

from __future__ import annotations

import logging
import os
from dataclasses import dataclass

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
    "Loosely related in theme or genre to a game the viewer follows.",
    "Clearly similar in theme or genre to a game the viewer follows.",
    "Made by a developer the viewer follows.",
    "Is a game the viewer follows.",
]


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
    similar: float = 0.0  # P(clearly similar to a followed game), 0.0 – 1.0


def _similar_key(game_key: str) -> str:
    return f"similar_{game_key}"


def score_games(
    followed_developers: list[str],
    followed_games: list[str],
    catalog: list[CatalogGame],
    api_key: str | None = None,
) -> dict[str, JevScore]:
    """Score every catalog game for one viewer in a single Jev call."""
    key = api_key or os.getenv("JEV_API_KEY")
    if not key:
        raise JevUnavailable("JEV_API_KEY is not set")
    if not catalog:
        return {}

    # Same request on every machine: games in title order under positional
    # keys. Database UUIDs differ per install and their order nudged the
    # borderline answers.
    slots = {
        f"g{i}": game
        for i, game in enumerate(sorted(catalog, key=lambda g: (g.title, g.key)))
    }

    state = {
        "viewer": {
            "follows_developers": [f"@{name}" for name in followed_developers],
            "follows_games": followed_games,
        },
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
                "Follows outrank similarity; similarity outranks nothing. "
                "Similarity means theme, setting and genre; sharing a studio "
                "only counts when the viewer follows that studio."
            ),
            "criteria": LEVELS,
        }
        questions[_similar_key(slot)] = {
            "type": "noul",
            "instructions": (
                "Judge only theme, setting and genre, ignoring who made it. "
                f"Is '{game.title}' clearly similar to a game the viewer follows?"
            ),
            "criteria": {
                "true": (
                    "A fan of the followed game would see an obvious resemblance "
                    "in theme, setting or genre."
                ),
                "false": "Different theme, setting and genre, or only loosely related.",
            },
        }

    try:
        response = httpx.post(
            DECISIONS_URL,
            headers={"Authorization": f"Bearer {key}"},
            json={"model": MODEL, "state": state, "questions": questions},
            timeout=TIMEOUT_SECONDS,
        )
    except httpx.HTTPError as exc:
        raise JevUnavailable(f"request failed: {exc}") from exc

    if response.status_code != 200:
        raise JevUnavailable(f"HTTP {response.status_code}")

    try:
        answers = response.json()["answers"]
        scores = {}
        for slot, game in slots.items():
            answer = answers[slot]
            probabilities = answer["probabilities"]
            level = int(max(probabilities, key=lambda i: probabilities[i]))
            scores[game.key] = JevScore(
                score=float(answer["score"]),
                level=level,
                similar=float(answers[_similar_key(slot)]["noul"]),
            )
    except (KeyError, TypeError, ValueError) as exc:
        raise JevUnavailable(f"unexpected response shape: {exc}") from exc

    return scores
