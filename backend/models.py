from sqlalchemy import Boolean, Column, Integer, String, DateTime, Numeric, ForeignKey
from sqlalchemy.orm import relationship, foreign
from sqlalchemy.sql import func
from database import Base


class Member(Base):
    __tablename__ = "members"

    id = Column(Integer, primary_key=True, index=True)
    member_id = Column(String(20), unique=True, nullable=False, index=True)
    name = Column(String(100), nullable=False)
    phone = Column(String(15), unique=True, nullable=False)
    email = Column(String(150), nullable=False)
    age = Column(Integer, nullable=False)
    gender = Column(String(20), nullable=False)
    plan = Column(String(50), nullable=False)
    fitness_goal = Column(String(200), nullable=True)
    password_hash = Column(String(255), nullable=True)
    membership_start_date = Column(DateTime(timezone=True), nullable=True)
    membership_expiry_date = Column(DateTime(timezone=True), nullable=True)
    membership_status = Column(String(20), default="Pending", nullable=False)
    payment_status = Column(String(20), default="Unpaid", nullable=False)
    registration_date = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    is_active = Column(Boolean, nullable=False, default=True, server_default="true")
    membership_plan = relationship("MembershipPlan", primaryjoin=lambda: foreign(Member.plan) == MembershipPlan.name, viewonly=True, uselist=False)


class MembershipPlan(Base):
    __tablename__ = "membership_plans"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(80), unique=True, nullable=False, index=True)
    price = Column(Numeric(10, 2), nullable=True)
    duration_days = Column(Integer, nullable=True)
    description = Column(String(500), nullable=True)
    is_active = Column(Boolean, nullable=False, default=True, server_default="true")
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at = Column(DateTime(timezone=True), onupdate=func.now(), nullable=True)
    members = relationship("Member", primaryjoin=lambda: foreign(Member.plan) == MembershipPlan.name, viewonly=True)


class Owner(Base):
    __tablename__ = "owners"

    id = Column(Integer, primary_key=True, index=True)
    email = Column(String(255), unique=True, nullable=False, index=True)
    password_hash = Column(String(255), nullable=False)
    is_active = Column(Boolean, nullable=False, default=True, server_default="true")
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class Attendance(Base):
    __tablename__ = "attendance"

    id = Column(Integer, primary_key=True, index=True)
    member_id = Column(Integer, ForeignKey("members.id", ondelete="CASCADE"), nullable=False, index=True)
    checked_in_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False, index=True)
    member = relationship("Member", backref="attendance_records")


class MembershipSubscription(Base):
    __tablename__ = "membership_subscriptions"

    id = Column(Integer, primary_key=True, index=True)
    member_id = Column(Integer, ForeignKey("members.id", ondelete="CASCADE"), nullable=False, index=True)
    plan_id = Column(Integer, ForeignKey("membership_plans.id", ondelete="RESTRICT"), nullable=False, index=True)
    plan_name = Column(String(80), nullable=False)
    price = Column(Numeric(10, 2), nullable=True)
    duration_days = Column(Integer, nullable=False)
    start_date = Column(DateTime(timezone=True), nullable=False, index=True)
    expiry_date = Column(DateTime(timezone=True), nullable=False, index=True)
    status = Column(String(20), nullable=False, default="Active", index=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    member = relationship("Member", backref="subscriptions")
    plan = relationship("MembershipPlan")


class PaymentTransaction(Base):
    __tablename__ = "payment_transactions"

    id = Column(Integer, primary_key=True, index=True)
    member_id = Column(Integer, ForeignKey("members.id", ondelete="RESTRICT"), nullable=False, index=True)
    subscription_id = Column(Integer, ForeignKey("membership_subscriptions.id", ondelete="RESTRICT"), nullable=False, index=True)
    amount = Column(Numeric(10, 2), nullable=False)
    payment_method = Column(String(30), nullable=False)
    transaction_reference = Column(String(120), nullable=True)
    notes = Column(String(500), nullable=True)
    status = Column(String(20), nullable=False, default="Paid", server_default="Paid")
    paid_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False, index=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    member = relationship("Member", backref="payment_transactions")
    subscription = relationship("MembershipSubscription", backref="payments")
