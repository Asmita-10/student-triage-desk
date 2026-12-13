from sqlalchemy import Column, Integer, String, Text
from app.database.connection import Base


class Student(Base):
    __tablename__ = "students"

    id = Column(Integer, primary_key=True, index=True)
    student_id = Column(String(20), unique=True, nullable=False, index=True)
    full_name = Column(String(100), nullable=False)
    first_name = Column(String(50), nullable=True)
    email = Column(String(100), unique=True, nullable=True)
    department = Column(String(100), nullable=True)
    program = Column(String(120), nullable=True)
    semester = Column(String(50), nullable=True)
    hostel = Column(String(100), nullable=True)
    next_exam_json = Column(Text, nullable=True)
    year = Column(Integer, nullable=True)