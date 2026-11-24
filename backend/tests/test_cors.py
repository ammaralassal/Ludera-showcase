import pytest


def _preflight(client, origin):
    return client.options(
        "/health",
        headers={
            "Origin": origin,
            "Access-Control-Request-Method": "GET",
            "Access-Control-Request-Headers": "authorization",
        },
    )


@pytest.mark.parametrize(
    "origin",
    [
        "http://localhost:3000",  # next dev
        "http://127.0.0.1:3000",  # e2e
        "http://127.0.0.1:53124",  # desktop app's bundled server (random port)
    ],
)
def test_loopback_origins_are_allowed(client, origin):
    response = _preflight(client, origin)

    assert response.status_code == 200
    assert response.headers["access-control-allow-origin"] == origin


@pytest.mark.parametrize(
    "origin",
    [
        "https://evil.example.com",
        "http://localhost.evil.example.com",
        "https://127.0.0.1.evil.example.com",
    ],
)
def test_unknown_origins_are_rejected(client, origin):
    response = _preflight(client, origin)

    assert "access-control-allow-origin" not in response.headers
