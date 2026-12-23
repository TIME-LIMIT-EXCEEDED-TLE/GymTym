
from pydantic import BaseModel, EmailStr, Field
from typing import Optional


class MemberCreate(BaseModel):
    name: str = Field(min_length=2, max_length=100)
    phone: str = Field(min_length=10, max_length=15)
    email: EmailStr
    age: int = Field(ge=16, le=100)
    gender: str
    plan: str
    fitness_goal: Optional[str] = None


class MemberResponse(BaseModel):
    member_id: str
    name: str
    phone: str
    email: EmailStr
    plan: str
    membership_status: str
    payment_status: str

    class Config:
        from_attributes = True
