"""
Shared test setup for the backend.

Every test gets:
- a clean test database (all tables emptied, roles re-seeded)
- `client`: a TestClient for calling the API
- `make_user` / `make_game` / `make_clip`: helpers to create test data
- `auth_headers`: the ONE place that decides how a test "logs in"
  (a real signed JWT in an `Authorization: Bearer` header)
"""

import os
import uuid

# Always use the test database, never the dev DB or Neon.
# This must happen BEFORE the app is imported.
os.environ["DATABASE_URL"] = os.getenv(
    "TEST_DATABASE_URL",
    "postgresql://capstone:capstone@localhost:5432/capstone_test",
)
if "test" not in os.environ["DATABASE_URL"]:
    raise RuntimeError("Refusing to run tests: DATABASE_URL is not a test database.")

# A fixed signing key for test tokens (never the real one from .env).
os.environ["JWT_SECRET_KEY"] = "test-only-jwt-secret-key-not-for-real-use"

# Storage settings for tests: a made-up bucket and keys. Signing a playback URL is
# a local calculation, so no request ever leaves the machine. This must also
# happen BEFORE the app is imported, because services/s3.py reads these at import.
os.environ["S3_BUCKET_NAME"] = "test-clips"
os.environ["S3_CLIPS_PREFIX"] = "clips"
os.environ["S3_PRESIGNED_URL_EXPIRY"] = "3600"
os.environ["AWS_ACCESS_KEY_ID"] = "test-access-key"
os.environ["AWS_SECRET_ACCESS_KEY"] = "test-secret-key"
os.environ["AWS_REGION"] = "us-east-1"
os.environ["AWS_ENDPOINT_URL"] = "https://storage.test.invalid"

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text

from core.security import create_access_token, hash_password
from db.base import Base
from db.database import SessionLocal, engine
from main import app
from models.game import Game
from models.role import Role
from models.user import User
from models.user_roles import UserRole
from models.video_clip import VideoClip

PLAYER_ROLE_ID = 1
DEVELOPER_ROLE_ID = 2
ADMIN_ROLE_ID = 3


@pytest.fixture(scope="session", autouse=True)
def create_tables():
    """Build all tables once at the start, remove them at the end."""
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    yield
    Base.metadata.drop_all(bind=engine)


@pytest.fixture(autouse=True)
def clean_database():
    """Empty every table before each test, then add the three roles back."""
    table_names = ", ".join(t.name for t in Base.metadata.sorted_tables)
    with engine.begin() as conn:
        conn.execute(text(f"TRUNCATE {table_names} CASCADE"))
    with SessionLocal() as session:
        session.add_all([
            Role(role_id=1, role_name="Player"),
            Role(role_id=2, role_name="Developer"),
            Role(role_id=3, role_name="Admin"),
        ])
        session.commit()


@pytest.fixture
def db():
    session = SessionLocal()
    yield session
    session.close()


@pytest.fixture
def client():
    return TestClient(app)


@pytest.fixture
def make_user(db):
    def _make_user(username="player", developer=False, admin=False, password="password123"):
        user = User(
            username=username,
            email=f"{username}@test.dev",
            password_hash=hash_password(password),
        )
        db.add(user)
        db.commit()
        db.add(UserRole(user_id=user.user_id, role_id=PLAYER_ROLE_ID))
        if developer:
            db.add(UserRole(user_id=user.user_id, role_id=DEVELOPER_ROLE_ID))
        if admin:
            db.add(UserRole(user_id=user.user_id, role_id=ADMIN_ROLE_ID))
        db.commit()
        db.refresh(user)
        return user

    return _make_user


@pytest.fixture
def make_game(db):
    def _make_game(
        developer, title="Test Game", approval_status="approved", platform="PC", genre=None
    ):
        game = Game(
            developer_id=developer.user_id,
            title=title,
            platform=platform,
            genre=genre,
            status="in_development",
            approval_status=approval_status,
        )
        db.add(game)
        db.commit()
        db.refresh(game)
        return game

    return _make_game


@pytest.fixture
def auth_headers():
    """How a test acts as a signed-in user: a real token in a Bearer header."""
    def _auth_headers(user):
        token = create_access_token(user.user_id, role="player")
        return {"Authorization": f"Bearer {token}"}

    return _auth_headers


@pytest.fixture
def make_clip(db):
    def _make_clip(game, title="Test Clip", status="active", uploaded_at=None):
        clip = VideoClip(
            game_id=game.game_id,
            developer_id=game.developer_id,
            title=title,
            s3_key=f"clips/{uuid.uuid4()}/gameplay.mp4",
            playback_url="https://example.com/clip.mp4",
            file_size_bytes=1000,
            duration_seconds=30,
            status=status,
        )
        if uploaded_at is not None:
            clip.uploaded_at = uploaded_at
        db.add(clip)
        db.commit()
        db.refresh(clip)
        return clip

    return _make_clip