
import random

from fastapi import FastAPI, Depends, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session
from sqlalchemy import text

from database import get_db, Base, engine
from models import Member
from schemas import MemberCreate, MemberResponse

# Create database tables
Base.metadata.create_all(bind=engine)

app = FastAPI(
    title="GymTym API",
    description="Backend API for GymTym Gym Management",
    version="1.0.0"
)

# Allow React frontend to communicate with FastAPI
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173"
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/")
def home():
    return {
        "message": "Welcome to GymTym API",
        "status": "running"
    }


# Database health check
@app.get("/health")
def health_check():
    try:
        with engine.connect() as connection:
            connection.execute(text("SELECT 1"))

        return {
            "status": "healthy",
            "database": "connected"
        }

    except Exception:
        return {
            "status": "unhealthy",
            "database": "disconnected"
        }


# Register a new member
@app.post(
    "/api/members",
    response_model=MemberResponse,
    status_code=201
)
def register_member(
    member_data: MemberCreate,
    db: Session = Depends(get_db)
):
    existing_member = db.query(Member).filter(
        Member.phone == member_data.phone
    ).first()

    if existing_member:
        raise HTTPException(
            status_code=409,
            detail="This phone number is already registered."
        )

    member_id = f"GYM-{random.randint(100000, 999999)}"

    while db.query(Member).filter(
        Member.member_id == member_id
    ).first():
        member_id = f"GYM-{random.randint(100000, 999999)}"

    new_member = Member(
        member_id=member_id,
        name=member_data.name,
        phone=member_data.phone,
        email=member_data.email,
        age=member_data.age,
        gender=member_data.gender,
        plan=member_data.plan,
        fitness_goal=member_data.fitness_goal,
        membership_status="Pending",
        payment_status="Unpaid"
    )

    db.add(new_member)
    db.commit()
    db.refresh(new_member)

    return new_member


# Get all registered members for Owner Dashboard
@app.get("/api/members", response_model=list[MemberResponse])
def get_all_members(db: Session = Depends(get_db)):
    members = db.query(Member).order_by(
        Member.registration_date.desc()
    ).all()

    return members
