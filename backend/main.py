from contextlib import asynccontextmanager

from dotenv import load_dotenv

# Load environment variables before anything else
load_dotenv()

from fastapi import FastAPI, Depends, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from sqlalchemy.orm import Session

from db.database import SessionLocal, engine
from db.base import Base

# Import all models to register them with Base (order matters for FK resolution)
from models import user, game, role, follows, user_roles, users_game_list, video_clip, developer_profile  # noqa: F401

# Routers
from routers import videos as videos_router
from routers import profiles, users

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
    # Startup: create tables and seed data
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        seed_roles(db)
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
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# DB session dependency
def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

app.include_router(videos_router.router)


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

@app.get("/health/env")
async def env_check():
    """Check if environment variables are loaded."""
    import os
    return {
        "AWS_ACCESS_KEY_ID": os.getenv("AWS_ACCESS_KEY_ID", "NOT_SET"),
        "AWS_ENDPOINT_URL": os.getenv("AWS_ENDPOINT_URL", "NOT_SET"),
        "S3_BUCKET_NAME": os.getenv("S3_BUCKET_NAME", "NOT_SET"),
    }

# Include routers
app.include_router(profiles.router)
app.include_router(users.router)
