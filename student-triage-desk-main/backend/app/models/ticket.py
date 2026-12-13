from sqlalchemy import Column, DateTime, Integer, String, Text
from sqlalchemy.sql import func
from app.database.connection import Base


class Ticket(Base):
    __tablename__ = "tickets"

    id = Column(Integer, primary_key=True, index=True)
    case_id = Column(String(30), nullable=False, index=True)
    student_id = Column(String(20), nullable=False, index=True)
    student_name = Column(String(100), nullable=True, default="Aarav Mehta")
    department = Column(String(50), nullable=False)
    subject = Column(String(200), nullable=True)
    description = Column(Text, nullable=False)
    priority = Column(String(10), default="P3")
    status = Column(String(30), default="open")
    summary_json = Column(Text, nullable=True)
    details_json = Column(Text, nullable=True)
    draft_reply = Column(Text, nullable=True)
    sent_reply = Column(Text, nullable=True)
    support_notice_json = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    replied_at = Column(DateTime(timezone=True), nullable=True)