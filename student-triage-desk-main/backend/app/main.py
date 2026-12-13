import os
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.api import student, tickets, triage
from app.database.connection import Base, SessionLocal, engine
from app.models import Student, Ticket  # noqa: F401
from app.api.student import ensure_default_student

# Ensure database tables exist on cold start (important for serverless & fresh DBs)
Base.metadata.create_all(bind=engine)
with SessionLocal() as _db:
    ensure_default_student(_db)

app = FastAPI(
    title="Student Triage Desk API",
    description="Backend API for the Student Support Triage System (Gemini API)",
    version="1.1.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(student.router, prefix="/api/student", tags=["Student"])
app.include_router(tickets.router, prefix="/api/tickets", tags=["Tickets"])
app.include_router(triage.router, prefix="/api/triage", tags=["AI Triage"])


@app.get("/api/health")
@app.get("/health")
def health_check():
    return {
        "status": "healthy",
        "geminiConfigured": bool(os.getenv("GEMINI_API_KEY", "").strip()),
        "message": "Backend is running successfully",
    }


# Serve frontend static files when running locally (Vercel routes static files via vercel.json)
_FRONTEND_DIR = Path(__file__).resolve().parents[2] / "frontend"
if _FRONTEND_DIR.is_dir() and not os.getenv("VERCEL"):
    app.mount("/", StaticFiles(directory=str(_FRONTEND_DIR), html=True), name="frontend")
