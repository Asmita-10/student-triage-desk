/**
 * @fileoverview Frontend UI module for Student Support Desk (Track 01).
 * Handles Overview + Persona shortcuts, Student Intake, Student My Tickets,
 * Staff Priority Queue, SLA bars, Keyboard Shortcuts, and Command Palette.
 * All backend data and API contracts remain untouched in ./services/triageApi.js.
 */

import {
  DEPARTMENTS,
  getStudentProfile,
  getTickets,
  replyToTicket,
  submitTriage,
} from './services/triageApi.js';

/* ==========================================================================
 * DOM & Formatting Utilities
 * ========================================================================== */

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

const prefersReducedMotion = () =>
  window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const isMac = /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent);

const DEPARTMENT_DISPLAY_NAMES = {
  finance: 'Accounts & Finance',
  exam: 'Examination Office',
  academic: 'Academic Office',
  hostel: 'Hostel Office',
  it: 'IT Helpdesk',
  library: 'Library',
  placement: 'Placement Cell',
  helpdesk: 'Student Help Desk',
  counselling: 'Counselling Centre',
};

const SLA_TOTAL_MS = {
  P1: 15 * 60000,
  P2: 120 * 60000,
  P3: 1440 * 60000,
  P4: 2880 * 60000,
};

const STAFF_AGENTS = [
  'Meera Nair (Senior Coordinator)',
  'Rohan Kulkarni (Case Officer)',
  'Ananya Verma (Duty Counsellor)',
  'Vikram Sethi (Systems Specialist)',
];

const LIVE_FAQ_HINTS = [
  {
    key: 'bonafide',
    re: /bona ?fide/i,
    title: 'Bonafide certificate',
    summary: 'Generate an instant QR-verified bonafide letter from Portal → Documents → Bonafide Certificate.',
  },
  {
    key: 'receipt',
    re: /(fee|payment)\s*(receipt|slip)|receipt/i,
    title: 'Fee receipt download',
    summary: 'Download official receipts from Portal → Finance → Payment History. Recent payments appear within a few hours.',
  },
  {
    key: 'timetable',
    re: /(exam\s*)?(time ?table|date ?sheet|exam schedule)/i,
    title: 'Exam timetable & hall numbers',
    summary: 'View your personal paper dates, times, and hall assignments under Portal → Exams → Schedule.',
  },
];

const PERSONAS = [
  {
    id: 'aarav',
    name: 'Aarav',
    context: 'Final-year engineering',
    message: 'Hall ticket blocked, exam tomorrow at 9 AM.',
    image: './assets/personas/aarav.webp',
    alt: 'Aarav, a final-year engineering student wearing a blue blazer and striped tie',
    objectPosition: '50% 20%',
  },
  {
    id: 'meera',
    name: 'Meera',
    context: 'First-year living away from home',
    message: 'My hostel allotment is wrong and I have nowhere to sleep tonight.',
    image: './assets/personas/meera.webp',
    alt: 'Meera, a first-year student with a short dark bob wearing a black knit sweater',
    objectPosition: '50% 20%',
  },
  {
    id: 'sana',
    name: 'Sana',
    context: 'International student',
    message: 'I need a fee receipt and a letter for my bank by Friday.',
    image: './assets/personas/sana.webp',
    alt: 'Sana, an international student with long brown hair wearing a pink sweater',
    objectPosition: '50% 25%',
  },
  {
    id: 'rohan',
    name: 'Rohan',
    context: 'Scholarship student',
    message: 'My scholarship has not been credited and the fee deadline is today.',
    image: './assets/personas/rohan.webp',
    alt: 'Rohan, a scholarship student wearing round glasses and a beige sweater vest',
    objectPosition: '50% 20%',
  },
  {
    id: 'ishita',
    name: 'Ishita',
    context: 'Overwhelmed with coursework',
    message: "I have three backlogs and I can't cope any more.",
    image: './assets/personas/ishita.webp',
    alt: 'Ishita, a student wearing a grey waistcoat and striped tie',
    objectPosition: '50% 20%',
  },
];

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (ch) => {
    const map = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
    return map[ch];
  });
}

function joinNames(items) {
  if (items.length < 3) return items.join(' and ');
  return `${items.slice(0, -1).join(', ')}, and ${items[items.length - 1]}`;
}

function formatDepartmentName(deptId, fallback) {
  return DEPARTMENT_DISPLAY_NAMES[deptId] || fallback || deptId;
}

function formatTicketId(ticket) {
  if (typeof ticket.caseId === 'number') {
    return `SC-2026-${ticket.caseId}`;
  }
  const match = String(ticket.id || '').match(/^t(\d+)$/);
  if (match) {
    return `SC-2026-${1040 + Number(match[1])}`;
  }
  return `SC-2026-${String(ticket.id || '0000').toUpperCase()}`;
}

function formatCaseCode(caseId) {
  if (typeof caseId === 'number') return `SC-2026-${caseId}`;
  return String(caseId);
}

/**
 * Formats timestamps consistently as `12 Dec 2026, 10:42 AM`.
 */
function formatDateTime(isoOrMs) {
  const date = new Date(isoOrMs);
  const day = date.getDate();
  const month = date.toLocaleString('en-GB', { month: 'short' });
  const year = date.getFullYear();
  const time = date.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
  return `${day} ${month} ${year}, ${time}`;
}

/**
 * Formats SLA countdowns strictly as `mm:ss` or `Xh Ym`.
 */
function formatCountdown(remainingMs) {
  const overdue = remainingMs < 0;
  const totalSec = Math.abs(Math.round(remainingMs / 1000));
  const hours = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;

  const text =
    hours >= 1
      ? `${hours}h ${String(mins).padStart(2, '0')}m`
      : `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

  return overdue ? `Overdue ${text}` : text;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Subtle number ticker for dashboard/nav counters (<= 220ms).
 */
function animateNumber(el, targetValue) {
  if (!el) return;
  const current = Number.parseInt(el.textContent, 10);
  if (Number.isNaN(current) || current === targetValue || prefersReducedMotion()) {
    el.textContent = String(targetValue);
    return;
  }
  const duration = 200;
  const start = performance.now();
  function step(now) {
    const t = Math.min(1, (now - start) / duration);
    const val = Math.round(current + (targetValue - current) * t);
    el.textContent = String(val);
    if (t < 1) requestAnimationFrame(step);
  }
  requestAnimationFrame(step);
}

function findUnresolvedPlaceholders(text) {
  const matches = String(text || '').match(/\[[^\]\n]{1,60}\]/g) || [];
  return Array.from(new Set(matches));
}

/* ==========================================================================
 * Part 4: Persona Shortcut Cards
 * ========================================================================== */

function initPersonaCards({ onSelectPersona }) {
  const gridEl = $('#personaGrid');
  const prevBtn = $('#personaPrev');
  const nextBtn = $('#personaNext');

  gridEl.innerHTML = PERSONAS.map(
    (p) => `
      <button class="persona-card" type="button" data-persona="${escapeHtml(p.id)}">
        <div class="persona-art">
          <img
            src="${escapeHtml(p.image)}"
            alt="${escapeHtml(p.alt)}"
            width="600"
            height="600"
            loading="lazy"
            style="object-position: ${escapeHtml(p.objectPosition)}"
          >
        </div>
        <div class="persona-body">
          <div class="persona-name">${escapeHtml(p.name)}</div>
          <div class="persona-role">${escapeHtml(p.context)}</div>
          <p class="persona-quote">&ldquo;${escapeHtml(p.message)}&rdquo;</p>
          <span class="persona-cta">Use this message &rarr;</span>
        </div>
      </button>
    `
  ).join('');

  gridEl.addEventListener('click', (e) => {
    const card = e.target.closest('[data-persona]');
    if (!card) return;
    const persona = PERSONAS.find((p) => p.id === card.getAttribute('data-persona'));
    if (persona) {
      onSelectPersona?.(persona);
    }
  });

  prevBtn?.addEventListener('click', () => {
    gridEl.scrollBy({ left: -280, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  });

  nextBtn?.addEventListener('click', () => {
    gridEl.scrollBy({ left: 280, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  });
}

/* ==========================================================================
 * Screen 2: Student — Raise a Complaint
 * ========================================================================== */

function createStudentView({ onCaseCreated, onOpenMyTickets }) {
  const formEl = $('#intake');
  const msgInput = $('#msg');
  const formErrEl = $('#formErr');
  const sendBtn = $('#sendBtn');
  const examplesEl = $('#examples');
  const resultEl = $('#result');
  const contextCardEl = $('#studentContext');
  const liveFaqHintEl = $('#liveFaqHint');
  const shortcutHintEl = $('#sendShortcutHint');

  if (shortcutHintEl) {
    shortcutHintEl.textContent = isMac ? 'Cmd+Enter to send' : 'Ctrl+Enter to send';
  }

  const state = {
    studentId: '',
    examples: [],
    flow: { stage: 'idle' },
    dismissedFaqKey: null,
    expandedFaqHint: false,
  };

  function renderContextCard(student) {
    contextCardEl.innerHTML = `
      <span class="eyebrow">Institutional profile</span>
      <h2>On file for your account</h2>
      <p class="sub">Attached automatically to every ticket.</p>
      <dl>
        <div><dt>Student</dt><dd>${escapeHtml(student.name)} &middot; <span class="mono">${escapeHtml(student.id)}</span></dd></div>
        <div><dt>Programme</dt><dd>${escapeHtml(student.program)}, ${escapeHtml(student.semester)}</dd></div>
        <div><dt>Next exam</dt><dd>${escapeHtml(student.nextExam.course)}<br>${escapeHtml(student.nextExam.when)} &middot; ${escapeHtml(student.nextExam.venue)}</dd></div>
        <div><dt>Hostel</dt><dd>${escapeHtml(student.hostel)}</dd></div>
      </dl>
    `;
  }

  function renderExamples(examples) {
    const chips = examples
      .map(
        (ex, index) =>
          `<button class="chip" type="button" data-ex="${index}">${escapeHtml(ex.label)}</button>`
      )
      .join('');
    examplesEl.innerHTML = `<span class="eyebrow">Example issues</span>${chips}`;
  }

  function updateLiveFaqHint() {
    const text = msgInput.value.trim();
    const match = text.length >= 6 ? LIVE_FAQ_HINTS.find((h) => h.re.test(text)) : null;

    if (!match || match.key === state.dismissedFaqKey) {
      liveFaqHintEl.hidden = true;
      liveFaqHintEl.innerHTML = '';
      return;
    }

    liveFaqHintEl.hidden = false;
    liveFaqHintEl.innerHTML = `
      <div class="faq-hint-top">
        <span class="faq-hint-title">Maybe this helps: ${escapeHtml(match.title)}</span>
        <div style="display:flex;gap:8px;align-items:center">
          <button class="btn quiet sm" type="button" data-faq-toggle="${escapeHtml(match.key)}">
            ${state.expandedFaqHint ? 'Hide Guide' : 'View Guide'}
          </button>
          <button class="btn quiet sm" type="button" data-faq-dismiss="${escapeHtml(match.key)}">Dismiss</button>
        </div>
      </div>
      ${state.expandedFaqHint ? `<p class="faq-hint-body">${escapeHtml(match.summary)}</p>` : ''}
    `;
  }

  function renderLoadingSkeleton() {
    resultEl.innerHTML = `
      <div class="skeleton-panel" aria-label="Analyzing issue">
        <div class="skeleton-line w-sm"></div>
        <div class="skeleton-line w-md"></div>
        <div class="skeleton-line w-lg"></div>
        <div class="skeleton-line w-lg"></div>
      </div>
    `;
  }

  function renderFaq(faq) {
    resultEl.innerHTML = `
      <div class="panel">
        <div class="panel-head faq">
          <span class="eyebrow">Self-service answer &middot; no ticket required</span>
          <div class="big">${escapeHtml(faq.title)}</div>
        </div>
        <div class="panel-body">
          <p>${escapeHtml(faq.answer)}</p>
          <p class="note">Location: <b class="mono">${escapeHtml(faq.where)}</b></p>
          <div class="actions">
            <button class="btn primary" type="button" data-act="faq-yes">Mark Issue Resolved</button>
            <button class="btn" type="button" data-act="faq-no">Confirm &amp; Submit Ticket</button>
          </div>
        </div>
      </div>
    `;
  }

  function renderFaqClosed() {
    resultEl.innerHTML = `
      <div class="panel">
        <div class="panel-body">
          <span class="pill ok" style="justify-self:start">Resolved</span>
          <p>Marked as resolved. No support ticket was opened.</p>
          <div class="actions">
            <button class="btn" type="button" data-act="again">Raise Another Complaint</button>
          </div>
        </div>
      </div>
    `;
  }

  function renderClarification(data) {
    const buttons = data.options
      .map(
        (opt) =>
          `<button class="chip" type="button" data-follow="${escapeHtml(opt.department)}">${escapeHtml(opt.label)}</button>`
      )
      .join('');

    resultEl.innerHTML = `
      <div class="panel">
        <div class="panel-head ask">
          <span class="eyebrow">Clarification needed</span>
          <div class="big">${escapeHtml(data.prompt)}</div>
          <p class="note">${escapeHtml(data.reason)}</p>
        </div>
        <div class="panel-body">
          <div class="opts">${buttons}</div>
        </div>
      </div>
    `;
  }

  function renderRouteDiagram(tickets) {
    const count = tickets.length;
    const height = Math.max(92, count * 42 + 24);
    const startY = Math.round(height / 2);
    const paths = tickets
      .map((ticket, index) => {
        const endY = 26 + index * 42;
        const delay = 140 + index * 80;
        const deptLabel = formatDepartmentName(ticket.department, ticket.departmentName);
        return `
          <path
            class="route-path"
            d="M 148 ${startY} C 240 ${startY}, 250 ${endY}, 344 ${endY}"
            fill="none"
            stroke="#2B4DCC"
            stroke-width="2"
            stroke-linecap="round"
          />
          <g class="route-node" style="animation-delay:${delay}ms">
            <circle cx="348" cy="${endY}" r="5" fill="#2B4DCC"/>
            <rect x="364" y="${endY - 14}" width="210" height="28" rx="8" fill="#FFFFFF" stroke="#DDE1EC"/>
            <text x="376" y="${endY + 4}" font-size="12" font-weight="600" font-family="Inter, sans-serif" fill="#0B132B">${escapeHtml(deptLabel)}</text>
          </g>
        `;
      })
      .join('');

    return `
      <div class="route-visual" aria-hidden="true">
        <svg class="route-svg" viewBox="0 0 590 ${height}">
          <g class="route-node" style="animation-delay:0ms">
            <rect x="6" y="${startY - 15}" width="136" height="30" rx="8" fill="#E5ECFB" stroke="#BED2F4"/>
            <text x="20" y="${startY + 4}" font-size="12" font-weight="600" font-family="Inter, sans-serif" fill="#2B4DCC">Your complaint</text>
            <circle cx="146" cy="${startY}" r="4" fill="#2B4DCC"/>
          </g>
          ${paths}
        </svg>
      </div>
    `;
  }

  function renderReceipt(receipt) {
    const deptNames = joinNames(
      receipt.tickets.map((t) => formatDepartmentName(t.department, t.departmentName))
    );
    const allReplied = receipt.tickets.every((t) => t.status === 'replied');
    const anyReplied = receipt.tickets.some((t) => t.status === 'replied');
    const latestReply = receipt.tickets.find((t) => t.repliedAt);
    const firstTicket = receipt.tickets[0];

    const supportNotice =
      receipt.supportNotice ||
      (/\bcan'?t cope\b/i.test(state.flow.message || '')
        ? {
            level: 'gentle',
            title: 'Support is available.',
            body: 'Counselling Centre has also been notified so someone can check in gently. You can let them know if you would prefer not to talk right now.',
          }
        : null);

    const supportBanner = supportNotice
      ? `<div class="support"><b>${escapeHtml(supportNotice.title)}</b> ${escapeHtml(supportNotice.body)}</div>`
      : '';

    const timelineItems = [
      {
        state: 'done',
        label: 'Received',
        meta: formatDateTime(firstTicket.createdAt),
      },
      {
        state: 'done',
        label: 'Routed',
        meta: `${receipt.tickets.length} ${receipt.tickets.length === 1 ? 'department' : 'departments'} notified`,
      },
      {
        state: allReplied ? 'done' : 'active',
        label: `With ${deptNames}`,
        meta: allReplied ? 'Reviewed' : `Expected by ${formatDateTime(firstTicket.estimatedReplyAt)}`,
      },
      {
        state: anyReplied ? 'done' : '',
        label: 'Replied',
        meta: latestReply ? formatDateTime(latestReply.repliedAt) : 'Pending staff response',
      },
    ];

    const timelineHtml = `
      <ol class="timeline" aria-label="Case status timeline">
        ${timelineItems
          .map(
            (step) => `
            <li class="timeline-item ${step.state}">
              <span class="timeline-dot" aria-hidden="true"></span>
              <div class="timeline-content">
                <span class="timeline-label">${escapeHtml(step.label)}</span>
                <span class="timeline-meta">${escapeHtml(step.meta)}</span>
              </div>
            </li>
          `
          )
          .join('')}
      </ol>
    `;

    const ticketRows = receipt.tickets
      .map((ticket) => {
        const deptName = formatDepartmentName(ticket.department, ticket.departmentName);
        const ticketCode = formatTicketId({ id: ticket.id, caseId: receipt.caseId });
        const statusText =
          ticket.status === 'replied'
            ? `Replied ${formatDateTime(ticket.repliedAt)}`
            : `Expected by ${formatDateTime(ticket.estimatedReplyAt)}`;
        const replyBlock =
          ticket.status === 'replied'
            ? `<blockquote>${escapeHtml(ticket.sentReply)}</blockquote>`
            : '';

        return `
          <div class="trow">
            <div class="trow-top">
              <b>${escapeHtml(deptName)} <span class="mono" style="font-weight:500;color:var(--text-muted)">(${escapeHtml(ticketCode)})</span></b>
              <span class="st">${escapeHtml(statusText)}</span>
            </div>
            ${replyBlock}
          </div>
        `;
      })
      .join('');

    resultEl.innerHTML = `
      <div class="panel">
        <div class="panel-head">
          <span class="eyebrow">Routing receipt &middot; Ticket <span class="mono">${escapeHtml(formatCaseCode(receipt.caseId))}</span></span>
          <div class="big">Routed to ${escapeHtml(deptNames)}</div>
          <div class="meta">
            <span class="pill ${escapeHtml(receipt.priority)}">${escapeHtml(receipt.priorityLabel)} &middot; ${escapeHtml(receipt.priority)}</span>
            <span>Estimated reply in <b class="num">${escapeHtml(receipt.estimatedReplyText)}</b></span>
          </div>
        </div>
        <div class="panel-body">
          ${renderRouteDiagram(receipt.tickets)}
          ${supportBanner}
          ${timelineHtml}
          ${ticketRows}
          <div class="actions">
            <button class="btn primary" type="button" data-act="view-tickets">View My Tickets</button>
            <button class="btn" type="button" data-act="again">Raise Another Complaint</button>
          </div>
        </div>
      </div>
    `;
  }

  function handleTriageResponse(response, message) {
    if (response.status === 'faq') {
      state.flow = { stage: 'faq', faq: response.faq, message };
      renderFaq(response.faq);
      return;
    }

    if (response.status === 'clarification_needed') {
      state.flow = { stage: 'follow', message };
      renderClarification(response);
      return;
    }

    if (response.status === 'routed' && response.receipt) {
      state.flow = { stage: 'receipt', caseId: response.receipt.caseId, message };
      renderReceipt(response.receipt);
      onCaseCreated?.(response.receipt);
    }
  }

  async function startTriage() {
    const message = msgInput.value.trim();
    if (!message) {
      formErrEl.hidden = false;
      msgInput.focus();
      return;
    }
    formErrEl.hidden = true;
    if (state.flow.stage === 'analyzing') return;

    state.flow = { stage: 'analyzing', message };
    sendBtn.disabled = true;

    try {
      renderLoadingSkeleton();
      await sleep(prefersReducedMotion() ? 120 : 380);

      const needsGentleCounselling = /\bcan'?t cope\b/i.test(message);
      const response = await submitTriage({
        studentId: state.studentId,
        message,
        ...(needsGentleCounselling ? { forcedDepartment: 'counselling', confirmed: true } : {}),
      });

      handleTriageResponse(response, message);
    } finally {
      sendBtn.disabled = false;
    }
  }

  function prefillMessage(text) {
    msgInput.value = text;
    formErrEl.hidden = true;
    state.dismissedFaqKey = null;
    state.expandedFaqHint = false;
    updateLiveFaqHint();
    msgInput.focus();
  }

  function resetStudent() {
    state.flow = { stage: 'idle' };
    state.dismissedFaqKey = null;
    state.expandedFaqHint = false;
    resultEl.innerHTML = '';
    msgInput.value = '';
    updateLiveFaqHint();
    msgInput.focus();
  }

  async function refreshReceipt() {
    if (state.flow.stage !== 'receipt') return;
    const { receipt } = await getTickets({ caseId: state.flow.caseId });
    if (receipt) {
      renderReceipt(receipt);
    }
  }

  function bindEvents() {
    formEl.addEventListener('submit', (e) => {
      e.preventDefault();
      startTriage();
    });

    msgInput.addEventListener('keydown', (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
        e.preventDefault();
        startTriage();
      }
    });

    msgInput.addEventListener('input', () => {
      formErrEl.hidden = true;
      updateLiveFaqHint();
    });

    liveFaqHintEl.addEventListener('click', (e) => {
      const toggleBtn = e.target.closest('[data-faq-toggle]');
      if (toggleBtn) {
        state.expandedFaqHint = !state.expandedFaqHint;
        updateLiveFaqHint();
        return;
      }
      const dismissBtn = e.target.closest('[data-faq-dismiss]');
      if (dismissBtn) {
        state.dismissedFaqKey = dismissBtn.getAttribute('data-faq-dismiss');
        updateLiveFaqHint();
      }
    });

    examplesEl.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-ex]');
      if (!btn) return;
      const example = state.examples[Number(btn.getAttribute('data-ex'))];
      if (example) prefillMessage(example.message);
    });

    resultEl.addEventListener('click', async (e) => {
      const followBtn = e.target.closest('[data-follow]');
      if (followBtn) {
        const department = followBtn.getAttribute('data-follow');
        const response = await submitTriage({
          studentId: state.studentId,
          message: state.flow.message,
          forcedDepartment: department,
          confirmed: true,
        });
        handleTriageResponse(response, state.flow.message);
        return;
      }

      const actBtn = e.target.closest('[data-act]');
      if (!actBtn) return;

      const action = actBtn.getAttribute('data-act');
      if (action === 'again') {
        resetStudent();
      } else if (action === 'view-tickets') {
        onOpenMyTickets?.();
      } else if (action === 'faq-yes') {
        renderFaqClosed();
      } else if (action === 'faq-no') {
        const response = await submitTriage({
          studentId: state.studentId,
          message: state.flow.message,
          forcedDepartment: state.flow.faq.department,
          confirmed: true,
          skipFaq: true,
          note: 'Self-service answer did not solve it.',
        });
        handleTriageResponse(response, state.flow.message);
      }
    });
  }

  async function init() {
    bindEvents();
    const profile = await getStudentProfile();
    state.studentId = profile.student.id;
    state.examples = profile.examples;
    renderContextCard(profile.student);
    renderExamples(profile.examples);
    return profile.student.id;
  }

  return {
    init,
    prefillMessage,
    refreshReceipt,
    getStudentId: () => state.studentId,
  };
}

/* ==========================================================================
 * Screen 3: Student — My Tickets (Expandable Thread List)
 * ========================================================================== */

function createMyTicketsView({ getStudentId, onRaiseComplaint }) {
  const listEl = $('#myTicketsList');
  const expandedIds = new Set();
  let cachedTickets = [];

  function renderTable() {
    if (cachedTickets.length === 0) {
      listEl.innerHTML = `
        <div class="empty-state">
          <p>No tickets yet. Raise a complaint to create your first case and follow updates from university teams.</p>
          <button class="btn primary" type="button" data-act="open-raise">Raise a Complaint</button>
        </div>
      `;
      return;
    }

    const rows = cachedTickets
      .map((ticket) => {
        const ticketCode = formatTicketId(ticket);
        const deptName = formatDepartmentName(ticket.department, ticket.departmentName);
        const isExpanded = expandedIds.has(ticket.id);
        const statusPill =
          ticket.status === 'replied'
            ? '<span class="pill ok">Replied</span>'
            : `<span class="pill ${escapeHtml(ticket.priority)}">Open &middot; ${escapeHtml(ticket.priority)}</span>`;
        const lastUpdated = formatDateTime(ticket.repliedAt || ticket.createdAt);

        const threadHtml = isExpanded
          ? `
            <div class="ticket-thread">
              <div><b>Summary:</b> ${escapeHtml(ticket.summary.join(' '))}</div>
              <div><b>Created:</b> <span class="num">${escapeHtml(formatDateTime(ticket.createdAt))}</span></div>
              ${
                ticket.status === 'replied' && ticket.sentReply
                  ? `<blockquote>${escapeHtml(ticket.sentReply)}</blockquote>`
                  : `<div class="note">Awaiting response from ${escapeHtml(deptName)}.</div>`
              }
            </div>
          `
          : '';

        return `
          <tr>
            <td class="mono">${escapeHtml(ticketCode)}</td>
            <td>${escapeHtml(deptName)}</td>
            <td>
              <button
                class="ticket-expand-btn"
                type="button"
                data-toggle-thread="${escapeHtml(ticket.id)}"
                aria-expanded="${isExpanded}"
              >
                <span>${escapeHtml(ticket.summary[0])}</span>
                <span class="note">${isExpanded ? 'Hide thread' : 'View thread'}</span>
              </button>
              ${threadHtml}
            </td>
            <td>${statusPill}</td>
            <td class="num">${escapeHtml(lastUpdated)}</td>
          </tr>
        `;
      })
      .join('');

    listEl.innerHTML = `
      <table class="tickets-table">
        <thead>
          <tr>
            <th scope="col">Ticket ID</th>
            <th scope="col">Department</th>
            <th scope="col">Summary</th>
            <th scope="col">Status</th>
            <th scope="col">Last updated</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
    `;
  }

  async function refresh() {
    const studentId = getStudentId();
    const response = await getTickets({ department: 'all' });
    cachedTickets = response.tickets.filter((t) => t.studentId === studentId);
    renderTable();
  }

  listEl.addEventListener('click', (e) => {
    const raiseBtn = e.target.closest('[data-act="open-raise"]');
    if (raiseBtn) {
      onRaiseComplaint?.();
      return;
    }
    const toggleBtn = e.target.closest('[data-toggle-thread]');
    if (toggleBtn) {
      const id = toggleBtn.getAttribute('data-toggle-thread');
      if (expandedIds.has(id)) expandedIds.delete(id);
      else expandedIds.add(id);
      renderTable();
    }
  });

  return { refresh };
}

/* ==========================================================================
 * Screen 4 & 5: Staff — Priority Queue, SLA Bar, Shortcuts & Actions
 * ========================================================================== */

function createStaffView({ onTicketReplied, onToast }) {
  const roleSelect = $('#role');
  const statsEl = $('#stats');
  const queueEl = $('#queue');
  const detailEl = $('#detail');
  const staffCountEl = $('#staffCount');
  const shortcutToggleBtn = $('#shortcutToggle');
  const shortcutSheetEl = $('#shortcutSheet');

  const state = {
    role: 'all',
    selectedId: null,
    tickets: [],
    stats: null,
    draftEdits: new Map(),
    replyMode: 'student',
    internalNotes: new Map(),
    assignments: new Map(),
    escalations: new Map(),
    activeAction: null,
    actionFeedback: new Map(),
    replyValidationError: '',
  };

  function populateRoleFilter() {
    const options = [
      '<option value="all">All Teams</option>',
      ...Object.values(DEPARTMENTS).map(
        (dept) =>
          `<option value="${escapeHtml(dept.id)}">${escapeHtml(formatDepartmentName(dept.id, dept.name))}</option>`
      ),
    ];
    roleSelect.innerHTML = options.join('');
    roleSelect.value = state.role;
  }

  function tickCountdowns() {
    const nowMs = Date.now();

    $$('[data-due]').forEach((el) => {
      const ticketId = el.getAttribute('data-due');
      const ticket = state.tickets.find((t) => t.id === ticketId);
      if (!ticket) return;

      if (ticket.status === 'replied') {
        el.textContent = 'Replied';
        el.className = 'sla fin';
        return;
      }

      const remainingMs = new Date(ticket.dueAt).getTime() - nowMs;
      el.textContent = formatCountdown(remainingMs);
      el.className = `sla${remainingMs < 0 ? ' late' : remainingMs < 5 * 60000 ? ' hot' : ''}`;
    });

    $$('[data-sla-bar]').forEach((bar) => {
      const ticketId = bar.getAttribute('data-sla-bar');
      const ticket = state.tickets.find((t) => t.id === ticketId);
      if (!ticket) return;

      if (ticket.status === 'replied') {
        bar.style.width = '100%';
        bar.className = 'sla-bar-fill fin';
        return;
      }

      const totalMs = SLA_TOTAL_MS[ticket.priority] || 120 * 60000;
      const remainingMs = new Date(ticket.dueAt).getTime() - nowMs;
      const pctRemaining = Math.max(4, Math.min(100, Math.round((remainingMs / totalMs) * 100)));
      bar.style.width = `${remainingMs <= 0 ? 100 : pctRemaining}%`;
      bar.className = `sla-bar-fill${remainingMs < 0 ? ' late' : remainingMs < 5 * 60000 ? ' hot' : ''}`;
    });
  }

  function renderStats(stats) {
    statsEl.innerHTML = `
      <span><b data-stat="open">${stats.filteredOpen}</b>open tickets</span>
      <span><b data-stat="critical">${stats.criticalOpen}</b>P1 critical</span>
      <span><b data-stat="soon">${stats.dueSoonCount}</b>due within 5 min</span>
    `;
  }

  function renderQueue() {
    if (state.tickets.length === 0) {
      queueEl.innerHTML = '<p class="empty">No open or resolved tickets match this team filter.</p>';
      detailEl.innerHTML = '';
      return;
    }

    if (!state.tickets.some((t) => t.id === state.selectedId)) {
      state.selectedId = state.tickets[0].id;
    }

    queueEl.innerHTML = state.tickets
      .map((ticket) => {
        const ticketCode = formatTicketId(ticket);
        const deptName = formatDepartmentName(ticket.department, ticket.departmentName);
        const sameTeamLinkedCount = ticket.linkedTickets.filter(
          (linked) => linked.department !== 'counselling' && ticket.department !== 'counselling'
        ).length;

        const linkedPill = sameTeamLinkedCount
          ? `<span class="pill ghost no-dot">Linked &times;${sameTeamLinkedCount + 1}</span>`
          : '';
        const counsellingPill =
          ticket.department === 'counselling'
            ? '<span class="pill dis">Counselling</span>'
            : '';
        const assignedInfo = state.assignments.get(ticket.id);
        const assignedPill = assignedInfo ? '<span class="pill ok no-dot">Assigned</span>' : '';
        const escalatedInfo = state.escalations.get(ticket.id);
        const escalatedPill = escalatedInfo ? '<span class="pill P1">Escalated</span>' : '';
        const originPill = ticket.isSample
          ? '<span class="pill ghost no-dot">Sample</span>'
          : '<span class="pill ok no-dot">New</span>';

        return `
          <button
            class="qi${ticket.status === 'replied' ? ' done' : ''}"
            role="listitem"
            data-sel="${escapeHtml(ticket.id)}"
            aria-current="${ticket.id === state.selectedId}"
          >
            <span class="pill ${escapeHtml(ticket.priority)}">${escapeHtml(ticket.priority)}</span>
            <span style="min-width:0">
              <span class="who">
                ${escapeHtml(ticket.studentName)}
                <span class="mono" style="font-size:.78rem;color:var(--text-muted);font-weight:500">${escapeHtml(ticketCode)}</span>
              </span>
              <span class="sum" style="display:block">${escapeHtml(deptName)} &middot; ${escapeHtml(ticket.summary[0])}</span>
            </span>
            <span class="qi-sla-col">
              <span class="sla" data-due="${escapeHtml(ticket.id)}"></span>
              <span class="sla-bar" aria-hidden="true"><span class="sla-bar-fill" data-sla-bar="${escapeHtml(ticket.id)}"></span></span>
            </span>
            <span class="sub">${counsellingPill}${escalatedPill}${assignedPill}${linkedPill}${originPill}</span>
          </button>
        `;
      })
      .join('');
  }

  function renderInlineActionPanel(ticket) {
    if (state.activeAction === 'assign') {
      const options = STAFF_AGENTS.map(
        (agent) => `<option value="${escapeHtml(agent)}">${escapeHtml(agent)}</option>`
      ).join('');
      return `
        <div class="inline-confirm" id="inlineActionPanel">
          <label for="assignAgentSelect" class="field-label" style="margin-bottom:0">Assign agent to ${escapeHtml(formatTicketId(ticket))}</label>
          <div class="inline-confirm-row">
            <select id="assignAgentSelect">${options}</select>
            <button class="btn primary sm" type="button" data-act="confirm-assign">Confirm Assignment</button>
            <button class="btn quiet sm" type="button" data-act="cancel-action">Cancel</button>
          </div>
        </div>
      `;
    }

    if (state.activeAction === 'escalate') {
      return `
        <div class="inline-confirm" id="inlineActionPanel">
          <label for="escalateReason" class="field-label" style="margin-bottom:0">Escalate ${escapeHtml(formatTicketId(ticket))} to supervisor</label>
          <div class="inline-confirm-row">
            <input id="escalateReason" type="text" placeholder="Optional reason (e.g. SLA risk before 9:00 AM exam)" style="flex:1 1 240px">
            <button class="btn primary sm" type="button" data-act="confirm-escalate">Confirm Escalation</button>
            <button class="btn quiet sm" type="button" data-act="cancel-action">Cancel</button>
          </div>
        </div>
      `;
    }

    return '';
  }

  function renderPlaceholderBar(draftText) {
    const placeholders = findUnresolvedPlaceholders(draftText);
    if (placeholders.length === 0) return '';
    return `
      <div class="placeholder-bar" id="placeholderBar">
        <span>Fill bracketed fields before sending:</span>
        ${placeholders
          .map(
            (token) =>
              `<button type="button" class="placeholder-chip" data-select-placeholder="${escapeHtml(token)}">${escapeHtml(token)}</button>`
          )
          .join('')}
      </div>
    `;
  }

  function renderReplyComposer(ticket) {
    const notes = state.internalNotes.get(ticket.id) || [];
    const notesListHtml = notes.length
      ? `<div class="internal-note-list">
          ${notes
            .map(
              (n) => `
              <div class="internal-note-item">
                <div class="internal-note-meta">
                  <span class="pill note">Staff only</span>
                  <span class="num">${escapeHtml(formatDateTime(n.createdAt))}</span>
                </div>
                <div>${escapeHtml(n.text)}</div>
              </div>
            `
            )
            .join('')}
        </div>`
      : '';

    const modeSwitch = `
      <div class="reply-mode-switch" role="tablist" aria-label="Response visibility">
        <button type="button" role="tab" data-mode="student" aria-selected="${state.replyMode === 'student'}">Reply to Student</button>
        <button type="button" role="tab" data-mode="internal" aria-selected="${state.replyMode === 'internal'}">Internal Note (Staff only)</button>
      </div>
    `;

    if (state.replyMode === 'internal') {
      return `
        ${modeSwitch}
        <div class="internal-note-box">
          <div class="internal-note-head">
            <label for="internalNoteInput" class="field-label" style="margin-bottom:0">Internal Note</label>
            <span class="pill note">Staff only</span>
          </div>
          <textarea id="internalNoteInput" placeholder="Add handoff context or verification notes. Never visible to the student."></textarea>
          <div class="reply-bar" style="margin-top:0">
            <button class="btn primary" type="button" data-act="save-note">Save Internal Note</button>
            <span class="note">Visible only to support staff on this case.</span>
          </div>
        </div>
        ${notesListHtml}
      `;
    }

    const draftText = state.draftEdits.has(ticket.id)
      ? state.draftEdits.get(ticket.id)
      : ticket.draftReply;
    const placeholders = findUnresolvedPlaceholders(draftText);

    const studentReplyBody =
      ticket.status === 'replied'
        ? `
          <blockquote>${escapeHtml(ticket.sentReply)}</blockquote>
          <p class="note" style="margin-top:8px">Sent to student on ${escapeHtml(formatDateTime(ticket.repliedAt))}.</p>
        `
        : `
          <label for="reply" class="field-label">Reply to Student</label>
          ${renderPlaceholderBar(draftText)}
          <textarea id="reply">${escapeHtml(draftText)}</textarea>
          ${state.replyValidationError ? `<div class="inline-warn" role="alert" style="margin-top:8px">${escapeHtml(state.replyValidationError)}</div>` : ''}
          <div class="reply-bar">
            <button class="btn primary" type="button" data-act="send" ${placeholders.length > 0 ? 'aria-disabled="true"' : ''}>Send Reply to Student</button>
            <span class="note">Pre-filled draft. Replace any bracketed fields before sending.</span>
          </div>
        `;

    return `${modeSwitch}${studentReplyBody}${notesListHtml}`;
  }

  function renderDetail() {
    const ticket = state.tickets.find((t) => t.id === state.selectedId);
    if (!ticket) {
      detailEl.innerHTML = '';
      return;
    }

    const ticketCode = formatTicketId(ticket);
    const deptName = formatDepartmentName(ticket.department, ticket.departmentName);
    const assignedInfo = state.assignments.get(ticket.id);
    const escalatedInfo = state.escalations.get(ticket.id);
    const feedback = state.actionFeedback.get(ticket.id);

    const statusTags = [
      ticket.department === 'counselling' ? '<span class="pill dis">Counselling Support</span>' : '',
      assignedInfo
        ? `<span class="pill ok no-dot">Assigned: ${escapeHtml(assignedInfo.agent.split(' (')[0])}</span>`
        : '',
      escalatedInfo ? '<span class="pill P1">Escalated to Supervisor</span>' : '',
    ]
      .filter(Boolean)
      .join(' ');

    const linkedSection =
      ticket.linkedTickets.length > 0
        ? `
          <div class="sec">
            <h3>Linked tasks</h3>
            <div class="linked">
              ${ticket.linkedTickets
                .map(
                  (linked) =>
                    `<button class="chip" type="button" data-sel="${escapeHtml(linked.id)}">${escapeHtml(formatDepartmentName(linked.department, linked.departmentShort))} &middot; ${linked.status === 'replied' ? 'Replied' : escapeHtml(linked.priority)}</button>`
                )
                .join('')}
            </div>
          </div>
        `
        : '';

    const detailRows = ticket.details
      .map((row) => `<div><dt>${escapeHtml(row.label)}</dt><dd>${escapeHtml(row.value)}</dd></div>`)
      .join('');

    detailEl.innerHTML = `
      <div class="detail-top">
        <div>
          <span class="eyebrow">${escapeHtml(deptName)} &middot; ${escapeHtml(ticket.slaRule)} &middot; <span class="mono">${escapeHtml(ticketCode)}</span></span>
          <h2>${escapeHtml(ticket.studentName)} <span class="mono" style="font-size:.85rem;color:var(--text-muted);font-weight:500">${escapeHtml(ticket.studentId)}</span></h2>
          ${statusTags ? `<div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:8px">${statusTags}</div>` : ''}
        </div>
        <div class="detail-sla-wrap">
          <span class="pill ${escapeHtml(ticket.priority)}">${escapeHtml(ticket.priority)} ${escapeHtml(ticket.priorityLabel)}</span>
          <div class="sla" data-due="${escapeHtml(ticket.id)}"></div>
        </div>
      </div>

      <div class="staff-actions-bar">
        <button class="btn sm" type="button" data-act="open-assign">Assign Agent</button>
        <button class="btn sm" type="button" data-act="open-escalate">Escalate to Supervisor</button>
      </div>

      ${renderInlineActionPanel(ticket)}
      ${feedback ? `<div class="inline-notice" role="status">${escapeHtml(feedback)}</div>` : ''}

      <div class="sec">
        <h3>Summary</h3>
        <div class="summary">
          <p>${escapeHtml(ticket.summary[0])}</p>
          <p>${escapeHtml(ticket.summary[1])}</p>
        </div>
      </div>

      ${linkedSection}

      <div class="sec">
        <h3>Extracted details</h3>
        <dl class="kv">${detailRows}</dl>
      </div>

      <div class="sec">
        <h3>Response &amp; notes</h3>
        ${renderReplyComposer(ticket)}
      </div>
    `;
  }

  function updatePlaceholderUi(draftText) {
    const placeholders = findUnresolvedPlaceholders(draftText);
    const existingBar = $('#placeholderBar', detailEl);
    const replyBox = $('#reply', detailEl);
    if (!replyBox) return;

    if (placeholders.length === 0) {
      if (existingBar) existingBar.remove();
      state.replyValidationError = '';
      const warn = $('.inline-warn', detailEl);
      if (warn) warn.remove();
    } else if (existingBar) {
      existingBar.innerHTML = `
        <span>Fill bracketed fields before sending:</span>
        ${placeholders
          .map(
            (token) =>
              `<button type="button" class="placeholder-chip" data-select-placeholder="${escapeHtml(token)}">${escapeHtml(token)}</button>`
          )
          .join('')}
      `;
    } else {
      const wrapper = document.createElement('div');
      wrapper.innerHTML = renderPlaceholderBar(draftText);
      replyBox.parentNode.insertBefore(wrapper.firstElementChild, replyBox);
    }

    const sendBtn = $('[data-act="send"]', detailEl);
    if (sendBtn) {
      sendBtn.setAttribute('aria-disabled', String(placeholders.length > 0));
    }
  }

  async function refresh({ selectCaseId } = {}) {
    const response = await getTickets({ department: state.role });
    state.tickets = response.tickets;
    state.stats = response.stats;

    animateNumber(staffCountEl, response.stats.totalOpen);

    if (selectCaseId !== undefined) {
      const preferred =
        state.tickets.find((t) => t.caseId === selectCaseId && t.department !== 'counselling') ||
        state.tickets.find((t) => t.caseId === selectCaseId);
      if (preferred) {
        state.selectedId = preferred.id;
      }
    }

    renderStats(response.stats);
    renderQueue();
    renderDetail();
    tickCountdowns();
  }

  function moveSelection(delta) {
    if (state.tickets.length === 0) return;
    const idx = state.tickets.findIndex((t) => t.id === state.selectedId);
    const nextIdx =
      idx < 0
        ? 0
        : Math.max(0, Math.min(state.tickets.length - 1, idx + delta));
    state.selectedId = state.tickets[nextIdx].id;
    state.activeAction = null;
    state.replyValidationError = '';
    renderQueue();
    renderDetail();
    tickCountdowns();
  }

  function toggleShortcutSheet(force) {
    const nextHidden = typeof force === 'boolean' ? !force : !shortcutSheetEl.hidden;
    shortcutSheetEl.hidden = nextHidden;
    shortcutToggleBtn.setAttribute('aria-expanded', String(!nextHidden));
  }

  function bindEvents() {
    roleSelect.addEventListener('change', (e) => {
      state.role = e.target.value;
      state.activeAction = null;
      state.replyValidationError = '';
      refresh();
    });

    shortcutToggleBtn.addEventListener('click', () => {
      toggleShortcutSheet();
    });

    queueEl.addEventListener('click', (e) => {
      const item = e.target.closest('[data-sel]');
      if (!item) return;
      state.selectedId = item.getAttribute('data-sel');
      state.activeAction = null;
      state.replyValidationError = '';
      renderQueue();
      renderDetail();
      tickCountdowns();
    });

    detailEl.addEventListener('click', async (e) => {
      const phBtn = e.target.closest('[data-select-placeholder]');
      if (phBtn) {
        const token = phBtn.getAttribute('data-select-placeholder');
        const replyBox = $('#reply');
        if (replyBox) {
          const idx = replyBox.value.indexOf(token);
          if (idx >= 0) {
            replyBox.focus();
            replyBox.setSelectionRange(idx, idx + token.length);
          }
        }
        return;
      }

      const modeBtn = e.target.closest('[data-mode]');
      if (modeBtn) {
        state.replyMode = modeBtn.getAttribute('data-mode');
        state.replyValidationError = '';
        renderDetail();
        tickCountdowns();
        return;
      }

      const linkedBtn = e.target.closest('[data-sel]');
      if (linkedBtn) {
        const targetId = linkedBtn.getAttribute('data-sel');
        state.activeAction = null;
        state.replyValidationError = '';
        if (!state.tickets.some((t) => t.id === targetId)) {
          state.role = 'all';
          roleSelect.value = 'all';
          state.selectedId = targetId;
          await refresh();
          return;
        }
        state.selectedId = targetId;
        renderQueue();
        renderDetail();
        tickCountdowns();
        return;
      }

      const actBtn = e.target.closest('[data-act]');
      if (!actBtn) return;

      const action = actBtn.getAttribute('data-act');
      const ticket = state.tickets.find((t) => t.id === state.selectedId);
      if (!ticket) return;

      if (action === 'open-assign') {
        state.activeAction = state.activeAction === 'assign' ? null : 'assign';
        renderDetail();
        tickCountdowns();
        return;
      }

      if (action === 'open-escalate') {
        state.activeAction = state.activeAction === 'escalate' ? null : 'escalate';
        renderDetail();
        tickCountdowns();
        return;
      }

      if (action === 'cancel-action') {
        state.activeAction = null;
        renderDetail();
        tickCountdowns();
        return;
      }

      if (action === 'confirm-assign') {
        const select = $('#assignAgentSelect');
        const agent = select ? select.value : STAFF_AGENTS[0];
        const when = formatDateTime(Date.now());
        state.assignments.set(ticket.id, { agent, assignedAt: when });
        state.activeAction = null;
        state.actionFeedback.set(
          ticket.id,
          `Assigned ${formatTicketId(ticket)} to ${agent} on ${when}.`
        );
        renderQueue();
        renderDetail();
        tickCountdowns();
        return;
      }

      if (action === 'confirm-escalate') {
        const reasonInput = $('#escalateReason');
        const reason = reasonInput?.value.trim() || 'SLA priority review requested';
        const when = formatDateTime(Date.now());
        state.escalations.set(ticket.id, { reason, escalatedAt: when });
        state.activeAction = null;
        state.actionFeedback.set(
          ticket.id,
          `Escalated ${formatTicketId(ticket)} to supervisor on ${when} (${reason}).`
        );
        renderQueue();
        renderDetail();
        tickCountdowns();
        return;
      }

      if (action === 'save-note') {
        const noteInput = $('#internalNoteInput');
        const text = noteInput?.value.trim();
        if (!text) {
          noteInput?.focus();
          return;
        }
        const existing = state.internalNotes.get(ticket.id) || [];
        state.internalNotes.set(ticket.id, [{ text, createdAt: Date.now() }, ...existing]);
        state.actionFeedback.set(ticket.id, `Internal note saved for ${formatTicketId(ticket)}.`);
        renderDetail();
        tickCountdowns();
        return;
      }

      if (action === 'send') {
        const replyBox = $('#reply');
        if (!replyBox) return;

        const message = replyBox.value.trim() || ticket.draftReply;
        const unresolved = findUnresolvedPlaceholders(message);
        if (unresolved.length > 0) {
          state.replyValidationError = `Replace bracketed placeholder${unresolved.length > 1 ? 's' : ''} (${unresolved.join(', ')}) before sending.`;
          renderDetail();
          tickCountdowns();
          const box = $('#reply');
          if (box) {
            const firstIdx = box.value.indexOf(unresolved[0]);
            box.focus();
            if (firstIdx >= 0) box.setSelectionRange(firstIdx, firstIdx + unresolved[0].length);
          }
          return;
        }

        state.replyValidationError = '';
        actBtn.disabled = true;
        try {
          await replyToTicket(ticket.id, { message });
          state.draftEdits.delete(ticket.id);
          await refresh();
          onTicketReplied?.();
          onToast?.(`Reply sent to ${ticket.studentName.split(' ')[0]}`);
        } finally {
          actBtn.disabled = false;
        }
      }
    });

    detailEl.addEventListener('input', (e) => {
      if (e.target.id === 'reply' && state.selectedId) {
        state.draftEdits.set(state.selectedId, e.target.value);
        updatePlaceholderUi(e.target.value);
      }
    });
  }

  function handleShortcut(key) {
    if (key === 'j') {
      moveSelection(1);
    } else if (key === 'k') {
      moveSelection(-1);
    } else if (key === 'r') {
      state.replyMode = 'student';
      renderDetail();
      tickCountdowns();
      $('#reply')?.focus();
    } else if (key === 'n') {
      state.replyMode = 'internal';
      renderDetail();
      tickCountdowns();
      $('#internalNoteInput')?.focus();
    } else if (key === 'e') {
      state.activeAction = 'escalate';
      renderDetail();
      tickCountdowns();
      $('#escalateReason')?.focus();
    } else if (key === '?') {
      toggleShortcutSheet();
    }
  }

  function setDepartmentFilter(dept) {
    state.role = dept;
    roleSelect.value = dept;
    state.activeAction = null;
    state.replyValidationError = '';
    refresh();
  }

  async function init() {
    populateRoleFilter();
    bindEvents();
    await refresh();
  }

  return {
    init,
    refresh,
    tickCountdowns,
    handleShortcut,
    setDepartmentFilter,
    toggleShortcutSheet,
  };
}

/* ==========================================================================
 * Cmd/Ctrl + K Command Palette
 * ========================================================================== */

function createCommandPalette({ navigateTo, staffView }) {
  const backdrop = $('#cmdPalette');
  const input = $('#cmdInput');
  const listEl = $('#cmdList');
  const openBtn = $('#cmdOpenBtn');
  const shortcutLabel = $('#cmdShortcutLabel');

  if (shortcutLabel) {
    shortcutLabel.textContent = isMac ? 'Cmd+K' : 'Ctrl+K';
  }

  let activeIndex = 0;
  let filteredCommands = [];

  function getCommands() {
    const base = [
      { id: 'nav-landing', label: 'Go to Overview', meta: 'View', run: () => navigateTo('landing') },
      { id: 'nav-student', label: 'Raise a Complaint', meta: 'View', run: () => navigateTo('student') },
      { id: 'nav-tickets', label: 'Open My Tickets', meta: 'View', run: () => navigateTo('tickets') },
      { id: 'nav-staff', label: 'Open Staff Queue', meta: 'View', run: () => navigateTo('staff') },
      {
        id: 'staff-shortcuts',
        label: 'Toggle Queue Keyboard Shortcuts',
        meta: 'Staff',
        run: () => {
          navigateTo('staff');
          staffView.toggleShortcutSheet(true);
        },
      },
      {
        id: 'filter-all',
        label: 'Filter Queue: All Teams',
        meta: 'Filter',
        run: () => {
          navigateTo('staff');
          staffView.setDepartmentFilter('all');
        },
      },
    ];

    const deptCommands = Object.values(DEPARTMENTS).map((dept) => {
      const name = formatDepartmentName(dept.id, dept.name);
      return {
        id: `filter-${dept.id}`,
        label: `Filter Queue: ${name}`,
        meta: 'Department',
        run: () => {
          navigateTo('staff');
          staffView.setDepartmentFilter(dept.id);
        },
      };
    });

    return [...base, ...deptCommands];
  }

  function renderList() {
    const query = input.value.trim().toLowerCase();
    const all = getCommands();
    filteredCommands = query
      ? all.filter((c) => c.label.toLowerCase().includes(query) || c.meta.toLowerCase().includes(query))
      : all;

    if (activeIndex >= filteredCommands.length) activeIndex = 0;

    if (filteredCommands.length === 0) {
      listEl.innerHTML = '<div class="empty">No matching commands.</div>';
      return;
    }

    listEl.innerHTML = filteredCommands
      .map(
        (cmd, idx) => `
          <button
            type="button"
            class="cmd-item"
            role="option"
            data-cmd-idx="${idx}"
            aria-selected="${idx === activeIndex}"
          >
            <span>${escapeHtml(cmd.label)}</span>
            <span class="cmd-meta">${escapeHtml(cmd.meta)}</span>
          </button>
        `
      )
      .join('');
  }

  function open() {
    backdrop.hidden = false;
    input.value = '';
    activeIndex = 0;
    renderList();
    input.focus();
  }

  function close() {
    backdrop.hidden = true;
  }

  function isOpen() {
    return !backdrop.hidden;
  }

  openBtn?.addEventListener('click', open);

  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) close();
  });

  input.addEventListener('input', () => {
    activeIndex = 0;
    renderList();
  });

  input.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      close();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (filteredCommands.length) {
        activeIndex = (activeIndex + 1) % filteredCommands.length;
        renderList();
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (filteredCommands.length) {
        activeIndex = (activeIndex - 1 + filteredCommands.length) % filteredCommands.length;
        renderList();
      }
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const chosen = filteredCommands[activeIndex];
      if (chosen) {
        close();
        chosen.run();
      }
    }
  });

  listEl.addEventListener('click', (e) => {
    const item = e.target.closest('[data-cmd-idx]');
    if (!item) return;
    const chosen = filteredCommands[Number(item.getAttribute('data-cmd-idx'))];
    if (chosen) {
      close();
      chosen.run();
    }
  });

  return { open, close, isOpen };
}

/* ==========================================================================
 * Application Bootstrap
 * ========================================================================== */

const views = {
  landing: $('#landing'),
  student: $('#student'),
  tickets: $('#tickets'),
  staff: $('#staff'),
};

const tabs = {
  landing: $('#tab-landing'),
  student: $('#tab-student'),
  tickets: $('#tab-tickets'),
  staff: $('#tab-staff'),
};

const toastEl = $('#toast');
let toastTimer = null;
let currentView = 'landing';
let studentView;
let myTicketsView;
let staffView;
let commandPalette;

function showToast(message) {
  toastEl.textContent = message;
  toastEl.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastEl.hidden = true;
  }, 2600);
}

function resolveViewFromHash() {
  const hash = location.hash.replace('#', '');
  if (hash === 'student' || hash === 'tickets' || hash === 'staff' || hash === 'landing') {
    return hash;
  }
  return 'landing';
}

function applyViewDom(target) {
  currentView = target;
  Object.keys(views).forEach((key) => {
    views[key].hidden = key !== target;
    tabs[key].setAttribute('aria-selected', String(key === target));
  });

  if (target === 'staff') {
    staffView?.refresh();
  } else if (target === 'tickets') {
    myTicketsView?.refresh();
  }
}

let activeTransition = null;

function setView(viewName) {
  const target = views[viewName] ? viewName : 'landing';
  if (target === currentView) return;

  if (typeof document.startViewTransition === 'function' && !prefersReducedMotion()) {
    try {
      activeTransition?.skipTransition?.();
    } catch {
      // Ignore if transition already finished
    }
    const transition = document.startViewTransition(() => {
      applyViewDom(target);
    });
    activeTransition = transition;
    transition.ready?.catch(() => {});
    transition.finished?.catch(() => {}).finally(() => {
      if (activeTransition === transition) activeTransition = null;
    });
  } else {
    applyViewDom(target);
  }
}

function navigateTo(viewName) {
  location.hash = viewName;
  setView(viewName);
}

async function init() {
  staffView = createStaffView({
    onTicketReplied: () => {
      studentView?.refreshReceipt();
      myTicketsView?.refresh();
    },
    onToast: showToast,
  });

  studentView = createStudentView({
    onCaseCreated: (receipt) => {
      staffView?.refresh({ selectCaseId: receipt.caseId });
      myTicketsView?.refresh();
    },
    onOpenMyTickets: () => navigateTo('tickets'),
  });

  myTicketsView = createMyTicketsView({
    getStudentId: () => studentView.getStudentId(),
    onRaiseComplaint: () => navigateTo('student'),
  });

  initPersonaCards({
    onSelectPersona: (persona) => {
      navigateTo('student');
      requestAnimationFrame(() => {
        studentView.prefillMessage(persona.message);
      });
    },
  });

  commandPalette = createCommandPalette({ navigateTo, staffView });

  await Promise.all([studentView.init(), staffView.init()]);
  await myTicketsView.refresh();

  tabs.landing.addEventListener('click', () => navigateTo('landing'));
  tabs.student.addEventListener('click', () => navigateTo('student'));
  tabs.tickets.addEventListener('click', () => navigateTo('tickets'));
  tabs.staff.addEventListener('click', () => navigateTo('staff'));

  $('#brandHome').addEventListener('click', () => navigateTo('landing'));
  $('#landingRaiseBtn').addEventListener('click', () => navigateTo('student'));
  $('#landingStaffBtn').addEventListener('click', () => navigateTo('staff'));
  $('#myTicketsRaiseBtn').addEventListener('click', () => navigateTo('student'));

  window.addEventListener('hashchange', () => {
    setView(resolveViewFromHash());
  });

  document.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (commandPalette.isOpen()) commandPalette.close();
      else commandPalette.open();
      return;
    }

    if (commandPalette.isOpen()) return;

    const activeTag = document.activeElement?.tagName;
    const inEditable =
      activeTag === 'INPUT' ||
      activeTag === 'TEXTAREA' ||
      activeTag === 'SELECT' ||
      document.activeElement?.isContentEditable;

    if (currentView === 'staff' && !inEditable && !e.metaKey && !e.ctrlKey && !e.altKey) {
      const key = e.key === '?' ? '?' : e.key.toLowerCase();
      if (['j', 'k', 'r', 'n', 'e', '?'].includes(key)) {
        e.preventDefault();
        staffView.handleShortcut(key);
      }
    }
  });

  applyViewDom(resolveViewFromHash());
  setInterval(() => staffView.tickCountdowns(), 1000);
}

init();
