/**
 * @fileoverview Triage Desk API client & simulated mock backend.
 *
 * All hardcoded sample student data, initial staff tickets, and the simulated
 * keyword-matching triage engine live in this module. UI views communicate
 * exclusively through the exported async functions so a backend developer can
 * replace each function body with real `fetch(...)` calls without modifying
 * any UI component.
 *
 * REST Endpoints Represented:
 * - GET  /api/student/profile     -> {@link getStudentProfile}
 * - POST /api/triage              -> {@link submitTriage}
 * - GET  /api/tickets             -> {@link getTickets}
 * - POST /api/tickets/:id/reply   -> {@link replyToTicket}
 */

/* ==========================================================================
 * Type Definitions / API Contracts (JSDoc)
 * ========================================================================== */

/**
 * @typedef {'P1'|'P2'|'P3'|'P4'} PriorityCode
 */

/**
 * @typedef {'finance'|'exam'|'academic'|'hostel'|'it'|'library'|'placement'|'helpdesk'|'counselling'} DepartmentId
 */

/**
 * @typedef {Object} DepartmentMeta
 * @property {DepartmentId} id
 * @property {string} name
 * @property {string} short
 * @property {Record<PriorityCode, number>} avgResponseMinutes
 */

/**
 * @typedef {Object} PriorityMeta
 * @property {PriorityCode} code
 * @property {string} label - Staff-facing priority label (e.g. "Critical")
 * @property {string} studentLabel - Student-facing priority label (e.g. "Urgent")
 * @property {number} rank - Sort order (1 = highest)
 * @property {string} slaRule - Human-readable SLA rule
 */

/**
 * @typedef {Object} StudentExam
 * @property {string} course
 * @property {string} when
 * @property {string} venue
 */

/**
 * @typedef {Object} StudentProfile
 * @property {string} id
 * @property {string} name
 * @property {string} firstName
 * @property {string} program
 * @property {string} semester
 * @property {string} hostel
 * @property {StudentExam} nextExam
 */

/**
 * @typedef {Object} ExamplePrompt
 * @property {string} label
 * @property {string} message
 */

/**
 * Response for `GET /api/student/profile`
 * @typedef {Object} StudentProfileResponse
 * @property {StudentProfile} student
 * @property {ExamplePrompt[]} examples
 */

/**
 * Request body for `POST /api/triage`
 * @typedef {Object} TriageRequest
 * @property {string} studentId - Student roll/ID on file (e.g. "22BCE1047")
 * @property {string} message - Plain-language message submitted by the student
 * @property {DepartmentId} [forcedDepartment] - Optional department chosen during clarification or FAQ fallback
 * @property {boolean} [confirmed] - True when student explicitly selected a category or escalated from FAQ
 * @property {boolean} [skipFaq] - True when self-service FAQ did not resolve the issue
 * @property {string} [note] - Optional context note attached to the ticket
 */

/**
 * @typedef {Object} FaqArticle
 * @property {string} key
 * @property {DepartmentId} department
 * @property {string} title
 * @property {string} where
 * @property {string} answer
 */

/**
 * @typedef {Object} ClarificationOption
 * @property {DepartmentId} department
 * @property {string} label
 */

/**
 * @typedef {Object} ReceiptTicketItem
 * @property {string} id
 * @property {DepartmentId} department
 * @property {string} departmentName
 * @property {string} departmentShort
 * @property {PriorityCode} priority
 * @property {'open'|'replied'} status
 * @property {string} createdAt - ISO 8601 timestamp
 * @property {string} estimatedReplyAt - ISO 8601 timestamp
 * @property {string|null} sentReply
 * @property {string|null} repliedAt - ISO 8601 timestamp or null
 */

/**
 * @typedef {Object} SupportNotice
 * @property {'urgent'|'gentle'} level
 * @property {string} title
 * @property {string} body
 */

/**
 * @typedef {Object} RoutingReceipt
 * @property {number} caseId
 * @property {PriorityCode} priority
 * @property {string} priorityLabel
 * @property {number} estimatedReplyMinutes
 * @property {string} estimatedReplyText
 * @property {SupportNotice|null} supportNotice
 * @property {ReceiptTicketItem[]} tickets
 */

/**
 * Response body for `POST /api/triage`
 * @typedef {Object} TriageResponse
 * @property {'faq'|'clarification_needed'|'routed'} status
 * @property {FaqArticle} [faq] - Present when status === 'faq'
 * @property {string} [prompt] - Present when status === 'clarification_needed'
 * @property {string} [reason] - Present when status === 'clarification_needed'
 * @property {ClarificationOption[]} [options] - Present when status === 'clarification_needed'
 * @property {RoutingReceipt} [receipt] - Present when status === 'routed'
 */

/**
 * @typedef {Object} TicketDetailRow
 * @property {string} label
 * @property {string} value
 */

/**
 * @typedef {Object} LinkedTicketSummary
 * @property {string} id
 * @property {DepartmentId} department
 * @property {string} departmentShort
 * @property {PriorityCode} priority
 * @property {'open'|'replied'} status
 */

/**
 * Ticket resource returned by `GET /api/tickets` and `POST /api/tickets/:id/reply`
 * @typedef {Object} Ticket
 * @property {string} id
 * @property {number|string} caseId
 * @property {DepartmentId} department
 * @property {string} departmentName
 * @property {string} departmentShort
 * @property {PriorityCode} priority
 * @property {string} priorityLabel
 * @property {string} slaRule
 * @property {'open'|'replied'} status
 * @property {string} studentName
 * @property {string} studentId
 * @property {string[]} summary
 * @property {TicketDetailRow[]} details
 * @property {string} draftReply
 * @property {string|null} sentReply
 * @property {string} createdAt - ISO 8601 timestamp
 * @property {string} dueAt - ISO 8601 timestamp
 * @property {string|null} repliedAt - ISO 8601 timestamp or null
 * @property {number} estimatedReplyMinutes
 * @property {boolean} isSample
 * @property {LinkedTicketSummary[]} linkedTickets
 */

/**
 * @typedef {Object} TicketStats
 * @property {number} totalOpen
 * @property {number} filteredOpen
 * @property {number} criticalOpen
 * @property {number} dueSoonCount
 */

/**
 * Query parameters for `GET /api/tickets`
 * @typedef {Object} GetTicketsParams
 * @property {DepartmentId|'all'} [department]
 * @property {number|string} [caseId]
 */

/**
 * Response body for `GET /api/tickets`
 * @typedef {Object} GetTicketsResponse
 * @property {Ticket[]} tickets
 * @property {TicketStats} stats
 * @property {RoutingReceipt|null} [receipt] - Present when `caseId` query param is supplied
 */

/**
 * Request body for `POST /api/tickets/:id/reply`
 * @typedef {Object} ReplyTicketRequest
 * @property {string} message - Final reply text to send to the student
 */

/**
 * Response body for `POST /api/tickets/:id/reply`
 * @typedef {Object} ReplyTicketResponse
 * @property {Ticket} ticket
 */

/* ==========================================================================
 * Reference Metadata & Sample Data (Mock Database)
 * ========================================================================== */

/** @type {Record<DepartmentId, DepartmentMeta>} */
export const DEPARTMENTS = {
  finance: {
    id: 'finance',
    name: 'Accounts & Finance',
    short: 'Accounts',
    avgResponseMinutes: { P1: 11, P2: 60, P3: 480, P4: 1440 },
  },
  exam: {
    id: 'exam',
    name: 'Exam Cell',
    short: 'Exam Cell',
    avgResponseMinutes: { P1: 9, P2: 50, P3: 480, P4: 1440 },
  },
  academic: {
    id: 'academic',
    name: 'Academic Office',
    short: 'Academic Office',
    avgResponseMinutes: { P1: 12, P2: 70, P3: 600, P4: 1440 },
  },
  hostel: {
    id: 'hostel',
    name: 'Hostel Office',
    short: 'Hostel Office',
    avgResponseMinutes: { P1: 12, P2: 75, P3: 420, P4: 1440 },
  },
  it: {
    id: 'it',
    name: 'IT Helpdesk',
    short: 'IT Helpdesk',
    avgResponseMinutes: { P1: 8, P2: 40, P3: 300, P4: 1440 },
  },
  library: {
    id: 'library',
    name: 'Library',
    short: 'Library',
    avgResponseMinutes: { P1: 12, P2: 90, P3: 600, P4: 1440 },
  },
  placement: {
    id: 'placement',
    name: 'Placement Cell',
    short: 'Placement Cell',
    avgResponseMinutes: { P1: 12, P2: 90, P3: 600, P4: 1440 },
  },
  helpdesk: {
    id: 'helpdesk',
    name: 'Student Help Desk',
    short: 'Help Desk',
    avgResponseMinutes: { P1: 10, P2: 45, P3: 240, P4: 1440 },
  },
  counselling: {
    id: 'counselling',
    name: 'Counselling Centre',
    short: 'Counselling',
    avgResponseMinutes: { P1: 6, P2: 30, P3: 240, P4: 1440 },
  },
};

/** @type {Record<PriorityCode, PriorityMeta>} */
export const PRIORITIES = {
  P1: { code: 'P1', label: 'Critical', studentLabel: 'Urgent', rank: 1, slaRule: '15-minute response' },
  P2: { code: 'P2', label: 'High', studentLabel: 'High priority', rank: 2, slaRule: '2-hour response' },
  P3: { code: 'P3', label: 'Standard', studentLabel: 'Standard', rank: 3, slaRule: '1 working day' },
  P4: { code: 'P4', label: 'Low', studentLabel: 'Low priority', rank: 4, slaRule: '2 working days' },
};

const SLA_MINUTES = { P1: 15, P2: 120, P3: 1440, P4: 2880 };

const SAMPLE_STUDENT_RECORD = {
  id: '22BCE1047',
  name: 'Aarav Mehta',
  firstName: 'Aarav',
  program: 'B.Tech Computer Science',
  semester: 'Semester 5',
  hostel: 'Hostel B, Room 214',
  nextExam: {
    course: 'Operating Systems (CS3201)',
    when: 'Tomorrow, 9:00 AM',
    venue: 'Block C, Hall 4',
  },
  payment: {
    ref: 'UPI-4471920385',
    amount: '₹48,500',
    date: '9 Dec',
    mode: 'UPI',
    status: 'Pending reconciliation',
  },
  attendance: '71% overall',
  credits: '22 of 24 registered',
};

/** @type {ExamplePrompt[]} */
const SAMPLE_EXAMPLES = [
  {
    label: 'Hall ticket blocked',
    message: 'I paid my fee 3 days ago, my hall ticket is blocked, and my exam is tomorrow at 9 AM!',
  },
  {
    label: 'Simple question',
    message: 'Where do I download a bonafide form?',
  },
  {
    label: 'Overwhelmed',
    message:
      "I'm so overwhelmed. I have 3 backlogs, my attendance is short and I can't take this anymore, I want to give up.",
  },
  {
    label: 'Too vague',
    message: "Something is wrong with my account and I don't know who to ask.",
  },
];

/** @type {ClarificationOption[]} */
const CLARIFICATION_OPTIONS = [
  { department: 'finance', label: 'Fees or payment' },
  { department: 'exam', label: 'Exam or hall ticket' },
  { department: 'academic', label: 'Courses or attendance' },
  { department: 'hostel', label: 'Hostel' },
  { department: 'it', label: 'Portal or login' },
  { department: 'helpdesk', label: 'Something else' },
];

const FAQS = [
  {
    key: 'bonafide',
    re: /bona ?fide/i,
    department: 'academic',
    title: 'Bonafide certificate',
    where: 'Portal → Documents → Bonafide Certificate',
    answer:
      'Pick the purpose (bank, visa, scholarship) and it generates instantly with a QR code. For a stamped paper copy, collect it from the Academic Office counter the next working day.',
  },
  {
    key: 'receipt',
    re: /(fee|payment)\s+(receipt|slip)|receipt/i,
    department: 'finance',
    title: 'Fee receipt',
    where: 'Portal → Finance → Payment History',
    answer:
      'Open any payment in your history and choose Download receipt. Payments from the last 24 hours can take a few hours to appear.',
  },
  {
    key: 'timetable',
    re: /(exam\s*)?(time ?table|date ?sheet|exam schedule)/i,
    department: 'exam',
    title: 'Exam timetable',
    where: 'Portal → Exams → Schedule',
    answer:
      'Your personal schedule lists each paper with date, time and hall. It also syncs to a calendar link at the bottom of the page.',
  },
  {
    key: 'library',
    re: /library.*(timings?|hours|open|close)|(timings?|hours).*library/i,
    department: 'library',
    title: 'Library hours',
    where: 'Library page → Hours',
    answer:
      'The reading room opens 8:00 AM to 10:00 PM on weekdays and 9:00 AM to 6:00 PM on weekends. Issue and return counters close two hours earlier.',
  },
  {
    key: 'password',
    re: /(reset|forgot|forgotten|change).{0,20}password/i,
    department: 'it',
    loose: true,
    title: 'Password reset',
    where: 'Portal login → Forgot password',
    answer:
      'Enter your student ID and an OTP goes to your registered mobile number. The new password works across the portal, LMS and campus Wi-Fi.',
  },
];

const INTENT_RULES = {
  finance: [
    [/\b(fees?|tuition|dues|challan)\b/i, 2],
    [/\b(paid|payment|pay|upi|transaction|txn|deducted|debited|refund(ed)?|receipt|credited|disbursed)\b/i, 2],
    [/\bscholarships?\b/i, 2],
  ],
  exam: [
    [/hall ?tickets?|admit cards?/i, 3],
    [/\b(exams?|papers?)\b/i, 1],
    [/\b(revaluation|re-?evaluation|marksheet|results?|marks|backlogs?|supplementary)\b/i, 2],
  ],
  academic: [[/\b(attendance|elective|credits?|registration|enrol\w*|timetable|syllabus|transcript|course)\b/i, 2]],
  hostel: [
    [/\b(hostel|warden|mess|roommate|room)\b/i, 2],
    [/\b(fan|leak\w*|plumbing|bulb|noise)\b/i, 1],
  ],
  it: [
    [/\b(wi-?fi|internet|portal|login|log in|password|otp|lms|erp|email)\b/i, 2],
    [/\b(not working|error|locked out|can'?t access|cannot access)\b/i, 1],
  ],
  library: [
    [/\b(library|librarian|books?)\b/i, 2],
    [/\boverdue\b/i, 1],
  ],
  placement: [[/\b(internship|placements?|interview|offer letter|recruiter|resume)\b/i, 2]],
};

const TIME_PATTERN =
  /\b(tomorrow|tonight|today|this morning|right now|asap|urgent(ly)?|immediately|in (an|\d+) hours?|\d{1,2}(:\d{2})?\s?(am|pm))\b/i;
const BLOCK_PATTERN =
  /\b(blocked|can'?t|cannot|unable to|not (allowed|generated|working|showing|opening|coming)|stuck|denied|locked)\b/i;
const DEADLINE_PATTERN = /\b(deadline|last date|due (today|tomorrow|tonight)|submit by|closes?|this week)\b/i;
const SEVERE_DISTRESS_PATTERN =
  /(kill myself|end it all|end my life|don'?t want to (live|be here|exist)|suicid\w*|hurt myself|no reason to live)/i;
const MODERATE_DISTRESS_PATTERN =
  /(can'?t (take|cope|handle|do) (this|it)( anymore)?|overwhelm\w*|panic\w*|breaking down|hopeless|give up|crying|anxi\w+|terrified|drowning|falling apart|losing it)/i;
const MILD_STRESS_PATTERN = /(stress\w*|worried|scared|nervous|tense|exhausted|!{2,})/i;

/* ==========================================================================
 * In-Memory Mock Store
 * ========================================================================== */

const store = {
  caseNo: 4920,
  taskNo: 1,
  cases: [],
  tasks: [],
};

function createSeededTicket({ department, priority, minutesAgo, studentName, studentId, summary, details, draftReply }) {
  const id = `t${store.taskNo++}`;
  const createdMs = Date.now() - minutesAgo * 60000;
  const dueMs = createdMs + SLA_MINUTES[priority] * 60000;
  const caseId = `s${id}`;

  store.cases.push({
    id: caseId,
    deptKeys: [department],
    supportLevel: 'none',
    createdAtMs: createdMs,
  });

  store.tasks.push({
    id,
    caseId,
    department,
    priority,
    status: 'open',
    studentName,
    studentId,
    summary,
    details: [{ label: 'Student', value: `${studentName} · ${studentId}` }, ...details],
    draftReply,
    sentReply: null,
    createdAtMs: createdMs,
    dueAtMs: dueMs,
    repliedAtMs: null,
    estimatedReplyMinutes: 0,
    isSample: true,
  });
}

function initializeMockData() {
  createSeededTicket({
    department: 'it',
    priority: 'P2',
    minutesAgo: 35,
    studentName: 'Priya Sharma',
    studentId: '22BIT0215',
    summary: ['Priya is locked out of the LMS; OTP is not arriving.', 'Assignment due tonight at 11:59 PM.'],
    details: [
      { label: 'Failed attempts', value: '5 in the last hour' },
      { label: 'OTP delivery', value: 'SMS gateway reports failure' },
      { label: 'Deadline', value: 'Tonight, 11:59 PM' },
    ],
    draftReply:
      'Hi Priya, I have unlocked your LMS account and sent a temporary password to your registered email. If your assignment misses the 11:59 PM cut-off because of this, reply here and we will note it for your instructor. — IT Helpdesk',
  });

  createSeededTicket({
    department: 'finance',
    priority: 'P2',
    minutesAgo: 20,
    studentName: 'Neha Desai',
    studentId: '21BCE0678',
    summary: [
      'Neha says her scholarship has not been credited.',
      'Fee deadline is today; ERP shows the claim as in verification.',
    ],
    details: [
      { label: 'Scholarship', value: 'Merit grant, 2nd instalment' },
      { label: 'ERP status', value: 'In verification' },
      { label: 'Deadline', value: 'Today' },
    ],
    draftReply:
      'Hi Neha, your scholarship is in the final verification step. I have asked for a fee extension until [date] so you will not be charged a late fee. — Accounts',
  });

  createSeededTicket({
    department: 'hostel',
    priority: 'P3',
    minutesAgo: 118,
    studentName: 'Imran Khan',
    studentId: '23BEC0820',
    summary: ['Imran reports a broken ceiling fan.', 'Room 118, Hostel A. No earlier tickets.'],
    details: [
      { label: 'Allotment', value: 'Hostel A, Room 118' },
      { label: 'Open maintenance tickets', value: 'None' },
    ],
    draftReply:
      'Hi Imran, thanks for reporting this. The maintenance team will visit Room 118 by [time] tomorrow. — Hostel Office',
  });

  createSeededTicket({
    department: 'library',
    priority: 'P4',
    minutesAgo: 52,
    studentName: 'Karthik Rao',
    studentId: '22BME0391',
    summary: ['Karthik disputes a ₹120 library fine.', 'Return was logged one day late in the system.'],
    details: [
      { label: 'Fine', value: '₹120' },
      { label: 'Book', value: 'Engineering Thermodynamics' },
      { label: 'Due / returned', value: '3 Dec / 4 Dec' },
    ],
    draftReply: 'Hi Karthik, I have checked the return log and [waived / confirmed] the fine. — Library',
  });
}

initializeMockData();

/* ==========================================================================
 * Simulated Triage Engine & Formatting Helpers
 * ========================================================================== */

function joinNames(items) {
  if (items.length < 3) return items.join(' & ');
  return `${items.slice(0, -1).join(', ')} & ${items[items.length - 1]}`;
}

function formatEtaText(minutes) {
  if (minutes < 60) return `${minutes} min${minutes === 1 ? '' : 's'}`;
  if (minutes < 1440) {
    const hours = Math.round(minutes / 60);
    return `~${hours} hr${hours === 1 ? '' : 's'}`;
  }
  const days = Math.round(minutes / 1440);
  return `~${days} working day${days === 1 ? '' : 's'}`;
}

function computeEtaMinutes(department, priority) {
  const openCount = store.tasks.filter((t) => t.department === department && t.status === 'open').length;
  const base = DEPARTMENTS[department].avgResponseMinutes[priority];
  const adjusted = Math.round(base * (1 + 0.08 * openCount));
  return priority === 'P1' ? Math.min(adjusted, 14) : adjusted;
}

function analyzeMessage(rawMessage, forcedDepartments = []) {
  const msg = rawMessage.trim();
  const scores = {};

  Object.keys(INTENT_RULES).forEach((dept) => {
    let score = 0;
    INTENT_RULES[dept].forEach(([pattern, weight]) => {
      if (pattern.test(msg)) score += weight;
    });
    if (score > 0) scores[dept] = score;
  });

  const hasTime = TIME_PATTERN.test(msg);
  const hasBlocking = BLOCK_PATTERN.test(msg);
  const hasDeadline = DEADLINE_PATTERN.test(msg);

  const supportTier = SEVERE_DISTRESS_PATTERN.test(msg)
    ? 'severe'
    : MODERATE_DISTRESS_PATTERN.test(msg)
      ? 'moderate'
      : 'none';

  const tone =
    supportTier === 'severe'
      ? 'In crisis'
      : supportTier === 'moderate'
        ? 'Overwhelmed'
        : MILD_STRESS_PATTERN.test(msg) || (hasTime && hasBlocking)
          ? 'Stressed'
          : 'Calm';

  const keys = Object.keys(scores)
    .filter((k) => scores[k] >= 2)
    .sort((a, b) => scores[b] - scores[a]);

  forcedDepartments.forEach((dept) => {
    if (dept && !keys.includes(dept)) keys.push(dept);
  });

  const totalScore = keys.reduce((acc, k) => acc + (scores[k] || 0), 0);
  const distressOnly = supportTier !== 'none' && keys.length === 0;
  const routingConfidence = forcedDepartments.length
    ? 0.93
    : distressOnly
      ? 0.95
      : keys.length
        ? Math.min(0.97, 0.45 + 0.1 * totalScore)
        : 0.3;

  const examSoon = (keys.includes('exam') || /\bexams?\b|hall ?ticket/i.test(msg)) && hasTime;

  let priority = 'P3';
  if (hasTime || hasDeadline) priority = 'P2';
  if (examSoon && (hasBlocking || keys.includes('finance'))) {
    priority = 'P1';
  } else if (
    !(hasTime || hasDeadline) &&
    keys.length > 0 &&
    keys.every((k) => k === 'library' || k === 'placement')
  ) {
    priority = 'P4';
  }

  const agoMatch = msg.match(/\b(\d+|a|one|two|three|four|five|six)\s+days?\s+ago\b/i);
  const refMatch = msg.match(/\b(?:upi|txn|ref|utr)[\s:#-]*([A-Z0-9]{8,})\b/i) || msg.match(/\b(\d{10,14})\b/);

  return {
    msg,
    keys,
    priority,
    supportTier,
    tone,
    needsClarification: Math.round(routingConfidence * 100) < 85 && supportTier === 'none',
    signals: { time: hasTime, blocking: hasBlocking, deadline: hasDeadline },
    examSoon,
    paidAgo: agoMatch ? agoMatch[0] : null,
    quotedRef: refMatch ? refMatch[1] || refMatch[0] : null,
    topic: {
      hallTicket: /hall ?ticket|admit card/i.test(msg),
      scholarship: /scholarship/i.test(msg),
      refund: /refund/i.test(msg),
    },
  };
}

function matchFaq(analysis) {
  if (analysis.supportTier !== 'none' || analysis.signals.time) return null;
  const isQuestion = /\b(where|how|what|when|can i|do i)\b/i.test(analysis.msg);
  for (const faq of FAQS) {
    if (faq.re.test(analysis.msg) && (isQuestion || faq.loose)) {
      return {
        key: faq.key,
        department: faq.department,
        title: faq.title,
        where: faq.where,
        answer: faq.answer,
      };
    }
  }
  return null;
}

function buildSummary(department, analysis, caseRecord) {
  const first = SAMPLE_STUDENT_RECORD.firstName;
  const P = SAMPLE_STUDENT_RECORD;
  const others = caseRecord.deptKeys
    .filter((k) => k !== department && k !== 'counselling')
    .map((k) => DEPARTMENTS[k].short);
  const linkedNote = others.length ? `Linked with ${joinNames(others)}.` : '';
  const urgencyNote = analysis.examSoon
    ? 'Exam starts tomorrow, 9:00 AM.'
    : analysis.signals.time || analysis.signals.deadline
      ? 'Student mentions a deadline.'
      : '';

  let line1 = '';
  let line2 = '';

  switch (department) {
    case 'finance':
      line1 = analysis.topic.scholarship
        ? `${first} asks why a scholarship has not been credited.`
        : analysis.topic.refund
          ? `${first} is asking about a refund.`
          : `${first} says the fee was paid${analysis.paidAgo ? ` ${analysis.paidAgo}` : ''} but it is not reflected.`;
      line2 = `ERP: ${P.payment.amount} via ${P.payment.mode} on ${P.payment.date} is ${P.payment.status.toLowerCase()}. ${urgencyNote} ${linkedNote}`;
      break;
    case 'exam':
      line1 = analysis.topic.hallTicket
        ? `${first} cannot download the hall ticket for ${P.nextExam.course}.`
        : `${first} has a query on results, marks or backlogs.`;
      line2 = `${analysis.topic.hallTicket ? 'Hall ticket is blocked by a dues flag. ' : ''}${urgencyNote} ${linkedNote}`;
      break;
    case 'academic':
      line1 = `${first} has an attendance or course registration issue.`;
      line2 = `Attendance on file: ${P.attendance}. ${urgencyNote} ${linkedNote}`;
      break;
    case 'hostel':
      line1 = `${first} reports a hostel problem.`;
      line2 = `${P.hostel}. ${urgencyNote} ${linkedNote}`;
      break;
    case 'it':
      line1 = `${first} cannot access a campus system.`;
      line2 = `Last login 11 Dec, 18:42. ${urgencyNote} ${linkedNote}`;
      break;
    case 'library':
      line1 = `${first} has a library query.`;
      line2 = `2 books issued, ₹40 fine on file. ${linkedNote}`;
      break;
    case 'placement':
      line1 = `${first} has a placement or internship query.`;
      line2 = `CGPA 8.1, 4 eligible drives. ${linkedNote}`;
      break;
    case 'helpdesk':
      line1 = `${first} wrote in without a clear category.`;
      line2 = `Needs a person to read it and route it. ${urgencyNote}`;
      break;
    case 'counselling':
      if (analysis.supportTier === 'severe') {
        line1 = `${first}'s message contains language about self-harm.`;
        line2 = 'Call now. Escalate to the duty counsellor if no answer in 10 minutes.';
      } else {
        line1 = `${first} sounds ${analysis.tone.toLowerCase()}. A gentle check-in is suggested.`;
        const practical = caseRecord.deptKeys
          .filter((k) => k !== 'counselling')
          .map((k) => DEPARTMENTS[k].short);
        line2 = practical.length
          ? `Practical issues also raised: ${joinNames(practical)}. Share only this summary.`
          : 'No other practical issue raised.';
      }
      break;
  }

  if (caseRecord.note) {
    line2 = `${caseRecord.note} ${line2}`.trim();
  }

  return [line1, line2.replace(/\s+/g, ' ').trim()];
}

function buildDetails(department, analysis, caseRecord) {
  const P = SAMPLE_STUDENT_RECORD;
  const rows = [
    { label: 'Student', value: `${P.name} · ${P.id}` },
    { label: 'Programme', value: `${P.program}, ${P.semester}` },
  ];

  switch (department) {
    case 'finance':
      rows.push({
        label: 'Student says',
        value: analysis.paidAgo ? `Paid ${analysis.paidAgo}` : 'Payment problem, no date given',
      });
      rows.push({
        label: 'Payment on file',
        value: `${P.payment.amount} via ${P.payment.mode} on ${P.payment.date}`,
      });
      rows.push({
        label: 'Reference',
        value: `${P.payment.ref}${analysis.quotedRef ? ` (student quoted ${analysis.quotedRef})` : ''}`,
      });
      rows.push({ label: 'ERP status', value: P.payment.status });
      if (analysis.examSoon) rows.push({ label: 'Deadline', value: P.nextExam.when });
      break;
    case 'exam':
      rows.push({ label: 'Hall ticket', value: analysis.topic.hallTicket ? 'Blocked: dues flag' : 'Not the issue raised' });
      rows.push({ label: 'Exam', value: P.nextExam.course });
      rows.push({ label: 'Starts', value: `${P.nextExam.when} · ${P.nextExam.venue}` });
      if (caseRecord.deptKeys.includes('finance')) {
        rows.push({ label: 'Waiting on', value: 'Accounts to confirm payment' });
      }
      break;
    case 'academic':
      rows.push({ label: 'Attendance', value: P.attendance });
      rows.push({ label: 'Credits', value: P.credits });
      break;
    case 'hostel':
      rows.push({ label: 'Allotment', value: P.hostel });
      rows.push({ label: 'Open maintenance tickets', value: 'None' });
      break;
    case 'it':
      rows.push({ label: 'Portal account', value: 'Active' });
      rows.push({ label: 'Last login', value: '11 Dec, 18:42' });
      rows.push({ label: 'Failed attempts', value: '3 in the last hour' });
      break;
    case 'library':
      rows.push({ label: 'Books issued', value: '2' });
      rows.push({ label: 'Outstanding fine', value: '₹40' });
      break;
    case 'placement':
      rows.push({ label: 'CGPA', value: '8.1' });
      rows.push({ label: 'Eligible drives', value: '4' });
      break;
    case 'helpdesk':
      rows.push({ label: 'Routing reason', value: 'Routed for manual review' });
      rows.push({ label: 'Student category', value: caseRecord.confirmed ? 'Something else' : 'Unspecified' });
      break;
    case 'counselling':
      rows.push({ label: 'Hostel', value: P.hostel });
      rows.push({
        label: 'Suggested contact',
        value: analysis.supportTier === 'severe' ? 'Phone call now' : 'Gentle message, offer a call today',
      });
      rows.push({ label: 'Privacy', value: 'Summary only. The full message stays with this team.' });
      break;
  }

  return rows;
}

function buildDraftReply(department, analysis, caseRecord) {
  const f = SAMPLE_STUDENT_RECORD.firstName;
  const P = SAMPLE_STUDENT_RECORD;
  const hasExam = caseRecord.deptKeys.includes('exam');
  const hasFinance = caseRecord.deptKeys.includes('finance');

  switch (department) {
    case 'finance':
      if (analysis.topic.scholarship) {
        return `Hi ${f}, thanks for flagging this. Your scholarship of [amount] is currently [status in the disbursement file]. [Expected credit date, or what we need from you]. We will update you here once it is confirmed. — Accounts`;
      }
      if (analysis.topic.refund) {
        return `Hi ${f}, I have checked your refund request. [Amount] is [approved / under review] and should reach your account by [date]. — Accounts`;
      }
      return `Hi ${f}, we have traced your ${P.payment.amount} ${P.payment.mode} payment (ref ${P.payment.ref}, ${P.payment.date}). It was stuck in bank reconciliation and is now marked as paid.${hasExam ? ' I have told the Exam Cell so your hall ticket can be released before your 9:00 AM exam tomorrow.' : ''} Please check the portal in about 10 minutes. — Accounts`;
    case 'exam':
      if (analysis.topic.hallTicket) {
        return `Hi ${f}, ${hasFinance ? 'Accounts has confirmed your fee payment, so I have lifted the dues block on your hall ticket' : 'I have checked your hall ticket and lifted the block'} for ${P.nextExam.course}. You can download it from Portal → Exams → Hall Ticket. If it still fails, reply here and we will arrange a printed copy. — Exam Cell`;
      }
      return `Hi ${f}, thanks for writing about [results / marks / backlog]. [Answer or next step]. The revaluation window is [dates]. — Exam Cell`;
    case 'academic':
      return `Hi ${f}, I have checked your record. Attendance is ${P.attendance}. [Explain the rule or the condonation option, and the form to submit]. — Academic Office`;
    case 'hostel':
      return `Hi ${f}, thanks for reporting this. I have logged it with the maintenance team for ${P.hostel} and they will visit [today / by date]. — Hostel Office`;
    case 'it':
      return `Hi ${f}, I have reset your portal access. A temporary password is on its way by SMS to your registered number; please change it on first login. — IT Helpdesk`;
    case 'library':
      return `Hi ${f}, I have looked at your library account (2 books issued, ₹40 fine). [Resolution]. — Library`;
    case 'placement':
      return `Hi ${f}, thanks for getting in touch. [Answer about the drive or internship process]. — Placement Cell`;
    case 'helpdesk':
      return `Hi ${f}, thanks for writing. Could you tell us a little more about [the issue]? In the meantime I have asked [team] to take a look. — Student Help Desk`;
    case 'counselling':
      return analysis.supportTier === 'severe'
        ? `Hi ${f}, thank you for telling us. I am [name] from the Counselling Centre and I would like to talk with you now. Can I call your registered number? If you would rather meet in person, I can come to you. — Counselling Centre`
        : `Hi ${f}, this is [name] from the Counselling Centre. It sounds like a heavy week. If it would help, we can do a 15-minute call today at [time], or just chat here. No pressure either way. — Counselling Centre`;
  }
  return '';
}

function serializeTicket(task) {
  const dept = DEPARTMENTS[task.department];
  const pri = PRIORITIES[task.priority];
  const linkedTickets = store.tasks
    .filter(
      (other) =>
        other.caseId === task.caseId &&
        other.id !== task.id &&
        (task.department === 'counselling' || other.department !== 'counselling')
    )
    .map((other) => ({
      id: other.id,
      department: other.department,
      departmentShort: DEPARTMENTS[other.department].short,
      priority: other.priority,
      status: other.status,
    }));

  return {
    id: task.id,
    caseId: task.caseId,
    department: task.department,
    departmentName: dept.name,
    departmentShort: dept.short,
    priority: task.priority,
    priorityLabel: pri.label,
    slaRule: pri.slaRule,
    status: task.status,
    studentName: task.studentName,
    studentId: task.studentId,
    summary: [...task.summary],
    details: task.details.map((row) => ({ ...row })),
    draftReply: task.draftReply,
    sentReply: task.sentReply,
    createdAt: new Date(task.createdAtMs).toISOString(),
    dueAt: new Date(task.dueAtMs).toISOString(),
    repliedAt: task.repliedAtMs ? new Date(task.repliedAtMs).toISOString() : null,
    estimatedReplyMinutes: task.estimatedReplyMinutes,
    isSample: task.isSample,
    linkedTickets,
  };
}

function buildReceiptForCase(caseId) {
  const caseRecord = store.cases.find((c) => c.id === caseId);
  const caseTasks = store.tasks.filter((t) => t.caseId === caseId);
  if (!caseRecord || caseTasks.length === 0) return null;

  const mainTasks = caseTasks.filter(
    (t) => t.department !== 'counselling' || caseRecord.deptKeys.length === 1
  );
  const hasCounselling = caseTasks.some((t) => t.department === 'counselling');
  const leadPriority = mainTasks[0].priority;
  const maxEta = Math.max(...mainTasks.map((t) => t.estimatedReplyMinutes));

  let supportNotice = null;
  if (hasCounselling && caseRecord.supportLevel === 'severe') {
    supportNotice = {
      level: 'urgent',
      title: 'You are not alone in this.',
      body: 'A counsellor has been alerted and will contact you as a priority. If you are in immediate danger, call 112. You can also call Tele-MANAS on 14416 any time, free of charge.',
    };
  } else if (hasCounselling && caseRecord.supportLevel === 'moderate') {
    supportNotice = {
      level: 'gentle',
      title: 'One more thing.',
      body: 'It sounds like a lot at once. Student Support has been given a heads-up so someone can check in with you. You can say no thanks if you would rather not.',
    };
  }

  return {
    caseId: caseRecord.id,
    priority: leadPriority,
    priorityLabel: PRIORITIES[leadPriority].studentLabel,
    estimatedReplyMinutes: maxEta,
    estimatedReplyText: formatEtaText(maxEta),
    supportNotice,
    tickets: mainTasks.map((t) => ({
      id: t.id,
      department: t.department,
      departmentName: DEPARTMENTS[t.department].name,
      departmentShort: DEPARTMENTS[t.department].short,
      priority: t.priority,
      status: t.status,
      createdAt: new Date(t.createdAtMs).toISOString(),
      estimatedReplyAt: new Date(t.createdAtMs + t.estimatedReplyMinutes * 60000).toISOString(),
      sentReply: t.sentReply,
      repliedAt: t.repliedAtMs ? new Date(t.repliedAtMs).toISOString() : null,
    })),
  };
}

function createCaseAndTickets(analysis, { confirmed = false, note = '', forcePriority = null } = {}) {
  const caseId = store.caseNo++;
  const createdAtMs = Date.now();
  const baseKeys = analysis.keys.length > 0 ? [...analysis.keys] : analysis.supportTier === 'none' ? ['helpdesk'] : [];
  const deptKeys = analysis.supportTier !== 'none' ? [...baseKeys, 'counselling'] : baseKeys;

  const caseRecord = {
    id: caseId,
    deptKeys,
    supportLevel: analysis.supportTier,
    confirmed,
    note,
    createdAtMs,
  };
  store.cases.push(caseRecord);

  deptKeys.forEach((department) => {
    const priority =
      department === 'counselling'
        ? analysis.supportTier === 'severe'
          ? 'P1'
          : 'P2'
        : forcePriority || analysis.priority;

    const etaMinutes = computeEtaMinutes(department, priority);

    store.tasks.push({
      id: `t${store.taskNo++}`,
      caseId,
      department,
      priority,
      status: 'open',
      studentName: SAMPLE_STUDENT_RECORD.name,
      studentId: SAMPLE_STUDENT_RECORD.id,
      summary: buildSummary(department, analysis, caseRecord),
      details: buildDetails(department, analysis, caseRecord),
      draftReply: buildDraftReply(department, analysis, caseRecord),
      sentReply: null,
      createdAtMs,
      dueAtMs: createdAtMs + SLA_MINUTES[priority] * 60000,
      repliedAtMs: null,
      estimatedReplyMinutes: etaMinutes,
      isSample: false,
    });
  });

  return buildReceiptForCase(caseId);
}

/* ==========================================================================
 * Exported API Functions (Swap internals with fetch() for real backend)
 * ========================================================================== */

/**
 * Fetches the authenticated student's profile and example intake prompts.
 *
 * REST Contract: `GET /api/student/profile`
 * Response JSON: {@link StudentProfileResponse}
 *
 * @returns {Promise<StudentProfileResponse>}
 */
export async function getStudentProfile() {
  return {
    student: {
      id: SAMPLE_STUDENT_RECORD.id,
      name: SAMPLE_STUDENT_RECORD.name,
      firstName: SAMPLE_STUDENT_RECORD.firstName,
      program: SAMPLE_STUDENT_RECORD.program,
      semester: SAMPLE_STUDENT_RECORD.semester,
      hostel: SAMPLE_STUDENT_RECORD.hostel,
      nextExam: { ...SAMPLE_STUDENT_RECORD.nextExam },
    },
    examples: SAMPLE_EXAMPLES.map((ex) => ({ ...ex })),
  };
}

/**
 * Submits a student message for automated triage, FAQ matching, or routing.
 *
 * REST Contract: `POST /api/triage`
 * Request JSON: {@link TriageRequest}
 * Response JSON: {@link TriageResponse}
 *
 * @param {TriageRequest} request
 * @returns {Promise<TriageResponse>}
 */
export async function submitTriage(request) {
  const forced = request.forcedDepartment ? [request.forcedDepartment] : [];
  const analysis = analyzeMessage(request.message || '', forced);

  if (!request.skipFaq && !request.forcedDepartment) {
    const faq = matchFaq(analysis);
    if (faq) {
      return { status: 'faq', faq };
    }
  }

  if (!request.confirmed && analysis.needsClarification) {
    return {
      status: 'clarification_needed',
      prompt: 'Which of these is closest?',
      reason: 'We were not sure enough to send this to the right team, and we would rather ask than guess.',
      options: CLARIFICATION_OPTIONS.map((opt) => ({ ...opt })),
    };
  }

  const receipt = createCaseAndTickets(analysis, {
    confirmed: Boolean(request.confirmed),
    note: request.note || '',
    forcePriority: request.skipFaq ? 'P3' : null,
  });

  return {
    status: 'routed',
    receipt,
  };
}

/**
 * Retrieves prioritized staff tickets and queue statistics.
 * Optionally filters by `department` or fetches a single `caseId` receipt.
 *
 * REST Contract: `GET /api/tickets?department={department}&caseId={caseId}`
 * Response JSON: {@link GetTicketsResponse}
 *
 * @param {GetTicketsParams} [params]
 * @returns {Promise<GetTicketsResponse>}
 */
export async function getTickets(params = {}) {
  const { department = 'all', caseId } = params;
  const nowMs = Date.now();

  const sortedAll = [...store.tasks].sort((a, b) => {
    if (a.status !== b.status) return a.status === 'open' ? -1 : 1;
    const priDiff = PRIORITIES[a.priority].rank - PRIORITIES[b.priority].rank;
    return priDiff !== 0 ? priDiff : a.dueAtMs - b.dueAtMs;
  });

  const filtered = sortedAll.filter((t) => {
    if (caseId !== undefined && t.caseId !== caseId) return false;
    if (department !== 'all' && t.department !== department) return false;
    return true;
  });

  const allOpen = store.tasks.filter((t) => t.status === 'open');
  const filteredOpen = filtered.filter((t) => t.status === 'open');

  return {
    tickets: filtered.map(serializeTicket),
    stats: {
      totalOpen: allOpen.length,
      filteredOpen: filteredOpen.length,
      criticalOpen: filteredOpen.filter((t) => t.priority === 'P1').length,
      dueSoonCount: filteredOpen.filter((t) => t.dueAtMs - nowMs < 5 * 60000).length,
    },
    receipt: caseId !== undefined ? buildReceiptForCase(caseId) : null,
  };
}

/**
 * Sends a staff reply for a given ticket and marks the ticket as replied.
 *
 * REST Contract: `POST /api/tickets/:id/reply`
 * Request JSON: {@link ReplyTicketRequest}
 * Response JSON: {@link ReplyTicketResponse}
 *
 * @param {string} ticketId
 * @param {ReplyTicketRequest} request
 * @returns {Promise<ReplyTicketResponse>}
 */
export async function replyToTicket(ticketId, request) {
  const task = store.tasks.find((t) => t.id === ticketId);
  if (!task) {
    throw new Error(`Ticket ${ticketId} not found`);
  }

  const trimmed = (request.message || '').trim();
  task.sentReply = trimmed || task.draftReply;
  task.status = 'replied';
  task.repliedAtMs = Date.now();

  return {
    ticket: serializeTicket(task),
  };
}
