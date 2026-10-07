from pydantic import BaseModel, EmailStr
from uuid import UUID
from datetime import datetime

class UserCreate(BaseModel):
    username: str
    email: EmailStr
    password: str   # hashed before it is stored
    is_developer: bool = False  # If true, assigns Developer role

class UserResponse(BaseModel):
    user_id: UUID
    username: str
    email: EmailStr
    is_active: bool
    created_at: datetime

    class Config:
        from_attributes = True
