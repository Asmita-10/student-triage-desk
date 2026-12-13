import json
from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.database.dependencies import get_db
from app.models.ticket import Ticket
from app.schemas.ticket import TicketCreate, TicketResponse

router = APIRouter()

DEPARTMENTS = {
    "finance": ("Accounts & Finance", "Accounts"),
    "exam": ("Exam Cell", "Exam Cell"),
    "academic": ("Academic Office", "Academic Office"),
    "hostel": ("Hostel Office", "Hostel"),
    "it": ("IT Support", "IT"),
    "library": ("Library", "Library"),
    "placement": ("Placement Cell", "Placement"),
    "helpdesk": ("Student Helpdesk", "Helpdesk"),
    "counselling": ("Counselling Support", "Counselling"),
}

PRIORITIES = {
    "P1": ("Critical", 15),
    "P2": ("High", 60),
    "P3": ("Standard", 480),
    "P4": ("Low", 1440),
}


class ReplyRequest(BaseModel):
    message: str


def _ensure_utc(dt: Optional[datetime]) -> datetime:
    if dt is None:
        return datetime.now(timezone.utc)
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def _safe_json_load(raw: Optional[str], default):
    if not raw:
        return default
    try:
        return json.loads(raw)
    except (json.JSONDecodeError, TypeError):
        return default


def serialize_ticket(ticket: Ticket, case_tickets: Optional[list[Ticket]] = None) -> dict:
    department_name, department_short = DEPARTMENTS.get(
        ticket.department,
        ("Student Helpdesk", "Helpdesk"),
    )
    priority_label, minutes = PRIORITIES.get(
        ticket.priority,
        ("Standard", 480),
    )

    created = _ensure_utc(ticket.created_at)
    due = created + timedelta(minutes=minutes)
    is_replied = ticket.status in ("resolved", "replied")

    summary = _safe_json_load(ticket.summary_json, [ticket.description[:150]])
    details = _safe_json_load(
        ticket.details_json,
        [{"label": "Issue", "value": ticket.description}],
    )

    linked = []
    if case_tickets:
        for other in case_tickets:
            if other.id == ticket.id:
                continue
            o_name, o_short = DEPARTMENTS.get(
                other.department, ("Student Helpdesk", "Helpdesk")
            )
            linked.append(
                {
                    "id": str(other.id),
                    "department": other.department,
                    "departmentName": o_name,
                    "departmentShort": o_short,
                    "status": "replied"
                    if other.status in ("resolved", "replied")
                    else "open",
                }
            )

    return {
        "id": str(ticket.id),
        "caseId": ticket.case_id,
        "department": ticket.department,
        "departmentName": department_name,
        "departmentShort": department_short,
        "priority": ticket.priority,
        "priorityLabel": priority_label,
        "slaRule": f"Expected response within {minutes} minutes",
        "status": "replied" if is_replied else "open",
        "studentName": ticket.student_name or "Aarav Mehta",
        "studentId": ticket.student_id,
        "subject": ticket.subject or "Student Support Request",
        "summary": summary,
        "details": details,
        "draftReply": ticket.draft_reply
        or "Your request has been received and is being reviewed by our team.",
        "sentReply": ticket.sent_reply,
        "createdAt": created.isoformat(),
        "dueAt": due.isoformat(),
        "repliedAt": _ensure_utc(ticket.replied_at).isoformat()
        if ticket.replied_at
        else None,
        "estimatedReplyMinutes": minutes,
        "isSample": False,
        "linkedTickets": linked,
    }


@router.post("/", response_model=TicketResponse)
def create_ticket(ticket: TicketCreate, db: Session = Depends(get_db)):
    new_ticket = Ticket(**ticket.model_dump())
    db.add(new_ticket)
    db.commit()
    db.refresh(new_ticket)
    return new_ticket


@router.get("/")
def get_tickets(
    department: str = "all",
    caseId: Optional[str] = None,
    db: Session = Depends(get_db),
):
    all_tickets = db.query(Ticket).all()

    by_case: dict[str, list[Ticket]] = {}
    for t in all_tickets:
        by_case.setdefault(t.case_id, []).append(t)

    all_tickets.sort(
        key=lambda t: (
            t.status != "open",
            {"P1": 1, "P2": 2, "P3": 3, "P4": 4}.get(t.priority, 3),
            _ensure_utc(t.created_at),
        )
    )

    filtered = [
        t
        for t in all_tickets
        if (department == "all" or t.department == department)
        and (caseId is None or t.case_id == caseId)
    ]

    open_tickets = [t for t in all_tickets if t.status == "open"]
    filtered_open = [t for t in filtered if t.status == "open"]

    now = datetime.now(timezone.utc)
    due_soon_count = 0
    for t in filtered_open:
        _, minutes = PRIORITIES.get(t.priority, ("Standard", 480))
        due_at = _ensure_utc(t.created_at) + timedelta(minutes=minutes)
        if (due_at - now).total_seconds() <= 300:
            due_soon_count += 1

    return {
        "tickets": [serialize_ticket(t, by_case.get(t.case_id)) for t in filtered],
        "stats": {
            "totalOpen": len(open_tickets),
            "filteredOpen": len(filtered_open),
            "criticalOpen": sum(1 for t in filtered_open if t.priority == "P1"),
            "dueSoonCount": due_soon_count,
        },
        "receipt": None,
    }


@router.put("/{ticket_id}/status", response_model=TicketResponse)
def update_ticket_status(
    ticket_id: int,
    status: str,
    db: Session = Depends(get_db),
):
    ticket = db.query(Ticket).filter(Ticket.id == ticket_id).first()
    if not ticket:
        raise HTTPException(status_code=404, detail="Ticket not found")

    if status not in ["open", "in_progress", "resolved", "replied"]:
        raise HTTPException(status_code=400, detail="Invalid ticket status")

    ticket.status = status
    db.commit()
    db.refresh(ticket)
    return ticket


@router.post("/{ticket_id}/reply")
def add_staff_reply(
    ticket_id: int,
    request: ReplyRequest,
    db: Session = Depends(get_db),
):
    ticket = db.query(Ticket).filter(Ticket.id == ticket_id).first()
    if not ticket:
        raise HTTPException(status_code=404, detail="Ticket not found")

    reply_text = request.message.strip()
    if not reply_text:
        raise HTTPException(status_code=400, detail="Reply message cannot be empty")

    ticket.sent_reply = reply_text
    ticket.replied_at = datetime.now(timezone.utc)
    ticket.status = "replied"

    db.commit()
    db.refresh(ticket)

    case_tickets = db.query(Ticket).filter(Ticket.case_id == ticket.case_id).all()
    return {
        "ticket": serialize_ticket(ticket, case_tickets),
    }