from fastapi import FastAPI, Depends, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from sqlalchemy.orm import Session

from db.database import SessionLocal, engine
from models import user  # import models to register (any model for testing)
from db.base import Base

app = FastAPI(
    title="PlaceHolderName API",
    description="API",
    version="0.0.1"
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