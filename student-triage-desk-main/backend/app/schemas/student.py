from pydantic import BaseModel
from typing import Optional


class StudentCreate(BaseModel):
    student_id: str
    full_name: str
    email: Optional[str] = None
    department: Optional[str] = None
    year: Optional[int] = None


class StudentExam(BaseModel):
    course: str
    when: str
    venue: str


class StudentProfile(BaseModel):
    id: str
    name: str
    firstName: str
    program: str
    semester: str
    hostel: str
    nextExam: StudentExam


class ExamplePrompt(BaseModel):
    label: str
    message: str


class StudentProfileResponse(BaseModel):
    student: StudentProfile
    examples: list[ExamplePrompt]