import json
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database.dependencies import get_db
from app.models.student import Student
from app.schemas.student import StudentProfileResponse

router = APIRouter()

DEFAULT_NEXT_EXAM = {
    "course": "Operating Systems (CS3201)",
    "when": "Tomorrow, 9:00 AM",
    "venue": "Block C, Hall 4",
}

DEFAULT_EXAMPLES = [
    {
        "label": "Hall ticket blocked",
        "message": "I paid my fee 3 days ago, my hall ticket is blocked, and my exam is tomorrow at 9 AM!",
    },
    {
        "label": "Simple question",
        "message": "Where do I download a bonafide form?",
    },
    {
        "label": "Overwhelmed",
        "message": "I'm feeling overwhelmed and need help.",
    },
]


def ensure_default_student(db: Session) -> Student:
    student = db.query(Student).filter(Student.student_id == "22BCE1047").first()
    if not student:
        student = Student(
            student_id="22BCE1047",
            full_name="Aarav Mehta",
            first_name="Aarav",
            email="aarav.mehta@university.edu",
            department="Computer Science",
            program="B.Tech Computer Science",
            semester="Semester 5",
            hostel="Hostel B, Room 214",
            next_exam_json=json.dumps(DEFAULT_NEXT_EXAM),
            year=3,
        )
        db.add(student)
        db.commit()
        db.refresh(student)
    return student


@router.get("/profile", response_model=StudentProfileResponse)
def get_student_profile(db: Session = Depends(get_db)):
    student = ensure_default_student(db)
    try:
        next_exam = json.loads(student.next_exam_json) if student.next_exam_json else DEFAULT_NEXT_EXAM
    except (json.JSONDecodeError, TypeError):
        next_exam = DEFAULT_NEXT_EXAM

    return {
        "student": {
            "id": student.student_id,
            "name": student.full_name,
            "firstName": student.first_name or student.full_name.split()[0],
            "program": student.program or "B.Tech Computer Science",
            "semester": student.semester or "Semester 5",
            "hostel": student.hostel or "Hostel B, Room 214",
            "nextExam": next_exam,
        },
        "examples": DEFAULT_EXAMPLES,
    }