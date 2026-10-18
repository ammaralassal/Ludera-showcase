"""Discovery feed ranking (CAP-45), informed by the CAP-41 spike.

Three rankers, tried in order:

1. ``jev``      TypeSafe Jev scores every candidate game on a 0–4 scale whose
                levels are our rules (followed game > followed developer >
                similar > loosely related > unrelated). The feed sorts by that
                score, newest first on ties. Jev decides the order.
2. ``rules``    Jev unavailable (no key, timeout, error). Followed game, then
                saved game, then followed developer, then everything else,
                newest first.
3. ``recency``  Viewer follows nothing and has saved nothing. Plain
                ``uploaded_at DESC``.

Reason labels for follows and saves come from the data, never from the
model. A clip says "Because you follow @x" or "Because you saved Y" only
when that row exists. A follow label wins when both are true. "Similar
to ..." needs Jev's yes/no similarity answer and its score to agree, and
names the reference game Jev says it is closest to.

See docs/recommendation-system.md.
"""

from __future__ import annotations

import logging
import time
from collections.abc import Callable
from dataclasses import dataclass, field
from datetime import datetime
from uuid import UUID

from services import jev
from services.jev import CatalogGame, JevResult, JevScore, JevUnavailable

logger = logging.getLogger(__name__)

RANKER_JEV = "jev"
RANKER_RULES = "rules"
RANKER_RECENCY = "recency"

# "Similar to ..." needs both Jev signals to agree: the yes/no similarity
# answer (stable to about ±0.03 per call) and a ranking score above the
# unrelated pack. Tuned on the seed catalog; see docs/recommendation-system.md.
SIMILAR_MIN_PROBABILITY = 0.4
SIMILAR_MIN_SCORE = 1.2

CACHE_TTL_SECONDS = 300
_CACHE_MAX_ENTRIES = 256

Scorer = Callable[[list[str], list[str], list[CatalogGame]], JevResult]


@dataclass(frozen=True)
class RankInput:
    clip_id: UUID
    game_id: UUID
    developer_id: UUID
    uploaded_at: datetime
    developer_username: str
    game_title: str
    game_description: str


@dataclass(frozen=True)
class Viewer:
    """Explicit interests, keyed by id with display names as values."""

    followed_developers: dict[UUID, str]  # user_id -> username
    followed_games: dict[UUID, str]  # game_id -> title
    saved_games: dict[UUID, str] = field(default_factory=dict)  # game_id -> title

    @property
    def follows_anything(self) -> bool:
        return bool(self.followed_developers or self.followed_games)

    @property
    def has_signal(self) -> bool:
        return self.follows_anything or bool(self.saved_games)


@dataclass(frozen=True)
class RankedClip:
    clip_id: UUID
    reason: str | None


@dataclass(frozen=True)
class FeedRanking:
    clips: list[RankedClip]
    ranker: str
    # Set when Jev ranked the feed: the call behind it and whether it came
    # from the cache. Set when it fell back: why.
    jev: JevResult | None = None
    cached: bool = False
    fallback_reason: str | None = None
    references: list[str] = field(default_factory=list)

    @property
    def personalized(self) -> bool:
        return self.ranker != RANKER_RECENCY and any(c.reason for c in self.clips)


_cache: dict[tuple, tuple[float, JevResult]] = {}


def clear_cache() -> None:
    _cache.clear()


def recommend(
    clips: list[RankInput],
    viewer: Viewer,
    scorer: Scorer = jev.score_games,
    fresh: bool = False,
) -> FeedRanking:
    """Rank the whole candidate pool for one viewer. Callers paginate after.

    ``fresh`` skips the cache read so the demo can show a live Jev decision.
    """
    if not viewer.has_signal or not clips:
        return FeedRanking(_by_recency(clips), RANKER_RECENCY)

    references = _references(clips, viewer)
    try:
        result, cached = _cached_scores(clips, viewer, scorer, fresh)
    except JevUnavailable as exc:
        logger.warning("Jev unavailable, using rules ranker: %s", exc)
        return FeedRanking(
            _by_rules(clips, viewer),
            RANKER_RULES,
            fallback_reason=str(exc),
            references=references,
        )

    return FeedRanking(
        _by_jev(clips, viewer, result.scores, references),
        RANKER_JEV,
        jev=result,
        cached=cached,
        references=references,
    )


# ── Rankers ──────────────────────────────────────────────────────────────────


def _by_recency(clips: list[RankInput]) -> list[RankedClip]:
    ordered = sorted(clips, key=lambda c: c.uploaded_at, reverse=True)
    return [RankedClip(c.clip_id, None) for c in ordered]


def _by_rules(clips: list[RankInput], viewer: Viewer) -> list[RankedClip]:
    # Followed game, then a save, then a followed studio. Newest first inside a tier.
    def tier(clip: RankInput) -> int:
        if clip.game_id in viewer.followed_games:
            return 3
        if clip.game_id in viewer.saved_games:
            return 2
        if clip.developer_id in viewer.followed_developers:
            return 1
        return 0

    ordered = sorted(clips, key=lambda c: (tier(c), c.uploaded_at), reverse=True)
    return [RankedClip(c.clip_id, _explicit_reason(c, viewer)) for c in ordered]


def _by_jev(
    clips: list[RankInput],
    viewer: Viewer,
    scores: dict[str, JevScore],
    references: list[str],
) -> list[RankedClip]:
    def score(clip: RankInput) -> float:
        found = scores.get(str(clip.game_id))
        return found.score if found else 0.0

    ordered = sorted(clips, key=lambda c: (score(c), c.uploaded_at), reverse=True)
    ranked = []
    for clip in ordered:
        reason = _explicit_reason(clip, viewer)
        found = scores.get(str(clip.game_id))
        if reason is None and found and _looks_similar(found):
            reason = _similar_reason(viewer, references, found)
        ranked.append(RankedClip(clip.clip_id, reason))
    return ranked


# ── Labels ───────────────────────────────────────────────────────────────────


def _explicit_reason(clip: RankInput, viewer: Viewer) -> str | None:
    if clip.game_id in viewer.followed_games:
        return f"Because you follow {clip.game_title}"
    if clip.game_id in viewer.saved_games:
        return f"Because you saved {clip.game_title}"
    if clip.developer_id in viewer.followed_developers:
        return f"Because you follow @{clip.developer_username}"
    return None


def _looks_similar(found: JevScore) -> bool:
    return found.similar >= SIMILAR_MIN_PROBABILITY and found.score >= SIMILAR_MIN_SCORE


def _similar_reason(viewer: Viewer, references: list[str], found: JevScore) -> str:
    """Name the reference game: Jev's pick, or the only one there is."""
    if found.closest:
        return f"Similar to {found.closest}"
    if len(references) == 1:
        return f"Similar to {references[0]}"
    if viewer.followed_games:
        return "Similar to games you follow"
    if len(viewer.followed_developers) == 1:
        (username,) = viewer.followed_developers.values()
        return f"Similar to games by @{username}"
    return "Similar to studios you follow"


# ── Jev call + cache ─────────────────────────────────────────────────────────


def _references(clips: list[RankInput], viewer: Viewer) -> list[str]:
    return jev.reference_games(
        sorted(viewer.followed_developers.values()),
        sorted(viewer.followed_games.values()),
        _catalog(clips),
    )


def _cached_scores(
    clips: list[RankInput], viewer: Viewer, scorer: Scorer, fresh: bool = False
) -> tuple[JevResult, bool]:
    catalog = _catalog(clips)
    key = (
        frozenset(viewer.followed_developers),
        frozenset(viewer.followed_games),
        frozenset(viewer.saved_games),
        frozenset(game.key for game in catalog),
    )
    now = time.monotonic()
    hit = _cache.get(key)
    if hit and hit[0] > now and not fresh:
        return hit[1], True

    result = scorer(
        sorted(viewer.followed_developers.values()),
        sorted(viewer.followed_games.values()),
        catalog,
        saved_games=sorted(viewer.saved_games.values()),
    )
    if len(_cache) >= _CACHE_MAX_ENTRIES:
        _cache.clear()
    _cache[key] = (now + CACHE_TTL_SECONDS, result)
    return result, False


def _catalog(clips: list[RankInput]) -> list[CatalogGame]:
    """One entry per distinct game. Jev scores games; clips inherit the score."""
    games: dict[UUID, CatalogGame] = {}
    for clip in clips:
        if clip.game_id not in games:
            games[clip.game_id] = CatalogGame(
                key=str(clip.game_id),
                title=clip.game_title,
                developer_username=clip.developer_username,
                description=clip.game_description,
            )
    return sorted(games.values(), key=lambda g: g.key)
