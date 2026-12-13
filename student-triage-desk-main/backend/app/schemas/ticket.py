from pydantic import BaseModel
from typing import Optional
from datetime import datetime


class TicketCreate(BaseModel):
    case_id: str
    student_id: str
    department: str
    description: str
    subject: Optional[str] = None
    priority: str = "P3"
    status: str = "open"


class TicketResponse(BaseModel):
    id: int
    case_id: str
    student_id: str
    department: str
    description: str
    subject: Optional[str] = None
    priority: str
    status: str
    created_at: Optional[datetime] = None

    class Config:
        from_attributes = True