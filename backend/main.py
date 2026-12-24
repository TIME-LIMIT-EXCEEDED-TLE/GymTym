import os
import random
from contextlib import asynccontextmanager

from fastapi import FastAPI, Depends, HTTPException, Response, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy.orm import Session
from sqlalchemy import text, func, or_, inspect
from sqlalchemy.exc import IntegrityError
from datetime import date, datetime, time, timedelta, timezone
from decimal import Decimal

from auth import (TOKEN_COOKIE, MEMBER_TOKEN_COOKIE, create_access_token, create_member_access_token, get_current_owner, get_current_member, hash_password, verify_password)
from database import get_db, Base, engine, SessionLocal
from models import Member, Owner, MembershipPlan, Attendance, MembershipSubscription, PaymentTransaction
from schemas import (
    MemberCreate, MemberResponse, OwnerMemberCreate, MemberUpdate,
    MembershipPlanCreate, MembershipPlanUpdate, MembershipPlanResponse,
    PublicMemberRegistration, MemberProfileUpdate, MemberPasswordChange, OwnerSetMemberPassword,
    SubscriptionCreate, SubscriptionResponse, SubscriptionSummary, PaymentCreate, PaymentResponse,
)


class OwnerLogin(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=256)


def ensure_legacy_columns():
    """Additive compatibility migration; never drops or rewrites existing member rows."""
    inspector = inspect(engine)
    if "members" not in inspector.get_table_names():
        return
    existing = {column["name"] for column in inspector.get_columns("members")}
    additions = {
        "is_active": "BOOLEAN NOT NULL DEFAULT TRUE",
        "password_hash": "VARCHAR(255)",
        "membership_start_date": "TIMESTAMP WITH TIME ZONE",
        "membership_expiry_date": "TIMESTAMP WITH TIME ZONE",
    }
    with engine.begin() as connection:
        for column, definition in additions.items():
            if column not in existing:
                connection.execute(text(f"ALTER TABLE members ADD COLUMN {column} {definition}"))


@asynccontextmanager
async def lifespan(_: FastAPI):
    Base.metadata.create_all(bind=engine)
    ensure_legacy_columns()
    email = os.getenv("OWNER_EMAIL", "").strip().lower()
    password = os.getenv("OWNER_PASSWORD", "")
    if email and password:
        with SessionLocal() as db:
            owner = db.query(Owner).filter(Owner.email == email).first()
            if owner is None:
                db.add(Owner(email=email, password_hash=hash_password(password)))
                db.commit()
    yield


app = FastAPI(title="GymTym API", description="Backend API for GymTym Gym Management", version="5.0.0", lifespan=lifespan)
origins = [origin.strip() for origin in os.getenv(
    "CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173"
).split(",") if origin.strip()]
app.add_middleware(
    CORSMiddleware, allow_origins=origins, allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type"],
)


def require_owner(owner: Owner = Depends(get_current_owner)) -> Owner:
    return owner


def generate_member_id(db: Session) -> str:
    for _ in range(20):
        candidate = f"GYM-{random.randint(100000, 999999)}"
        if not db.query(Member).filter(Member.member_id == candidate).first():
            return candidate
    raise HTTPException(status_code=503, detail="Could not allocate a member ID. Please retry.")


def active_member_query(db: Session):
    return db.query(Member).filter(Member.is_active.is_(True))


def utc_today() -> date:
    return datetime.now(timezone.utc).date()


def as_utc_datetime(day: date) -> datetime:
    return datetime.combine(day, time.min, tzinfo=timezone.utc)


def refresh_membership_statuses(db: Session) -> None:
    today = utc_today()
    rows = active_member_query(db).all()
    changed = False
    for member in rows:
        if member.membership_expiry_date is not None:
            expiry = member.membership_expiry_date.date() if isinstance(member.membership_expiry_date, datetime) else member.membership_expiry_date
            start = member.membership_start_date.date() if isinstance(member.membership_start_date, datetime) else member.membership_start_date
            next_status = "Pending" if start and start > today else ("Active" if expiry >= today else "Expired")
            if member.membership_status != next_status:
                member.membership_status = next_status
                changed = True
    if changed:
        db.commit()


def create_subscription(db: Session, member: Member, plan: MembershipPlan, start_day: date) -> MembershipSubscription:
    if not plan.is_active:
        raise HTTPException(status_code=400, detail="This membership plan is inactive.")
    if not plan.duration_days:
        raise HTTPException(status_code=400, detail="Set a duration for this plan before assigning it.")
    expiry_day = start_day + timedelta(days=plan.duration_days - 1)
    today = utc_today()
    existing_start = member.membership_start_date.date() if isinstance(member.membership_start_date, datetime) else member.membership_start_date
    existing_expiry = member.membership_expiry_date.date() if isinstance(member.membership_expiry_date, datetime) else member.membership_expiry_date
    has_current_membership = bool(existing_start and existing_expiry and existing_start <= today <= existing_expiry)
    subscription = MembershipSubscription(
        member_id=member.id, plan_id=plan.id, plan_name=plan.name, price=plan.price,
        duration_days=plan.duration_days, start_date=as_utc_datetime(start_day),
        expiry_date=as_utc_datetime(expiry_day),
        status="Upcoming" if start_day > today else ("Active" if expiry_day >= today else "Expired"),
    )
    db.add(subscription)
    member.plan = plan.name
    if not has_current_membership:
        member.membership_start_date = subscription.start_date
    member.membership_expiry_date = subscription.expiry_date
    member.membership_status = "Active" if has_current_membership else ("Pending" if start_day > today else subscription.status)
    member.payment_status = "Unpaid"
    db.commit()
    db.refresh(subscription)
    return subscription


@app.get("/")
def home():
    return {"message": "Welcome to GymTym API", "status": "running"}


@app.get("/health")
def health_check():
    try:
        with engine.connect() as connection:
            connection.execute(text("SELECT 1"))
        return {"status": "healthy", "database": "connected"}
    except Exception:
        raise HTTPException(status_code=503, detail="Database is unavailable.")


@app.post("/api/owner/login")
def owner_login(payload: OwnerLogin, response: Response, db: Session = Depends(get_db)):
    owner = db.query(Owner).filter(Owner.email == payload.email.lower()).first()
    if owner is None or not owner.is_active or not verify_password(payload.password, owner.password_hash):
        raise HTTPException(status_code=401, detail="Incorrect email or password.")
    token = create_access_token(owner.email)
    response.set_cookie(
        key=TOKEN_COOKIE, value=token, httponly=True,
        secure=os.getenv("COOKIE_SECURE", "false").lower() == "true",
        samesite="strict", max_age=8 * 60 * 60, path="/",
    )
    return {"message": "Login successful."}


@app.get("/api/owner/me")
def owner_me(owner: Owner = Depends(require_owner)):
    return {"email": owner.email}


@app.post("/api/owner/logout")
def owner_logout(response: Response):
    response.delete_cookie(key=TOKEN_COOKIE, path="/", httponly=True, samesite="strict")
    return {"message": "Logged out successfully."}


# Public member registration remains available; management endpoints below are owner-only.
@app.post("/api/members", response_model=MemberResponse, status_code=201)
def register_member(member_data: PublicMemberRegistration, db: Session = Depends(get_db)):
    if db.query(Member).filter(Member.phone == member_data.phone).first():
        raise HTTPException(status_code=409, detail="This phone number is already registered.")
    values = member_data.model_dump(exclude={"password"})
    member = Member(member_id=generate_member_id(db), **values, password_hash=hash_password(member_data.password),
                    membership_status="Pending", payment_status="Unpaid")
    db.add(member)
    db.commit()
    db.refresh(member)
    return member


class MemberLogin(BaseModel):
    member_id: str = Field(min_length=3, max_length=20)
    password: str = Field(min_length=1, max_length=128)


@app.post("/api/member/login")
def member_login(payload: MemberLogin, response: Response, db: Session = Depends(get_db)):
    member = db.query(Member).filter(Member.member_id == payload.member_id.strip().upper(), Member.is_active.is_(True)).first()
    if member is None or not member.password_hash or not verify_password(payload.password, member.password_hash):
        raise HTTPException(status_code=401, detail="Invalid member ID or password. If your account was created by the gym, contact the owner to activate member access.")
    token = create_member_access_token(member.member_id)
    response.set_cookie(key=MEMBER_TOKEN_COOKIE, value=token, httponly=True,
        secure=os.getenv("COOKIE_SECURE", "false").lower() == "true", samesite="strict",
        max_age=8 * 60 * 60, path="/")
    return {"message": "Member login successful."}


@app.get("/api/member/me")
def member_me(member: Member = Depends(get_current_member), db: Session = Depends(get_db)):
    refresh_membership_statuses(db)
    return {
        "member_id": member.member_id, "name": member.name, "phone": member.phone,
        "email": member.email, "age": member.age, "gender": member.gender,
        "fitness_goal": member.fitness_goal, "plan": member.plan,
        "membership_status": member.membership_status, "payment_status": member.payment_status,
        "registration_date": member.registration_date,
        "membership_start_date": member.membership_start_date,
        "membership_expiry_date": member.membership_expiry_date,
    }


@app.put("/api/member/me")
def update_member_profile(payload: MemberProfileUpdate, member: Member = Depends(get_current_member), db: Session = Depends(get_db)):
    changes = payload.model_dump(exclude_unset=True)
    if "phone" in changes and db.query(Member).filter(Member.phone == changes["phone"], Member.id != member.id).first():
        raise HTTPException(status_code=409, detail="This phone number is already used by another member.")
    for field, value in changes.items():
        setattr(member, field, value)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="The profile update conflicts with an existing record.")
    db.refresh(member)
    return member_me(member, db)


@app.post("/api/member/change-password")
def change_member_password(payload: MemberPasswordChange, member: Member = Depends(get_current_member), db: Session = Depends(get_db)):
    if not verify_password(payload.current_password, member.password_hash or ""):
        raise HTTPException(status_code=400, detail="Current password is incorrect.")
    member.password_hash = hash_password(payload.new_password)
    db.commit()
    return {"message": "Password updated successfully. Please sign in again on your next session."}


@app.get("/api/member/attendance")
def member_attendance(member: Member = Depends(get_current_member), db: Session = Depends(get_db)):
    records = db.query(Attendance).filter(Attendance.member_id == member.id).order_by(Attendance.checked_in_at.desc()).limit(100).all()
    total = db.query(Attendance).filter(Attendance.member_id == member.id).count()
    return {"total_visits": total, "records": [{"checked_in_at": row.checked_in_at} for row in records]}


@app.get("/api/member/subscriptions", response_model=list[SubscriptionResponse])
def member_subscriptions(member: Member = Depends(get_current_member), db: Session = Depends(get_db)):
    rows = db.query(MembershipSubscription).filter(MembershipSubscription.member_id == member.id).order_by(MembershipSubscription.start_date.desc(), MembershipSubscription.id.desc()).all()
    today = utc_today()
    result = []
    for row in rows:
        expiry = row.expiry_date.date() if isinstance(row.expiry_date, datetime) else row.expiry_date
        start = row.start_date.date() if isinstance(row.start_date, datetime) else row.start_date
        row.status = "Upcoming" if start > today else ("Active" if expiry >= today else "Expired")
        result.append(row)
    db.commit()
    return result


@app.post("/api/member/logout")
def member_logout(response: Response):
    response.delete_cookie(key=MEMBER_TOKEN_COOKIE, path="/", httponly=True, samesite="strict")
    return {"message": "Logged out successfully."}


@app.get("/api/owner/dashboard")
def owner_dashboard(db: Session = Depends(get_db), _: Owner = Depends(require_owner)):
    refresh_membership_statuses(db)
    query = active_member_query(db)
    total = query.count()
    statuses = {status: query.filter(Member.membership_status == status).count()
                for status in ("Active", "Expired", "Pending")}
    payments = {status: query.filter(Member.payment_status == status).count()
                for status in ("Paid", "Partially Paid", "Unpaid")}
    breakdown = db.query(Member.plan, func.count(Member.id)).filter(
        Member.is_active.is_(True)
    ).group_by(Member.plan).order_by(func.count(Member.id).desc()).all()
    month_start = datetime.now(timezone.utc).replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    monthly_revenue = db.query(func.coalesce(func.sum(PaymentTransaction.amount), 0)).filter(
        PaymentTransaction.status == "Paid", PaymentTransaction.paid_at >= month_start
    ).scalar() or 0
    return {
        "total_members": total,
        "active_members": statuses["Active"],
        "expired_members": statuses["Expired"],
        "pending_members": statuses["Pending"],
        "paid_members": payments["Paid"],
        "partially_paid_members": payments["Partially Paid"],
        "unpaid_members": payments["Unpaid"],
        "monthly_revenue": float(monthly_revenue),
        "monthly_revenue_note": "Collected payments recorded this calendar month. Cash and offline payments are entered manually by the owner.",
        "plan_breakdown": [{"plan": name or "Unspecified", "members": count} for name, count in breakdown],
        "expiring_soon_members": query.filter(Member.membership_expiry_date.is_not(None), Member.membership_expiry_date >= as_utc_datetime(utc_today()), Member.membership_expiry_date <= as_utc_datetime(utc_today() + timedelta(days=7))).count(),
    }


@app.get("/api/owner/members", response_model=list[MemberResponse])
def list_owner_members(
    search: str = Query(default="", max_length=100),
    membership_status: str | None = Query(default=None),
    payment_status: str | None = Query(default=None),
    db: Session = Depends(get_db), _: Owner = Depends(require_owner),
 ):
    refresh_membership_statuses(db)
    query = active_member_query(db)
    if search.strip():
        term = f"%{search.strip()}%"
        query = query.filter(or_(Member.name.ilike(term), Member.phone.ilike(term), Member.member_id.ilike(term), Member.email.ilike(term)))
    if membership_status and membership_status != "All":
        if membership_status not in {"Pending", "Active", "Expired"}:
            raise HTTPException(status_code=422, detail="Invalid membership status.")
        query = query.filter(Member.membership_status == membership_status)
    if payment_status and payment_status != "All":
        if payment_status not in {"Paid", "Partially Paid", "Unpaid"}:
            raise HTTPException(status_code=422, detail="Invalid payment status.")
        query = query.filter(Member.payment_status == payment_status)
    return query.order_by(Member.registration_date.desc()).all()


@app.post("/api/owner/members", response_model=MemberResponse, status_code=201)
def create_owner_member(payload: OwnerMemberCreate, db: Session = Depends(get_db), _: Owner = Depends(require_owner)):
    if db.query(Member).filter(Member.phone == payload.phone).first():
        raise HTTPException(status_code=409, detail="This phone number is already registered.")
    member = Member(member_id=generate_member_id(db), **payload.model_dump())
    db.add(member)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="A member with these details already exists.")
    db.refresh(member)
    return member


@app.get("/api/owner/members/{member_id}", response_model=MemberResponse)
def get_owner_member(member_id: str, db: Session = Depends(get_db), _: Owner = Depends(require_owner)):
    member = active_member_query(db).filter(Member.member_id == member_id).first()
    if not member:
        raise HTTPException(status_code=404, detail="Member not found.")
    return member


@app.put("/api/owner/members/{member_id}", response_model=MemberResponse)
def update_owner_member(member_id: str, payload: MemberUpdate, db: Session = Depends(get_db), _: Owner = Depends(require_owner)):
    member = active_member_query(db).filter(Member.member_id == member_id).first()
    if not member:
        raise HTTPException(status_code=404, detail="Member not found.")
    changes = payload.model_dump(exclude_unset=True)
    if "phone" in changes and db.query(Member).filter(Member.phone == changes["phone"], Member.id != member.id).first():
        raise HTTPException(status_code=409, detail="This phone number is already used by another member.")
    for field, value in changes.items():
        setattr(member, field, value)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="The update conflicts with an existing record.")
    db.refresh(member)
    return member


@app.post("/api/owner/members/{member_id}/set-password")
def set_member_initial_password(member_id: str, payload: OwnerSetMemberPassword, db: Session = Depends(get_db), _: Owner = Depends(require_owner)):
    member = active_member_query(db).filter(Member.member_id == member_id).first()
    if not member:
        raise HTTPException(status_code=404, detail="Member not found.")
    member.password_hash = hash_password(payload.password)
    db.commit()
    return {"message": "Member account password set successfully."}


@app.delete("/api/owner/members/{member_id}")
def deactivate_owner_member(member_id: str, db: Session = Depends(get_db), _: Owner = Depends(require_owner)):
    member = active_member_query(db).filter(Member.member_id == member_id).first()
    if not member:
        raise HTTPException(status_code=404, detail="Member not found.")
    member.is_active = False
    db.commit()
    return {"message": "Member deactivated. Historical record retained.", "member_id": member_id}


def payment_payload(payment: PaymentTransaction, member: Member, subscription: MembershipSubscription, db: Session) -> dict:
    paid_total = db.query(func.coalesce(func.sum(PaymentTransaction.amount), 0)).filter(
        PaymentTransaction.subscription_id == subscription.id, PaymentTransaction.status == "Paid"
    ).scalar() or 0
    total = subscription.price
    balance = max(Decimal("0.00"), Decimal(str(total)) - Decimal(str(paid_total))) if total is not None else None
    return {
        "id": payment.id, "receipt_number": f"GYM-PAY-{payment.id:06d}",
        "member_id": member.member_id, "member_name": member.name, "plan_name": subscription.plan_name,
        "subscription_id": subscription.id, "amount": payment.amount, "payment_method": payment.payment_method,
        "transaction_reference": payment.transaction_reference, "notes": payment.notes,
        "status": payment.status, "paid_at": payment.paid_at, "subscription_total": total,
        "subscription_paid": paid_total, "balance_due": balance,
    }


def update_member_payment_flag(db: Session, member: Member, _: MembershipSubscription) -> None:
    latest = db.query(MembershipSubscription).filter(MembershipSubscription.member_id == member.id).order_by(
        MembershipSubscription.start_date.desc(), MembershipSubscription.id.desc()
    ).first()
    if latest is None:
        member.payment_status = "Unpaid"
        return
    paid_total = db.query(func.coalesce(func.sum(PaymentTransaction.amount), 0)).filter(
        PaymentTransaction.subscription_id == latest.id, PaymentTransaction.status == "Paid"
    ).scalar() or 0
    if Decimal(str(paid_total)) <= 0:
        member.payment_status = "Unpaid"
    elif latest.price is None or Decimal(str(paid_total)) < Decimal(str(latest.price)):
        member.payment_status = "Partially Paid"
    else:
        member.payment_status = "Paid"


@app.post("/api/owner/members/{member_id}/payments", response_model=PaymentResponse, status_code=201)
def record_member_payment(member_id: str, payload: PaymentCreate, db: Session = Depends(get_db), _: Owner = Depends(require_owner)):
    member = active_member_query(db).filter(Member.member_id == member_id).first()
    if not member:
        raise HTTPException(status_code=404, detail="Member not found.")
    subscription = db.query(MembershipSubscription).filter(
        MembershipSubscription.id == payload.subscription_id, MembershipSubscription.member_id == member.id
    ).with_for_update().first()
    if not subscription:
        raise HTTPException(status_code=404, detail="Subscription not found for this member.")
    paid_total = db.query(func.coalesce(func.sum(PaymentTransaction.amount), 0)).filter(
        PaymentTransaction.subscription_id == subscription.id, PaymentTransaction.status == "Paid"
    ).scalar() or 0
    if subscription.price is not None and Decimal(str(paid_total)) + payload.amount > Decimal(str(subscription.price)):
        raise HTTPException(status_code=400, detail="Payment exceeds the remaining balance for this subscription.")
    payment = PaymentTransaction(
        member_id=member.id, subscription_id=subscription.id, amount=payload.amount,
        payment_method=payload.payment_method, transaction_reference=(payload.transaction_reference or "").strip() or None,
        notes=(payload.notes or "").strip() or None, status="Paid",
    )
    db.add(payment)
    db.flush()
    update_member_payment_flag(db, member, subscription)
    db.commit()
    db.refresh(payment)
    return payment_payload(payment, member, subscription, db)


@app.get("/api/owner/payments", response_model=list[PaymentResponse])
def list_owner_payments(
    search: str = Query(default="", max_length=100),
    payment_method: str | None = Query(default=None),
    db: Session = Depends(get_db), _: Owner = Depends(require_owner),
):
    query = db.query(PaymentTransaction, Member, MembershipSubscription).join(
        Member, Member.id == PaymentTransaction.member_id
    ).join(MembershipSubscription, MembershipSubscription.id == PaymentTransaction.subscription_id)
    if search.strip():
        term = f"%{search.strip()}%"
        query = query.filter(or_(Member.name.ilike(term), Member.member_id.ilike(term), PaymentTransaction.transaction_reference.ilike(term)))
    if payment_method and payment_method != "All":
        query = query.filter(PaymentTransaction.payment_method == payment_method)
    rows = query.order_by(PaymentTransaction.paid_at.desc()).limit(500).all()
    return [payment_payload(payment, member, subscription, db) for payment, member, subscription in rows]


@app.get("/api/member/payments", response_model=list[PaymentResponse])
def list_member_payments(member: Member = Depends(get_current_member), db: Session = Depends(get_db)):
    rows = db.query(PaymentTransaction, MembershipSubscription).join(
        MembershipSubscription, MembershipSubscription.id == PaymentTransaction.subscription_id
    ).filter(PaymentTransaction.member_id == member.id).order_by(PaymentTransaction.paid_at.desc()).limit(200).all()
    return [payment_payload(payment, member, subscription, db) for payment, subscription in rows]


@app.get("/api/owner/payment-summary")
def owner_payment_summary(db: Session = Depends(get_db), _: Owner = Depends(require_owner)):
    now = datetime.now(timezone.utc)
    month_start = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    total_collected = db.query(func.coalesce(func.sum(PaymentTransaction.amount), 0)).filter(PaymentTransaction.status == "Paid").scalar() or 0
    monthly = db.query(func.coalesce(func.sum(PaymentTransaction.amount), 0)).filter(
        PaymentTransaction.status == "Paid", PaymentTransaction.paid_at >= month_start
    ).scalar() or 0
    transaction_count = db.query(PaymentTransaction).filter(PaymentTransaction.status == "Paid").count()
    outstanding = Decimal("0.00")
    unpaid_subscriptions = 0
    members = active_member_query(db).all()
    for member in members:
        latest = db.query(MembershipSubscription).filter(MembershipSubscription.member_id == member.id).order_by(
            MembershipSubscription.start_date.desc(), MembershipSubscription.id.desc()
        ).first()
        if latest and latest.price is not None:
            paid = db.query(func.coalesce(func.sum(PaymentTransaction.amount), 0)).filter(
                PaymentTransaction.subscription_id == latest.id, PaymentTransaction.status == "Paid"
            ).scalar() or 0
            balance = max(Decimal("0.00"), Decimal(str(latest.price)) - Decimal(str(paid)))
            if balance > 0:
                outstanding += balance
                unpaid_subscriptions += 1
    return {"monthly_revenue": float(monthly), "total_collected": float(total_collected),
            "outstanding_balance": float(outstanding), "transaction_count": transaction_count,
            "unpaid_subscriptions": unpaid_subscriptions}


@app.get("/api/owner/subscriptions", response_model=list[dict])
def list_owner_subscriptions(
    status: str | None = Query(default=None),
    db: Session = Depends(get_db), _: Owner = Depends(require_owner),
):
    today = utc_today()
    rows = db.query(MembershipSubscription, Member).join(Member, Member.id == MembershipSubscription.member_id).filter(Member.is_active.is_(True)).order_by(MembershipSubscription.created_at.desc()).limit(500).all()
    result = []
    for subscription, member in rows:
        expiry = subscription.expiry_date.date() if isinstance(subscription.expiry_date, datetime) else subscription.expiry_date
        start = subscription.start_date.date() if isinstance(subscription.start_date, datetime) else subscription.start_date
        computed_status = "Upcoming" if start > today else ("Active" if expiry >= today else "Expired")
        subscription.status = computed_status
        if status and status != "All" and computed_status != status:
            continue
        result.append({"id": subscription.id, "member_id": member.member_id, "member_name": member.name, "plan_name": subscription.plan_name, "price": subscription.price, "duration_days": subscription.duration_days, "start_date": subscription.start_date, "expiry_date": subscription.expiry_date, "status": computed_status, "created_at": subscription.created_at})
    db.commit()
    return result


@app.post("/api/owner/members/{member_id}/subscriptions", response_model=SubscriptionResponse, status_code=201)
def assign_member_subscription(member_id: str, payload: SubscriptionCreate, db: Session = Depends(get_db), _: Owner = Depends(require_owner)):
    member = active_member_query(db).filter(Member.member_id == member_id).first()
    if not member:
        raise HTTPException(status_code=404, detail="Member not found.")
    plan = db.query(MembershipPlan).filter(MembershipPlan.id == payload.plan_id).first()
    if not plan:
        raise HTTPException(status_code=404, detail="Membership plan not found.")
    start_day = payload.start_date or utc_today()
    return create_subscription(db, member, plan, start_day)


@app.post("/api/owner/members/{member_id}/subscriptions/renew", response_model=SubscriptionResponse, status_code=201)
def renew_member_subscription(member_id: str, payload: SubscriptionCreate, db: Session = Depends(get_db), _: Owner = Depends(require_owner)):
    member = active_member_query(db).filter(Member.member_id == member_id).first()
    if not member:
        raise HTTPException(status_code=404, detail="Member not found.")
    plan = db.query(MembershipPlan).filter(MembershipPlan.id == payload.plan_id).first()
    if not plan:
        raise HTTPException(status_code=404, detail="Membership plan not found.")
    latest = db.query(MembershipSubscription).filter(MembershipSubscription.member_id == member.id).order_by(MembershipSubscription.expiry_date.desc()).first()
    today = utc_today()
    if payload.start_date:
        start_day = payload.start_date
    elif latest:
        last_expiry = latest.expiry_date.date() if isinstance(latest.expiry_date, datetime) else latest.expiry_date
        start_day = max(today, last_expiry + timedelta(days=1))
    else:
        start_day = today
    return create_subscription(db, member, plan, start_day)


@app.get("/api/owner/members/{member_id}/subscriptions", response_model=list[SubscriptionResponse])
def owner_member_subscriptions(member_id: str, db: Session = Depends(get_db), _: Owner = Depends(require_owner)):
    member = active_member_query(db).filter(Member.member_id == member_id).first()
    if not member:
        raise HTTPException(status_code=404, detail="Member not found.")
    rows = db.query(MembershipSubscription).filter(MembershipSubscription.member_id == member.id).order_by(MembershipSubscription.start_date.desc(), MembershipSubscription.id.desc()).all()
    today = utc_today()
    for row in rows:
        expiry = row.expiry_date.date() if isinstance(row.expiry_date, datetime) else row.expiry_date
        start = row.start_date.date() if isinstance(row.start_date, datetime) else row.start_date
        row.status = "Upcoming" if start > today else ("Active" if expiry >= today else "Expired")
    db.commit()
    return rows


@app.get("/api/owner/plans", response_model=list[MembershipPlanResponse])
def list_plans(include_inactive: bool = Query(default=True), db: Session = Depends(get_db), _: Owner = Depends(require_owner)):
    query = db.query(MembershipPlan)
    if not include_inactive:
        query = query.filter(MembershipPlan.is_active.is_(True))
    return query.order_by(MembershipPlan.created_at.desc()).all()


@app.post("/api/owner/plans", response_model=MembershipPlanResponse, status_code=201)
def create_plan(payload: MembershipPlanCreate, db: Session = Depends(get_db), _: Owner = Depends(require_owner)):
    if db.query(MembershipPlan).filter(func.lower(MembershipPlan.name) == payload.name.strip().lower()).first():
        raise HTTPException(status_code=409, detail="A plan with this name already exists.")
    plan = MembershipPlan(**payload.model_dump(exclude={"name"}), name=payload.name.strip())
    db.add(plan)
    db.commit()
    db.refresh(plan)
    return plan


@app.put("/api/owner/plans/{plan_id}", response_model=MembershipPlanResponse)
def update_plan(plan_id: int, payload: MembershipPlanUpdate, db: Session = Depends(get_db), _: Owner = Depends(require_owner)):
    plan = db.query(MembershipPlan).filter(MembershipPlan.id == plan_id).first()
    if not plan:
        raise HTTPException(status_code=404, detail="Membership plan not found.")
    changes = payload.model_dump(exclude_unset=True)
    if "name" in changes:
        old_name = plan.name
        changes["name"] = changes["name"].strip()
        duplicate = db.query(MembershipPlan).filter(func.lower(MembershipPlan.name) == changes["name"].lower(), MembershipPlan.id != plan_id).first()
        if duplicate:
            raise HTTPException(status_code=409, detail="A plan with this name already exists.")
        if changes["name"] != old_name:
            db.query(Member).filter(Member.plan == old_name).update({Member.plan: changes["name"]}, synchronize_session=False)
    for field, value in changes.items():
        setattr(plan, field, value)
    db.commit()
    db.refresh(plan)
    return plan


@app.patch("/api/owner/plans/{plan_id}/status", response_model=MembershipPlanResponse)
def set_plan_status(plan_id: int, is_active: bool, db: Session = Depends(get_db), _: Owner = Depends(require_owner)):
    plan = db.query(MembershipPlan).filter(MembershipPlan.id == plan_id).first()
    if not plan:
        raise HTTPException(status_code=404, detail="Membership plan not found.")
    plan.is_active = is_active
    db.commit()
    db.refresh(plan)
    return plan


@app.get("/api/owner/plans/{plan_id}/members", response_model=list[MemberResponse])
def plan_members(plan_id: int, db: Session = Depends(get_db), _: Owner = Depends(require_owner)):
    plan = db.query(MembershipPlan).filter(MembershipPlan.id == plan_id).first()
    if not plan:
        raise HTTPException(status_code=404, detail="Membership plan not found.")
    return active_member_query(db).filter(Member.plan == plan.name).order_by(Member.registration_date.desc()).all()
