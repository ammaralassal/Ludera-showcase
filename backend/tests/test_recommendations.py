"""Unit tests for the discovery ranker (CAP-45). No network, no database.

Run: cd backend && uv run pytest tests/test_recommendations.py
"""

from __future__ import annotations

from datetime import datetime, timedelta
from uuid import uuid4

import httpx
import pytest

from services import jev
from services import recommendations as rec
from services.jev import CatalogGame, JevResult, JevScore, JevUnavailable
from services.recommendations import RankInput, Viewer, recommend

T0 = datetime(2026, 9, 1)

DEV_NEON, DEV_AURORA, DEV_EMBER = uuid4(), uuid4(), uuid4()
GLYPH, CIRCUIT, STARFALL, GREENHOUSE = uuid4(), uuid4(), uuid4(), uuid4()


def clip(game_id, developer_id, title, username, age_days):
    return RankInput(
        clip_id=uuid4(),
        game_id=game_id,
        developer_id=developer_id,
        uploaded_at=T0 - timedelta(days=age_days),
        developer_username=username,
        game_title=title,
        game_description=f"{title} description",
    )


# Newest first by upload: greenhouse, starfall, circuit, glyph.
GLYPH_CLIP = clip(GLYPH, DEV_NEON, "Glyph Quest", "neon_games", 4)
CIRCUIT_CLIP = clip(CIRCUIT, DEV_NEON, "Circuit Breaker", "neon_games", 3)
STARFALL_CLIP = clip(STARFALL, DEV_AURORA, "Starfall Valley", "aurora_studio", 2)
GREENHOUSE_CLIP = clip(GREENHOUSE, DEV_EMBER, "Greenhouse", "ember_works", 1)
POOL = [GLYPH_CLIP, CIRCUIT_CLIP, STARFALL_CLIP, GREENHOUSE_CLIP]

VIEWER_A = Viewer(
    followed_developers={DEV_NEON: "neon_games"},
    followed_games={GLYPH: "Glyph Quest"},
)

# Shaped like live Jev runs for viewer A (see docs/recommendation-system.md).
SCORES_A = {
    str(GLYPH): JevScore(4.0, jev.LEVEL_FOLLOWED_GAME, similar=0.2),
    str(CIRCUIT): JevScore(3.04, jev.LEVEL_FOLLOWED_DEVELOPER, similar=0.19),
    str(STARFALL): JevScore(1.28, jev.LEVEL_LOOSE, similar=0.53, closest="Glyph Quest"),
    str(GREENHOUSE): JevScore(0.3, jev.LEVEL_UNRELATED, similar=0.1),
}


class FakeScorer:
    def __init__(self, scores=None, error=None):
        self.scores = scores or {}
        self.error = error
        self.calls = 0

    def __call__(self, developers, games, catalog, saved_games=None):
        self.calls += 1
        if self.error:
            raise self.error
        return JevResult(self.scores, decisions=3 * len(catalog), latency_ms=250, cost_usd=0.0001)


@pytest.fixture(autouse=True)
def _fresh_cache():
    rec.clear_cache()
    yield
    rec.clear_cache()


def ids(ranking):
    return [c.clip_id for c in ranking.clips]


def reasons(ranking):
    return {c.clip_id: c.reason for c in ranking.clips}


# ── recency fallback ─────────────────────────────────────────────────────────


def test_viewer_with_no_follows_gets_recency_and_no_jev_call():
    scorer = FakeScorer(SCORES_A)
    ranking = recommend(POOL, Viewer({}, {}), scorer)

    assert ranking.ranker == rec.RANKER_RECENCY
    assert ids(ranking) == [c.clip_id for c in reversed(POOL)]
    assert not ranking.personalized
    assert scorer.calls == 0


def test_empty_pool():
    ranking = recommend([], VIEWER_A, FakeScorer(SCORES_A))
    assert ranking.clips == []
    assert ranking.ranker == rec.RANKER_RECENCY


# ── Jev ranker ───────────────────────────────────────────────────────────────


def test_jev_score_decides_order_over_recency():
    ranking = recommend(POOL, VIEWER_A, FakeScorer(SCORES_A))

    assert ranking.ranker == rec.RANKER_JEV
    assert ids(ranking) == [
        GLYPH_CLIP.clip_id,
        CIRCUIT_CLIP.clip_id,
        STARFALL_CLIP.clip_id,
        GREENHOUSE_CLIP.clip_id,
    ]
    assert ranking.personalized


def test_jev_reasons_come_from_follow_data_and_similar_level():
    got = reasons(recommend(POOL, VIEWER_A, FakeScorer(SCORES_A)))

    assert got[GLYPH_CLIP.clip_id] == "Because you follow Glyph Quest"
    assert got[CIRCUIT_CLIP.clip_id] == "Because you follow @neon_games"
    assert got[STARFALL_CLIP.clip_id] == "Similar to Glyph Quest"
    assert got[GREENHOUSE_CLIP.clip_id] is None


def test_jev_cannot_invent_a_follow_label():
    # Jev puts an unfollowed game at the "followed game" level.
    scores = dict(SCORES_A)
    scores[str(GREENHOUSE)] = JevScore(
        4.0, jev.LEVEL_FOLLOWED_GAME, similar=0.9, closest="Glyph Quest"
    )
    got = reasons(recommend(POOL, VIEWER_A, FakeScorer(scores)))

    assert got[GREENHOUSE_CLIP.clip_id] == "Similar to Glyph Quest"


def test_similar_label_needs_both_jev_signals():
    scores = dict(SCORES_A)
    # High rank from a shared studio, but Jev says it is not similar.
    scores[str(STARFALL)] = JevScore(1.65, jev.LEVEL_SIMILAR, similar=0.07)
    # Similar-ish answer, but ranked down with the unrelated pack.
    scores[str(GREENHOUSE)] = JevScore(1.1, jev.LEVEL_LOOSE, similar=0.45)
    got = reasons(recommend(POOL, VIEWER_A, FakeScorer(scores)))

    assert got[STARFALL_CLIP.clip_id] is None
    assert got[GREENHOUSE_CLIP.clip_id] is None

    scores[str(GREENHOUSE)] = JevScore(1.2, jev.LEVEL_LOOSE, similar=0.4)
    got = reasons(recommend(POOL, Viewer({}, {GLYPH: "Glyph Quest"}), FakeScorer(scores)))

    assert got[GREENHOUSE_CLIP.clip_id] == "Similar to Glyph Quest"


def test_similar_label_uses_jevs_closest_pick():
    viewer = Viewer({}, {GLYPH: "Glyph Quest", CIRCUIT: "Circuit Breaker"})
    got = reasons(recommend(POOL, viewer, FakeScorer(SCORES_A)))

    assert got[STARFALL_CLIP.clip_id] == "Similar to Glyph Quest"


def test_similar_label_falls_back_to_generic_text_without_a_pick():
    scores = dict(SCORES_A)
    scores[str(STARFALL)] = JevScore(1.28, jev.LEVEL_LOOSE, similar=0.53)

    several_games = Viewer({}, {GLYPH: "Glyph Quest", CIRCUIT: "Circuit Breaker"})
    got = reasons(recommend(POOL, several_games, FakeScorer(scores)))
    assert got[STARFALL_CLIP.clip_id] == "Similar to games you follow"

    # @neon_games has two games in the pool, so there is no single reference.
    one_studio = Viewer({DEV_NEON: "neon_games"}, {})
    got = reasons(recommend(POOL, one_studio, FakeScorer(scores)))
    assert got[STARFALL_CLIP.clip_id] == "Similar to games by @neon_games"

    two_studios = Viewer({DEV_NEON: "neon_games", DEV_EMBER: "ember_works"}, {})
    got = reasons(recommend(POOL, two_studios, FakeScorer(scores)))
    assert got[STARFALL_CLIP.clip_id] == "Similar to studios you follow"


def test_studio_only_viewer_gets_similar_to_the_studios_game():
    # Follows only @aurora_studio, whose one game in the pool is Starfall.
    viewer = Viewer({DEV_AURORA: "aurora_studio"}, {})
    scores = dict(SCORES_A)
    scores[str(GLYPH)] = JevScore(1.5, jev.LEVEL_SIMILAR, similar=0.6)
    got = reasons(recommend(POOL, viewer, FakeScorer(scores)))

    assert got[STARFALL_CLIP.clip_id] == "Because you follow @aurora_studio"
    assert got[GLYPH_CLIP.clip_id] == "Similar to Starfall Valley"


def test_reference_games_are_follows_then_studio_games():
    catalog = [
        CatalogGame("a", "Tide Keeper", "aurora_studio", ""),
        CatalogGame("b", "Starfall Valley", "aurora_studio", ""),
        CatalogGame("c", "Glyph Quest", "neon_games", ""),
    ]
    assert jev.reference_games(["aurora_studio"], ["Glyph Quest"], catalog) == [
        "Glyph Quest",
        "Starfall Valley",
        "Tide Keeper",
    ]


def test_ties_and_unscored_games_fall_back_to_newest_first():
    scores = {str(GLYPH): JevScore(1.0, 1), str(CIRCUIT): JevScore(1.0, 1)}
    ranking = recommend(POOL, VIEWER_A, FakeScorer(scores))

    # circuit is newer than glyph; the two unscored games (0.0) trail, newest first.
    assert ids(ranking) == [
        CIRCUIT_CLIP.clip_id,
        GLYPH_CLIP.clip_id,
        GREENHOUSE_CLIP.clip_id,
        STARFALL_CLIP.clip_id,
    ]


def test_scores_are_cached_per_follow_set():
    scorer = FakeScorer(SCORES_A)
    recommend(POOL, VIEWER_A, scorer)
    recommend(POOL, VIEWER_A, scorer)
    assert scorer.calls == 1

    recommend(POOL, Viewer({DEV_EMBER: "ember_works"}, {}), scorer)
    assert scorer.calls == 2


def test_catalog_has_one_entry_per_game():
    seen = []

    def scorer(developers, games, catalog, saved_games=None):
        seen.extend(catalog)
        return JevResult({})

    extra = clip(GLYPH, DEV_NEON, "Glyph Quest", "neon_games", 0)
    recommend(POOL + [extra], VIEWER_A, scorer)

    assert sorted(g.title for g in seen) == [
        "Circuit Breaker",
        "Glyph Quest",
        "Greenhouse",
        "Starfall Valley",
    ]


# ── rules fallback ───────────────────────────────────────────────────────────


def test_jev_unavailable_falls_back_to_rules():
    scorer = FakeScorer(error=JevUnavailable("HTTP 402"))
    viewer = Viewer({DEV_AURORA: "aurora_studio"}, {GLYPH: "Glyph Quest"})
    ranking = recommend(POOL, viewer, scorer)

    assert ranking.ranker == rec.RANKER_RULES
    # followed game > followed developer > newest of the rest (Jev's precedence)
    assert ids(ranking) == [
        GLYPH_CLIP.clip_id,
        STARFALL_CLIP.clip_id,
        GREENHOUSE_CLIP.clip_id,
        CIRCUIT_CLIP.clip_id,
    ]
    got = reasons(ranking)
    assert got[STARFALL_CLIP.clip_id] == "Because you follow @aurora_studio"
    assert got[GLYPH_CLIP.clip_id] == "Because you follow Glyph Quest"


def test_ranking_reports_the_call_and_whether_it_was_cached():
    scorer = FakeScorer(SCORES_A)
    first = recommend(POOL, VIEWER_A, scorer)
    second = recommend(POOL, VIEWER_A, scorer)
    fresh = recommend(POOL, VIEWER_A, scorer, fresh=True)

    assert (first.cached, second.cached, fresh.cached) == (False, True, False)
    assert scorer.calls == 2
    assert first.jev.latency_ms == 250
    assert first.references == ["Glyph Quest", "Circuit Breaker"]


def test_a_save_alone_ranks_that_game_and_names_it():
    scorer = FakeScorer(error=JevUnavailable("down"))
    viewer = Viewer({}, {}, saved_games={STARFALL: "Starfall Valley"})
    ranking = recommend(POOL, viewer, scorer)

    assert ranking.ranker == rec.RANKER_RULES
    assert ranking.personalized
    assert ids(ranking) == [
        STARFALL_CLIP.clip_id,
        GREENHOUSE_CLIP.clip_id,
        CIRCUIT_CLIP.clip_id,
        GLYPH_CLIP.clip_id,
    ]
    got = reasons(ranking)
    assert got[STARFALL_CLIP.clip_id] == "Because you saved Starfall Valley"
    assert got[GREENHOUSE_CLIP.clip_id] is None


def test_a_follow_outranks_a_save_and_keeps_the_follow_label():
    viewer = Viewer(
        {},
        {GLYPH: "Glyph Quest"},
        saved_games={GLYPH: "Glyph Quest", STARFALL: "Starfall Valley"},
    )
    ranking = recommend(POOL, viewer, FakeScorer(error=JevUnavailable("down")))

    assert ids(ranking)[:2] == [GLYPH_CLIP.clip_id, STARFALL_CLIP.clip_id]
    got = reasons(ranking)
    assert got[GLYPH_CLIP.clip_id] == "Because you follow Glyph Quest"
    assert got[STARFALL_CLIP.clip_id] == "Because you saved Starfall Valley"


def test_saved_games_reach_jev_and_the_save_label_wins():
    seen = {}

    def scorer(developers, games, catalog, saved_games=None):
        seen["saved"] = saved_games
        return JevResult(SCORES_A)

    viewer = Viewer({}, {}, saved_games={STARFALL: "Starfall Valley"})
    ranking = recommend(POOL, viewer, scorer)

    assert seen["saved"] == ["Starfall Valley"]
    assert ranking.ranker == rec.RANKER_JEV
    assert reasons(ranking)[STARFALL_CLIP.clip_id] == "Because you saved Starfall Valley"


def test_a_different_library_is_a_different_jev_call():
    scorer = FakeScorer(SCORES_A)
    recommend(POOL, Viewer({}, {}, {STARFALL: "Starfall Valley"}), scorer)
    recommend(POOL, Viewer({}, {}, {STARFALL: "Starfall Valley"}), scorer)
    assert scorer.calls == 1

    recommend(POOL, Viewer({}, {}, {GLYPH: "Glyph Quest"}), scorer)
    assert scorer.calls == 2


def test_client_sends_saved_games(monkeypatch):
    def fake_post(url, headers, json, timeout):
        assert json["state"]["viewer"]["saved_games"] == ["Starfall Valley"]
        assert "A save is not a follow" in json["questions"]["g0"]["instructions"]
        return httpx.Response(
            200,
            json={
                "answers": {
                    "g0": {
                        "type": "score",
                        "score": 2.2,
                        "probabilities": {"2": 1.0},
                    },
                    "similar_g0": {"type": "noul", "noul": 0.1},
                }
            },
        )

    monkeypatch.setattr(jev.httpx, "post", fake_post)
    scores = jev.score_games(
        [], [], CATALOG, api_key="k", saved_games=["Starfall Valley"]
    ).scores
    assert scores["some-uuid"].score == 2.2


def test_likes_alone_put_that_clip_first():
    viewer = Viewer(
        {},
        {},
        liked_clips={GREENHOUSE_CLIP.clip_id: "Greenhouse"},
        liked_games={GREENHOUSE: "Greenhouse"},
    )
    ranking = recommend(POOL, viewer, FakeScorer(SCORES_A))

    assert ranking.ranker == rec.RANKER_JEV
    assert ids(ranking)[0] == GREENHOUSE_CLIP.clip_id
    assert reasons(ranking)[GREENHOUSE_CLIP.clip_id] == "Because you liked Greenhouse"
    assert ranking.personalized


def test_rules_fallback_puts_a_liked_clip_above_a_followed_game():
    viewer = Viewer(
        {},
        {GLYPH: "Glyph Quest"},
        liked_clips={GREENHOUSE_CLIP.clip_id: "Greenhouse"},
        liked_games={GREENHOUSE: "Greenhouse"},
    )
    ranking = recommend(POOL, viewer, FakeScorer(error=JevUnavailable("down")))

    assert ranking.ranker == rec.RANKER_RULES
    assert ids(ranking)[:2] == [GREENHOUSE_CLIP.clip_id, GLYPH_CLIP.clip_id]
    assert reasons(ranking)[GLYPH_CLIP.clip_id] == "Because you follow Glyph Quest"


def test_another_clip_of_a_liked_game_ranks_under_the_liked_clip():
    newer = clip(GREENHOUSE, DEV_EMBER, "Greenhouse", "ember_works", 0)
    viewer = Viewer(
        {},
        {},
        liked_clips={GREENHOUSE_CLIP.clip_id: "Greenhouse"},
        liked_games={GREENHOUSE: "Greenhouse"},
    )
    ranking = recommend(
        POOL + [newer], viewer, FakeScorer(error=JevUnavailable("down"))
    )

    assert ids(ranking)[:2] == [GREENHOUSE_CLIP.clip_id, newer.clip_id]
    assert reasons(ranking)[newer.clip_id] == "Because you liked Greenhouse"


def test_different_like_sets_do_not_share_a_jev_cache():
    scorer = FakeScorer(SCORES_A)
    recommend(POOL, VIEWER_A, scorer)
    liked = Viewer(
        VIEWER_A.followed_developers,
        VIEWER_A.followed_games,
        liked_games={GREENHOUSE: "Greenhouse"},
    )
    recommend(POOL, liked, scorer)

    assert scorer.calls == 2


def test_fallback_reports_why():
    ranking = recommend(POOL, VIEWER_A, FakeScorer(error=JevUnavailable("HTTP 402")))
    assert ranking.fallback_reason == "HTTP 402"
    assert ranking.jev is None


def test_failed_jev_call_is_not_cached():
    failing = FakeScorer(error=JevUnavailable("timeout"))
    recommend(POOL, VIEWER_A, failing)

    working = FakeScorer(SCORES_A)
    assert recommend(POOL, VIEWER_A, working).ranker == rec.RANKER_JEV


# ── Jev client ───────────────────────────────────────────────────────────────

CATALOG = [CatalogGame("some-uuid", "Glyph Quest", "neon_games", "Ancient glyphs.")]


def test_client_without_key_is_unavailable(monkeypatch):
    monkeypatch.delenv("JEV_API_KEY", raising=False)
    with pytest.raises(JevUnavailable):
        jev.score_games([], [], CATALOG)


def test_client_parses_score_answers(monkeypatch):
    def fake_post(url, headers, json, timeout):
        assert json["model"] == jev.MODEL
        # Positional keys, not the caller's game keys.
        assert json["questions"]["g0"]["criteria"] == jev.LEVELS
        assert json["questions"]["similar_g0"]["type"] == "noul"
        assert json["state"]["catalog"]["g0"]["title"] == "Glyph Quest"
        return httpx.Response(
            200,
            json={
                "answers": {
                    "g0": {
                        "type": "score",
                        "score": 3.9,
                        "probabilities": {"0": 0, "1": 0, "2": 0, "3": 0.1, "4": 0.9},
                    },
                    "similar_g0": {"type": "noul", "noul": 0.12},
                }
            },
        )

    monkeypatch.setattr(jev.httpx, "post", fake_post)
    scores = jev.score_games(["neon_games"], ["Glyph Quest"], CATALOG, api_key="k").scores

    assert scores == {
        "some-uuid": JevScore(
            3.9, 4, similar=0.12, level_probabilities=(0.0, 0.0, 0.0, 0.1, 0.9)
        )
    }


def test_client_asks_which_reference_game_is_closest(monkeypatch):
    catalog = [
        CatalogGame("u1", "Glyph Quest", "neon_games", "Ancient glyphs."),
        CatalogGame("u2", "Circuit Breaker", "neon_games", "Rogue AI."),
        CatalogGame("u3", "Starfall Valley", "aurora_studio", "Ancient ruins."),
    ]

    def fake_post(url, headers, json, timeout):
        questions = json["questions"]
        # Titles sort: Circuit Breaker g0, Glyph Quest g1, Starfall Valley g2.
        # References are Glyph (followed) then Circuit (studio): r0, r1.
        assert json["state"]["viewer"]["games_by_followed_studios"] == ["Circuit Breaker"]
        assert "closest_g0" not in questions and "closest_g1" not in questions
        assert questions["closest_g2"]["criteria"] == {
            "r0": "Glyph Quest",
            "r1": "Circuit Breaker",
        }
        level = {"type": "score", "score": 1.0, "probabilities": {"1": 1.0}}
        noul = {"type": "noul", "noul": 0.5}
        return httpx.Response(
            200,
            json={
                "answers": {
                    **{f"g{i}": level for i in range(3)},
                    **{f"similar_g{i}": noul for i in range(3)},
                    "closest_g2": {
                        "type": "choice",
                        "choice": "r0",
                        "probabilities": {"r0": 0.8, "r1": 0.2},
                    },
                }
            },
        )

    monkeypatch.setattr(jev.httpx, "post", fake_post)
    scores = jev.score_games(["neon_games"], ["Glyph Quest"], catalog, api_key="k").scores

    assert scores["u3"].closest == "Glyph Quest"
    assert scores["u3"].closest_probabilities == {"Glyph Quest": 0.8, "Circuit Breaker": 0.2}
    assert scores["u1"].closest is None


@pytest.mark.parametrize(
    "response",
    [
        httpx.Response(402, json={"error": "no credits"}),
        httpx.Response(200, json={"answers": {}}),
    ],
)
def test_client_errors_become_unavailable(monkeypatch, response):
    monkeypatch.setattr(jev.httpx, "post", lambda *a, **k: response)
    with pytest.raises(JevUnavailable):
        jev.score_games([], [], CATALOG, api_key="k")


def test_client_network_error_becomes_unavailable(monkeypatch):
    def boom(*args, **kwargs):
        raise httpx.ConnectTimeout("slow")

    monkeypatch.setattr(jev.httpx, "post", boom)
    with pytest.raises(JevUnavailable):
        jev.score_games([], [], CATALOG, api_key="k")
