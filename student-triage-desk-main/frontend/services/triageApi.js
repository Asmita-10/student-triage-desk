/**
 * Student Triage Desk - Backend API Client
 * Connects the frontend to the FastAPI backend (same-origin on Vercel or local server).
 */

const API_BASE_URL = (typeof window !== 'undefined' && window.API_BASE_URL) || '';

/* =========================================================
   DEPARTMENT INFORMATION
========================================================= */

export const DEPARTMENTS = {
  finance: {
    id: 'finance',
    name: 'Accounts & Finance',
    short: 'Accounts',
    avgResponseMinutes: { P1: 15, P2: 60, P3: 480, P4: 1440 },
  },
  exam: {
    id: 'exam',
    name: 'Exam Cell',
    short: 'Exam Cell',
    avgResponseMinutes: { P1: 15, P2: 60, P3: 480, P4: 1440 },
  },
  academic: {
    id: 'academic',
    name: 'Academic Office',
    short: 'Academic Office',
    avgResponseMinutes: { P1: 15, P2: 60, P3: 480, P4: 1440 },
  },
  hostel: {
    id: 'hostel',
    name: 'Hostel Office',
    short: 'Hostel',
    avgResponseMinutes: { P1: 15, P2: 60, P3: 480, P4: 1440 },
  },
  it: {
    id: 'it',
    name: 'IT Support',
    short: 'IT',
    avgResponseMinutes: { P1: 15, P2: 60, P3: 480, P4: 1440 },
  },
  library: {
    id: 'library',
    name: 'Library',
    short: 'Library',
    avgResponseMinutes: { P1: 15, P2: 60, P3: 480, P4: 1440 },
  },
  placement: {
    id: 'placement',
    name: 'Placement Cell',
    short: 'Placement',
    avgResponseMinutes: { P1: 15, P2: 60, P3: 480, P4: 1440 },
  },
  helpdesk: {
    id: 'helpdesk',
    name: 'Student Helpdesk',
    short: 'Helpdesk',
    avgResponseMinutes: { P1: 15, P2: 60, P3: 480, P4: 1440 },
  },
  counselling: {
    id: 'counselling',
    name: 'Counselling Support',
    short: 'Counselling',
    avgResponseMinutes: { P1: 15, P2: 60, P3: 480, P4: 1440 },
  },
};

export const PRIORITIES = {
  P1: {
    code: 'P1',
    label: 'Critical',
    studentLabel: 'Urgent',
    rank: 1,
    slaRule: '15-minute response',
  },
  P2: {
    code: 'P2',
    label: 'High',
    studentLabel: 'High priority',
    rank: 2,
    slaRule: '1-hour response',
  },
  P3: {
    code: 'P3',
    label: 'Standard',
    studentLabel: 'Standard',
    rank: 3,
    slaRule: '8-hour response',
  },
  P4: {
    code: 'P4',
    label: 'Low',
    studentLabel: 'Low priority',
    rank: 4,
    slaRule: '24-hour response',
  },
};

/* =========================================================
   API REQUEST HELPER
========================================================= */

async function apiRequest(endpoint, options = {}) {
  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({}));

    throw new Error(
      error.detail || `Backend request failed: ${response.status}`
    );
  }

  return response.json();
}

/* =========================================================
   STUDENT PROFILE
   GET /api/student/profile
========================================================= */

export async function getStudentProfile() {
  return apiRequest('/api/student/profile');
}

/* =========================================================
   TRIAGE SUBMISSION
   POST /api/triage/
========================================================= */

export async function submitTriage(request) {
  const result = await apiRequest('/api/triage/', {
    method: 'POST',
    body: JSON.stringify({
      studentId: request.studentId,
      message: request.message,
      forcedDepartment: request.forcedDepartment || null,
      confirmed: Boolean(request.confirmed),
      skipFaq: Boolean(request.skipFaq),
      note: request.note || null,
    }),
  });

  if (result.status !== 'routed') {
    return result;
  }

  const backendReceipt = result.receipt;

  const ticketData = await getTickets({
    department: 'all',
    caseId: backendReceipt.caseId,
  });

  const tickets = ticketData.tickets || [];

  const priority = backendReceipt.priority || 'P3';
  const priorityInfo = PRIORITIES[priority] || PRIORITIES.P3;

  const estimatedMinutes = Math.max(
    1,
    ...tickets.map((ticket) => ticket.estimatedReplyMinutes || 0)
  );

  const estimatedReplyText =
    estimatedMinutes < 60
      ? `${estimatedMinutes} mins`
      : estimatedMinutes < 1440
        ? `~${Math.round(estimatedMinutes / 60)} hrs`
        : `~${Math.round(estimatedMinutes / 1440)} days`;

  return {
    status: 'routed',

    receipt: {
      caseId: backendReceipt.caseId,
      priority,
      priorityLabel: priorityInfo.studentLabel,
      estimatedReplyMinutes: estimatedMinutes,
      estimatedReplyText,
      supportNotice: backendReceipt.supportNotice || null,

      tickets: tickets.map((ticket) => ({
        id: ticket.id,
        department: ticket.department,
        departmentName: ticket.departmentName,
        departmentShort: ticket.departmentShort,
        priority: ticket.priority,
        status: ticket.status,
        createdAt: ticket.createdAt,
        estimatedReplyAt: ticket.dueAt,
        sentReply: ticket.sentReply,
        repliedAt: ticket.repliedAt,
      })),
    },
  };
}

/* =========================================================
   GET TICKETS
   GET /api/tickets/
========================================================= */

export async function getTickets(params = {}) {
  const query = new URLSearchParams();

  query.set('department', params.department || 'all');

  if (params.caseId !== undefined && params.caseId !== null) {
    query.set('caseId', params.caseId);
  }

  const result = await apiRequest(`/api/tickets/?${query.toString()}`);

  return {
    tickets: result.tickets || [],

    stats: result.stats || {
      totalOpen: 0,
      filteredOpen: 0,
      criticalOpen: 0,
      dueSoonCount: 0,
    },

    receipt: result.receipt || null,
  };
}

/* =========================================================
   STAFF REPLY
   POST /api/tickets/{ticket_id}/reply
========================================================= */

export async function replyToTicket(ticketId, request) {
  return apiRequest(`/api/tickets/${ticketId}/reply`, {
    method: 'POST',
    body: JSON.stringify({
      message: request.message,
    }),
  });
}
