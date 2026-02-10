from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from db.deps import get_db
from models.developer_profile import DeveloperProfile
from models.user import User
from schemas.developer_profile import (
    DeveloperProfileCreate,
    DeveloperProfileUpdate,
    DeveloperProfileResponse,
)

router = APIRouter(prefix="/profiles", tags=["profiles"])


@router.post("/", response_model=DeveloperProfileResponse)
def create_profile(profile: DeveloperProfileCreate, db: Session = Depends(get_db)):
    # Check if user exists
    user = db.query(User).filter(User.user_id == profile.user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    # Check if profile already exists
    existing = db.query(DeveloperProfile).filter(
        DeveloperProfile.user_id == profile.user_id
    ).first()
    if existing:
        raise HTTPException(status_code=400, detail="Profile already exists for this user")

    db_profile = DeveloperProfile(**profile.model_dump())
    db.add(db_profile)
    db.commit()
    db.refresh(db_profile)
    return db_profile


@router.get("/{username}", response_model=DeveloperProfileResponse)
def get_profile(username: str, db: Session = Depends(get_db)):
    # Find user by username
    user = db.query(User).filter(User.username == username).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    # Get profile
    profile = db.query(DeveloperProfile).filter(
        DeveloperProfile.user_id == user.user_id
    ).first()
    if not profile:
        raise HTTPException(status_code=404, detail="Profile not found")

    return profile


@router.put("/{username}", response_model=DeveloperProfileResponse)
def update_profile(
    username: str,
    profile_update: DeveloperProfileUpdate,
    db: Session = Depends(get_db)
):
    # Find user by username
    user = db.query(User).filter(User.username == username).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    # Get profile
    profile = db.query(DeveloperProfile).filter(
        DeveloperProfile.user_id == user.user_id
    ).first()
    if not profile:
        raise HTTPException(status_code=404, detail="Profile not found")

    # Update fields
    update_data = profile_update.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        setattr(profile, field, value)

    db.commit()
    db.refresh(profile)
    return profile
