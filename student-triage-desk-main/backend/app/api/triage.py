import json
import os
from typing import List, Optional
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException
from google import genai
from google.genai import types
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.api.student import ensure_default_student
from app.database.dependencies import get_db
from app.models.student import Student
from app.models.ticket import Ticket

router = APIRouter()

VALID_DEPARTMENTS = {
    "finance",
    "exam",
    "academic",
    "hostel",
    "it",
    "library",
    "placement",
    "helpdesk",
    "counselling",
}

VALID_PRIORITIES = {"P1", "P2", "P3", "P4"}


class TriageRequest(BaseModel):
    studentId: str
    message: str
    forcedDepartment: Optional[str] = None
    confirmed: bool = False
    skipFaq: bool = False
    note: Optional[str] = None


def _get_gemini_client() -> genai.Client:
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not api_key:
        raise HTTPException(
            status_code=503,
            detail="GEMINI_API_KEY is not configured. Please add GEMINI_API_KEY to your environment variables.",
        )
    return genai.Client(api_key=api_key)


def _triage_with_gemini(request: TriageRequest, student_context: dict) -> dict:
    client = _get_gemini_client()
    model_name = os.getenv("GEMINI_MODEL", "gemini-2.5-flash").strip() or "gemini-2.5-flash"

    system_instruction = """You are the AI triage engine for a university Student Support Desk.
Analyze the student's message and student context, and return ONLY a valid JSON object matching one of the three response schemas below.

Valid department IDs (use ONLY these exact IDs):
- "finance": Accounts & Finance (fees, payments, receipts, scholarships, refunds, bank letters)
- "exam": Exam Cell (hall tickets, exam schedules, marks, results, grades, seating)
- "academic": Academic Office (attendance, backlogs, courses, bonafide letters, transcripts, registration)
- "hostel": Hostel Office (room allotment, mess, accommodation, hostel maintenance)
- "it": IT Support (Wi-Fi, portal login, password reset, email, software access)
- "library": Library (books, borrowing, fines, digital library)
- "placement": Placement Cell (internships, campus jobs, resumes, company drives)
- "helpdesk": Student Helpdesk (general queries, ID cards, campus services)
- "counselling": Counselling Support (stress, anxiety, feeling overwhelmed, mental health, can't cope)

Priority levels:
- "P1": Critical (15-min SLA) — exam tomorrow/today, hall ticket blocked, nowhere to sleep tonight, severe emotional distress/safety concern.
- "P2": High (1-hr SLA) — fee deadline today, scholarship unpaid near deadline, locked out of portal before deadline, urgent academic blocker.
- "P3": Standard (8-hr SLA) — normal requests, documents needed by Friday, general issues.
- "P4": Low (24-hr SLA) — minor feedback or non-urgent informational questions.

Decision rules:
1. If `skipFaq` is false AND `forcedDepartment` is null AND the message is a simple self-service procedural question (like "Where do I download a bonafide form?", "How do I download my fee receipt?", "Where is the exam timetable?"), return status="faq":
{
  "status": "faq",
  "faq": {
    "title": "Short title",
    "answer": "Clear step-by-step self-service instructions.",
    "where": "Portal -> Section -> Page"
  }
}

2. If `forcedDepartment` is null AND the message is genuinely too vague to route (e.g. "I need help", "Something is wrong", "Please fix this" with no department clues and no distress), return status="clarification_needed":
{
  "status": "clarification_needed",
  "prompt": "One short, helpful question to clarify which area they need help with.",
  "reason": "Brief explanation of why clarification helps route faster.",
  "options": [
    {"label": "Short option label", "department": "valid_dept_id"},
    {"label": "Another option label", "department": "valid_dept_id"}
  ]
}

3. Otherwise, return status="routed":
{
  "status": "routed",
  "reason": "One sentence explaining why it was routed to these department(s) and priority.",
  "departments": ["dept_id_1"],
  "priority": "P1|P2|P3|P4",
  "subject": "Short 4-8 word subject line",
  "summary": ["Concise bullet 1", "Concise bullet 2"],
  "details": [
    {"label": "Issue", "value": "..."},
    {"label": "Impact / Deadline", "value": "..."}
  ],
  "draftReply": "Warm, specific, ready-to-send staff reply addressing the student by first name with concrete next steps. Do not use placeholder brackets like [Name] or [Date].",
  "supportNotice": null
}

Important rules for status="routed":
- Multi-department routing: if an issue spans multiple offices (e.g., fee paid + hall ticket blocked -> ["finance", "exam"]; backlogs + overwhelmed -> ["academic", "counselling"]), include 2 departments in `departments`.
- If `forcedDepartment` is provided, `departments` MUST include `forcedDepartment`.
- If the student expresses emotional distress, overwhelm, or inability to cope, ALWAYS include "counselling" in `departments`, set priority to "P1" or "P2", and set `supportNotice` to:
  {"level": "gentle", "title": "Support is available.", "body": "Counselling Centre has also been notified so someone can check in gently. You can let them know if you would prefer not to talk right now."}
"""

    user_payload = {
        "studentContext": student_context,
        "message": request.message.strip(),
        "forcedDepartment": request.forcedDepartment,
        "skipFaq": request.skipFaq,
        "confirmed": request.confirmed,
        "note": request.note,
    }

    try:
        response = client.models.generate_content(
            model=model_name,
            contents=json.dumps(user_payload),
            config=types.GenerateContentConfig(
                system_instruction=system_instruction,
                response_mime_type="application/json",
                temperature=0.2,
            ),
        )
        raw_text = (response.text or "").strip()
        return json.loads(raw_text)
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(
            status_code=502,
            detail=f"Gemini API triage failed: {str(exc)}",
        )


@router.post("/")
def create_triage(request: TriageRequest, db: Session = Depends(get_db)):
    message = request.message.strip()
    if not message:
        return {
            "status": "clarification_needed",
            "prompt": "Please describe your issue in a sentence or two.",
            "reason": "A short description helps us route your case to the right office.",
            "options": [
                {"label": "Fees or Scholarship", "department": "finance"},
                {"label": "Exams or Hall Ticket", "department": "exam"},
                {"label": "Hostel or Mess", "department": "hostel"},
                {"label": "IT or Portal Login", "department": "it"},
            ],
        }

    student = (
        db.query(Student).filter(Student.student_id == request.studentId).first()
        or ensure_default_student(db)
    )

    try:
        next_exam = json.loads(student.next_exam_json) if student.next_exam_json else {}
    except (json.JSONDecodeError, TypeError):
        next_exam = {}

    student_context = {
        "id": student.student_id,
        "name": student.full_name,
        "firstName": student.first_name or student.full_name.split()[0],
        "program": student.program,
        "semester": student.semester,
        "hostel": student.hostel,
        "nextExam": next_exam,
    }

    ai_result = _triage_with_gemini(request, student_context)
    status = ai_result.get("status", "routed")

    if status == "faq" and not request.skipFaq and not request.forcedDepartment:
        faq = ai_result.get("faq") or {}
        return {
            "status": "faq",
            "faq": {
                "title": faq.get("title", "Quick answer"),
                "answer": faq.get("answer", ""),
                "where": faq.get("where", "Student Portal"),
            },
        }

    if status == "clarification_needed" and not request.forcedDepartment:
        options = [
            opt
            for opt in (ai_result.get("options") or [])
            if isinstance(opt, dict) and opt.get("department") in VALID_DEPARTMENTS
        ]
        if not options:
            options = [
                {"label": "Accounts & Finance", "department": "finance"},
                {"label": "Exam Cell", "department": "exam"},
                {"label": "Academic Office", "department": "academic"},
                {"label": "Student Helpdesk", "department": "helpdesk"},
            ]
        return {
            "status": "clarification_needed",
            "prompt": ai_result.get("prompt", "Which office is this related to?"),
            "reason": ai_result.get("reason", "Selecting a department routes your request immediately."),
            "options": options[:4],
        }

    raw_depts = ai_result.get("departments") or []
    departments: List[str] = [d for d in raw_depts if d in VALID_DEPARTMENTS]

    if request.forcedDepartment and request.forcedDepartment in VALID_DEPARTMENTS:
        if request.forcedDepartment not in departments:
            departments.insert(0, request.forcedDepartment)

    if not departments:
        departments = ["helpdesk"]

    # Deduplicate while preserving order
    departments = list(dict.fromkeys(departments))[:3]

    priority = ai_result.get("priority", "P3")
    if priority not in VALID_PRIORITIES:
        priority = "P3"

    subject = str(ai_result.get("subject") or "Student Support Request")[:200]
    summary = ai_result.get("summary") or [message[:150]]
    if not isinstance(summary, list):
        summary = [str(summary)]

    details = ai_result.get("details") or [{"label": "Issue", "value": message}]
    if not isinstance(details, list):
        details = [{"label": "Issue", "value": message}]

    draft_reply = str(
        ai_result.get("draftReply")
        or f"Hi {student_context['firstName']}, we have received your request and our team is reviewing it now."
    )
    support_notice = ai_result.get("supportNotice")
    if not isinstance(support_notice, dict):
        support_notice = None

    case_id = "STD-" + uuid4().hex[:8].upper()
    created_tickets = []

    for dept in departments:
        new_ticket = Ticket(
            case_id=case_id,
            student_id=student.student_id,
            student_name=student.full_name,
            department=dept,
            subject=subject,
            description=message,
            priority=priority,
            status="open",
            summary_json=json.dumps(summary),
            details_json=json.dumps(details),
            draft_reply=draft_reply,
            support_notice_json=json.dumps(support_notice) if support_notice else None,
        )
        db.add(new_ticket)
        created_tickets.append(new_ticket)

    db.commit()
    for t in created_tickets:
        db.refresh(t)

    primary_ticket = created_tickets[0]

    return {
        "status": "routed",
        "reason": ai_result.get("reason", "Your issue has been classified and routed successfully."),
        "receipt": {
            "id": primary_ticket.id,
            "caseId": case_id,
            "studentId": student.student_id,
            "department": primary_ticket.department,
            "departments": departments,
            "priority": priority,
            "status": primary_ticket.status,
            "supportNotice": support_notice,
            "message": "Your support ticket has been created successfully.",
        },
    }