import os
from contextlib import asynccontextmanager

from dotenv import load_dotenv

# Load environment variables before anything else
load_dotenv()

from fastapi import FastAPI, Depends, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from sqlalchemy.orm import Session

from db.database import SessionLocal, engine
from db.base import Base
from db.deps import get_db
from db.migrations import run_migrations
from core.security import require_jwt_secret

# Import all models to register them with Base (order matters for FK resolution)
from models import user, game, role, follows, user_roles, users_game_list, video_clip, developer_profile, user_profile, post, comment, clip_watch, clip_like, clip_analytics, notification, donation, password_reset_token  # noqa: F401

# Routers
from routers import videos as videos_router
from routers import profiles, users, games, homepage, follows, user_profiles, posts, comments, library, notifications
from routers import auth as auth_router
from routers import admin as admin_router
from routers import watch as watch_router
from routers import likes as likes_router
from routers import analytics as analytics_router
from routers import following_feed as following_feed_router
from routers import donations as donations_router
from routers import account as account_router

from seed import seed_admin_user, seed_demo_viewer, seed_homepage_data, upgrade_legacy_seed_passwords
from seed_demo_content import seed_demo_content

def seed_roles(db: Session):
    """Seed default roles if they don't exist."""
    default_roles = [
        {"role_id": 1, "role_name": "Player", "description": "Regular player account"},
        {"role_id": 2, "role_name": "Developer", "description": "Game developer account"},
        {"role_id": 3, "role_name": "Admin", "description": "Administrator account"},
    ]
    for role_data in default_roles:
        existing = db.query(role.Role).filter_by(role_id=role_data["role_id"]).first()
        if not existing:
            db.add(role.Role(**role_data))
    db.commit()


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup: fail fast if login tokens can't be signed, then create tables and seed data
    require_jwt_secret()
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        upgrade_legacy_seed_passwords(db)
        run_migrations(db)
        seed_roles(db)
        seed_admin_user(db)
        seed_homepage_data(db)
        seed_demo_viewer(db)
        seed_demo_content(db)
    finally:
        db.close()
    yield
    # Shutdown: nothing to do


app = FastAPI(
    title="PlaceHolderName API",
    description="API",
    version="0.0.1",
    lifespan=lifespan
)

# CORS
# Hosted frontends (e.g. the Cloudflare Pages URL) come from CORS_ORIGINS,
# comma-separated. Loopback on any port is always allowed: that covers local
# dev (localhost:3000) and the desktop app, whose bundled Next server runs on
# http://127.0.0.1:<random port>.
CORS_ORIGINS = [o.strip().rstrip("/") for o in os.getenv("CORS_ORIGINS", "").split(",") if o.strip()]
LOOPBACK_ORIGIN_REGEX = r"^http://(localhost|127\.0\.0\.1)(:\d+)?$"

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_origin_regex=LOOPBACK_ORIGIN_REGEX,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(videos_router.router)
app.include_router(watch_router.router)
app.include_router(likes_router.router)
app.include_router(analytics_router.router)


@app.get("/")
async def root():
    return {"message": "Test"}

@app.get("/health")
async def health_check():
    return {"status": "healthy"}

@app.get("/health/db")
def db_health(db: Session = Depends(get_db)):
    """
    Test Neon DB connection and return number of users.
    """
    try:
        count = db.query(user.User).count()
        return {"db_status": "connected", "users_count": count}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"DB error: {e}")

# Include routers
app.include_router(auth_router.router)
app.include_router(account_router.router)
app.include_router(profiles.router)
app.include_router(user_profiles.router)
app.include_router(users.router)
app.include_router(games.router)
app.include_router(homepage.router)
app.include_router(follows.router)
app.include_router(posts.router)
app.include_router(comments.router)
app.include_router(library.router)
app.include_router(notifications.router)
app.include_router(following_feed_router.router)
app.include_router(admin_router.router)
app.include_router(donations_router.router)
