# Student Triage Desk

A clean, modular web application for plain-language student support intake and priority-sorted staff ticket triage. Students describe their issue in one message without filling out forms; the system classifies urgency and department(s), surfaces self-service answers when appropriate, and routes actionable cases with pre-populated student context and draft replies to staff.

## Repository Structure

```text
student-triage-desk/
├── .gitignore
├── README.md
├── frontend/
│   ├── index.html
│   ├── styles.css
│   ├── app.js
│   └── services/
│       └── triageApi.js
└── backend/
    └── .gitkeep
```

## Frontend Quick Start

The frontend uses zero-build ES modules and currently runs against an in-memory mock service in `frontend/services/triageApi.js`.

```bash
cd frontend
python3 -m http.server 4173 --bind 127.0.0.1
```

Open <http://127.0.0.1:4173/> in your browser:
- **Student view** (`#student`): Intake message box, example presets, "Already on file" student context card, instant FAQ / clarification prompts, and routing receipt.
- **Staff view** (`#staff`): Priority-sorted queue (`P1`–`P4`), department filter, live SLA countdowns, extracted student details, linked tasks, and one-click reply dispatch.

## Parallel Backend Development (Python · FastAPI · NLP · Scikit-learn · MySQL)

The UI in `frontend/app.js` communicates exclusively through the async functions exported by `frontend/services/triageApi.js`. Once the FastAPI service is built in `backend/`, swap the simulated function bodies in `triageApi.js` with `fetch()` calls without touching any UI code.

### Target Backend Stack
- **API Framework:** Python + FastAPI
- **Triage / Classification:** NLP preprocessing + Scikit-learn classifier for department routing, urgency/priority (`P1`–`P4`), FAQ matching, and confidence thresholding
- **Database:** MySQL for student profiles, cases, linked department tickets, SLA deadlines, and staff replies

### REST API Contracts

Full JSDoc request/response schemas are documented in `frontend/services/triageApi.js`:

| Endpoint | Method | Handler in `triageApi.js` | Purpose |
| :--- | :--- | :--- | :--- |
| `/api/student/profile` | `GET` | `getStudentProfile()` | Returns student context (`StudentProfile`) and example prompts |
| `/api/triage` | `POST` | `submitTriage(request)` | Runs NLP/ML triage and returns `faq`, `clarification_needed`, or `routed` receipt |
| `/api/tickets` | `GET` | `getTickets({ department, caseId })` | Returns priority-sorted `tickets`, queue `stats`, and optional `receipt` |
| `/api/tickets/:id/reply` | `POST` | `replyToTicket(ticketId, { message })` | Persists staff reply, marks ticket `replied`, and returns updated `ticket` |
