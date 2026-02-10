from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from db.deps import get_db
from models.user import User
from models.user_roles import UserRole
from schemas.user import UserCreate, UserResponse

router = APIRouter(prefix="/users", tags=["users"])


@router.post("/", response_model=UserResponse)
def create_user(user_data: UserCreate, db: Session = Depends(get_db)):
    """Create a new user (simple registration for demo)."""
    # Check if username exists
    if db.query(User).filter(User.username == user_data.username).first():
        raise HTTPException(status_code=400, detail="Username already taken")

    # Check if email exists
    if db.query(User).filter(User.email == user_data.email).first():
        raise HTTPException(status_code=400, detail="Email already registered")

    # Create user (password stored as-is for demo - in production, hash it!)
    db_user = User(
        username=user_data.username,
        email=user_data.email,
        password_hash=user_data.password,  # NOT secure - demo only
        is_active=True,
    )
    db.add(db_user)
    db.commit()
    db.refresh(db_user)

    # Optionally assign Developer role (role_id=2)
    if user_data.is_developer:
        user_role = UserRole(user_id=db_user.user_id, role_id=2)
        db.add(user_role)
        db.commit()

    return db_user


@router.get("/{username}", response_model=UserResponse)
def get_user(username: str, db: Session = Depends(get_db)):
    """Get user by username."""
    user = db.query(User).filter(User.username == username).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    return user


@router.get("/", response_model=list[UserResponse])
def list_users(db: Session = Depends(get_db)):
    """List all users (demo endpoint)."""
    return db.query(User).all()
