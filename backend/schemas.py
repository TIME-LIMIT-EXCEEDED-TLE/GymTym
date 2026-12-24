from datetime import datetime, date
from decimal import Decimal
from typing import Optional, Literal
from pydantic import BaseModel, EmailStr, Field, ConfigDict


class MemberCreate(BaseModel):
    name: str = Field(min_length=2, max_length=100)
    phone: str = Field(min_length=10, max_length=15, pattern=r"^[0-9+() -]+$")
    email: EmailStr
    age: int = Field(ge=16, le=100)
    gender: str = Field(min_length=1, max_length=20)
    plan: str = Field(min_length=1, max_length=50)
    fitness_goal: Optional[str] = Field(default=None, max_length=200)


class PublicMemberRegistration(MemberCreate):
    password: str = Field(min_length=10, max_length=128)


class OwnerMemberCreate(MemberCreate):
    membership_status: Literal["Pending", "Active", "Expired"] = "Pending"


class MemberUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=100)
    phone: Optional[str] = Field(default=None, min_length=10, max_length=15, pattern=r"^[0-9+() -]+$")
    email: Optional[EmailStr] = None
    age: Optional[int] = Field(default=None, ge=16, le=100)
    gender: Optional[str] = Field(default=None, min_length=1, max_length=20)
    plan: Optional[str] = Field(default=None, min_length=1, max_length=50)
    fitness_goal: Optional[str] = Field(default=None, max_length=200)
    membership_status: Optional[Literal["Pending", "Active", "Expired"]] = None


class MemberResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    member_id: str
    name: str
    phone: str
    email: EmailStr
    age: int
    gender: str
    plan: str
    fitness_goal: Optional[str] = None
    membership_status: str
    payment_status: str
    registration_date: datetime
    membership_start_date: Optional[datetime] = None
    membership_expiry_date: Optional[datetime] = None
    is_active: bool = True


class MembershipPlanCreate(BaseModel):
    name: str = Field(min_length=2, max_length=80)
    price: Optional[Decimal] = Field(default=None, ge=0, max_digits=10, decimal_places=2)
    duration_days: Optional[int] = Field(default=None, ge=1, le=3650)
    description: Optional[str] = Field(default=None, max_length=500)


class MembershipPlanUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=80)
    price: Optional[Decimal] = Field(default=None, ge=0, max_digits=10, decimal_places=2)
    duration_days: Optional[int] = Field(default=None, ge=1, le=3650)
    description: Optional[str] = Field(default=None, max_length=500)
    is_active: Optional[bool] = None


class MembershipPlanResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    name: str
    price: Optional[Decimal] = None
    duration_days: Optional[int] = None
    description: Optional[str] = None
    is_active: bool


class MemberProfileUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=100)
    phone: Optional[str] = Field(default=None, min_length=10, max_length=15, pattern=r"^[0-9+() -]+$")
    email: Optional[EmailStr] = None
    fitness_goal: Optional[str] = Field(default=None, max_length=200)


class MemberPasswordChange(BaseModel):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=10, max_length=128)


class OwnerSetMemberPassword(BaseModel):
    password: str = Field(min_length=10, max_length=128)


class SubscriptionCreate(BaseModel):
    plan_id: int = Field(gt=0)
    start_date: Optional[date] = None


class SubscriptionResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    plan_name: str
    price: Optional[Decimal] = None
    duration_days: int
    start_date: datetime
    expiry_date: datetime
    status: str
    created_at: datetime


class SubscriptionSummary(BaseModel):
    active_subscriptions: int
    expiring_soon: int
    expired_subscriptions: int
    pending_memberships: int


class PaymentCreate(BaseModel):
    subscription_id: int = Field(gt=0)
    amount: Decimal = Field(gt=0, max_digits=10, decimal_places=2)
    payment_method: Literal["Cash", "UPI", "Card", "Bank Transfer", "Other"]
    transaction_reference: Optional[str] = Field(default=None, max_length=120)
    notes: Optional[str] = Field(default=None, max_length=500)


class PaymentResponse(BaseModel):
    id: int
    receipt_number: str
    member_id: str
    member_name: str
    plan_name: str
    subscription_id: int
    amount: Decimal
    payment_method: str
    transaction_reference: Optional[str] = None
    notes: Optional[str] = None
    status: str
    paid_at: datetime
    subscription_total: Optional[Decimal] = None
    subscription_paid: Decimal = Decimal("0.00")
    balance_due: Optional[Decimal] = None
