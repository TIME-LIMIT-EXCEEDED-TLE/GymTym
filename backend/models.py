
from sqlalchemy import Column, Integer, String, DateTime
from sqlalchemy.sql import func
from database import Base


class Member(Base):
    __tablename__ = "members"

    id = Column(Integer, primary_key=True, index=True)

    member_id = Column(
        String(20),
        unique=True,
        nullable=False,
        index=True
    )

    name = Column(String(100), nullable=False)
    phone = Column(String(15), unique=True, nullable=False)
    email = Column(String(150), nullable=False)

    age = Column(Integer, nullable=False)
    gender = Column(String(20), nullable=False)

    plan = Column(String(50), nullable=False)
    fitness_goal = Column(String(200), nullable=True)

    membership_status = Column(
        String(20),
        default="Pending",
        nullable=False
    )

    payment_status = Column(
        String(20),
        default="Unpaid",
        nullable=False
    )

    registration_date = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False
    )
