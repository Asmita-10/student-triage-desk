/**
 * @fileoverview Frontend UI module for Student Triage Desk.
 * Coordinates Student view, Staff view, live SLA countdowns, and toast feedback.
 * All backend data, sample records, and triage rules are isolated in ./services/triageApi.js.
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

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (ch) => {
    const map = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
    return map[ch];
  });
}

function joinNames(items) {
  if (items.length < 3) return items.join(' & ');
  return `${items.slice(0, -1).join(', ')} & ${items[items.length - 1]}`;
}

function formatClockTime(isoOrMs) {
  return new Date(isoOrMs).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

function formatCountdown(remainingMs) {
  const overdue = remainingMs < 0;
  const totalSec = Math.abs(Math.round(remainingMs / 1000));
  const hours = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;

  let text = '';
  if (hours >= 24) {
    text = `${Math.floor(hours / 24)}d ${hours % 24}h`;
  } else if (hours >= 1) {
    text = `${hours}h ${String(mins).padStart(2, '0')}m`;
  } else {
    text = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }

  return overdue ? `Overdue ${text}` : text;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/* ==========================================================================
 * Student View
 * ========================================================================== */

function createStudentView({ onCaseCreated }) {
  const formEl = $('#intake');
  const msgInput = $('#msg');
  const formErrEl = $('#formErr');
  const sendBtn = $('#sendBtn');
  const examplesEl = $('#examples');
  const resultEl = $('#result');
  const contextCardEl = $('#studentContext');

  const state = {
    studentId: '',
    examples: [],
    flow: { stage: 'idle' },
  };

  function renderContextCard(student) {
    contextCardEl.innerHTML = `
      <h2>Already on file</h2>
      <p class="sub">Pulled automatically, so you never type these.</p>
      <dl>
        <div><dt>Student</dt><dd>${escapeHtml(student.name)} <span class="mono">${escapeHtml(student.id)}</span></dd></div>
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
    examplesEl.innerHTML = `<span class="eyebrow">Try an example</span>${chips}`;
  }

  function renderAnalyzing(stepIndex) {
    const labels = [
      'Reading your message',
      'Checking your record and upcoming schedule',
      'Choosing who should handle this',
    ];
    const items = labels
      .map((label, idx) => {
        const cls = idx < stepIndex ? 'done' : idx === stepIndex ? 'now' : '';
        const icon =
          idx < stepIndex
            ? '<svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" stroke-width="2"><path d="M2 5l2 2 4-4"/></svg>'
            : '';
        return `<li class="${cls}"><span class="dot">${icon}</span>${escapeHtml(label)}</li>`;
      })
      .join('');

    resultEl.innerHTML = `<div class="panel"><div class="panel-body"><ul class="steps">${items}</ul></div></div>`;
  }

  function renderFaq(faq) {
    resultEl.innerHTML = `
      <div class="panel">
        <div class="panel-head faq">
          <span class="eyebrow">Instant answer &middot; no staff needed</span>
          <div class="big">${escapeHtml(faq.title)}</div>
        </div>
        <div class="panel-body">
          <p>${escapeHtml(faq.answer)}</p>
          <p class="note">Where to find it: <b class="mono">${escapeHtml(faq.where)}</b></p>
          <div class="actions">
            <button class="btn primary" type="button" data-act="faq-yes">That solved it</button>
            <button class="btn" type="button" data-act="faq-no">I still need help</button>
          </div>
        </div>
      </div>
    `;
  }

  function renderFaqClosed() {
    resultEl.innerHTML = `
      <div class="panel">
        <div class="panel-body">
          <span class="pill ok" style="justify-self:start">Closed</span>
          <p>Glad that helped. Nothing was sent to staff.</p>
          <div class="actions">
            <button class="btn" type="button" data-act="again">Ask something else</button>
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
          <span class="eyebrow">One quick question</span>
          <div class="big">${escapeHtml(data.prompt)}</div>
          <p class="note">${escapeHtml(data.reason)}</p>
        </div>
        <div class="panel-body">
          <div class="opts">${buttons}</div>
        </div>
      </div>
    `;
  }

  function renderReceipt(receipt) {
    const deptNames = joinNames(receipt.tickets.map((t) => t.departmentShort));

    const supportBanner = receipt.supportNotice
      ? `<div class="support"><b>${escapeHtml(receipt.supportNotice.title)}</b> ${escapeHtml(receipt.supportNotice.body)}</div>`
      : '';

    const ticketRows = receipt.tickets
      .map((ticket) => {
        const statusText =
          ticket.status === 'replied'
            ? `Replied ${formatClockTime(ticket.repliedAt)}`
            : `Reply expected by ${formatClockTime(ticket.estimatedReplyAt)}`;
        const replyBlock =
          ticket.status === 'replied' ? `<blockquote>${escapeHtml(ticket.sentReply)}</blockquote>` : '';

        return `
          <div class="trow">
            <div class="trow-top">
              <b>${escapeHtml(ticket.departmentName)}</b>
              <span class="st">${escapeHtml(statusText)}</span>
            </div>
            ${replyBlock}
          </div>
        `;
      })
      .join('');

    const multiTeamNote =
      receipt.tickets.length > 1
        ? '<p class="note">These teams can see each other’s notes, so you do not need to contact either one separately.</p>'
        : '';

    resultEl.innerHTML = `
      <div class="panel">
        <div class="panel-head ${escapeHtml(receipt.priority)}">
          <span class="eyebrow">Routing receipt &middot; Case ${escapeHtml(receipt.caseId)}</span>
          <div class="big">Sent to ${escapeHtml(deptNames)}</div>
          <div class="meta">
            <span class="pill ${escapeHtml(receipt.priority)}">${escapeHtml(receipt.priorityLabel)} &middot; ${escapeHtml(receipt.priority)}</span>
            <span>Estimated reply in <b class="mono">${escapeHtml(receipt.estimatedReplyText)}</b></span>
          </div>
        </div>
        <div class="panel-body">
          ${supportBanner}
          ${ticketRows}
          ${multiTeamNote}
          <div class="actions">
            <button class="btn" type="button" data-act="again">Send another message</button>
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
      state.flow = { stage: 'receipt', caseId: response.receipt.caseId };
      renderReceipt(response.receipt);
      onCaseCreated?.(response.receipt);
    }
  }

  async function startTriage() {
    const message = msgInput.value.trim();
    if (!message) {
      formErrEl.hidden = false;
      return;
    }
    formErrEl.hidden = true;
    if (state.flow.stage === 'analyzing') return;

    state.flow = { stage: 'analyzing', message };
    sendBtn.disabled = true;

    try {
      for (let step = 0; step < 3; step += 1) {
        renderAnalyzing(step);
        await sleep(320);
      }

      const response = await submitTriage({
        studentId: state.studentId,
        message,
      });

      handleTriageResponse(response, message);
    } finally {
      sendBtn.disabled = false;
    }
  }

  function resetStudent() {
    state.flow = { stage: 'idle' };
    resultEl.innerHTML = '';
    msgInput.value = '';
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
    });

    examplesEl.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-ex]');
      if (!btn) return;
      const example = state.examples[Number(btn.getAttribute('data-ex'))];
      if (!example) return;
      msgInput.value = example.message;
      formErrEl.hidden = true;
      msgInput.focus();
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
  }

  return {
    init,
    refreshReceipt,
  };
}

/* ==========================================================================
 * Staff View
 * ========================================================================== */

function createStaffView({ onTicketReplied, onToast }) {
  const roleSelect = $('#role');
  const statsEl = $('#stats');
  const queueEl = $('#queue');
  const detailEl = $('#detail');
  const staffCountEl = $('#staffCount');

  const state = {
    role: 'all',
    selectedId: null,
    tickets: [],
    stats: null,
    draftEdits: new Map(),
  };

  function populateRoleFilter() {
    const options = [
      '<option value="all">All teams</option>',
      ...Object.values(DEPARTMENTS).map(
        (dept) => `<option value="${escapeHtml(dept.id)}">${escapeHtml(dept.name)}</option>`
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
  }

  function renderStats(stats) {
    statsEl.innerHTML = `
      <span><b>${stats.filteredOpen}</b>open</span>
      <span><b>${stats.criticalOpen}</b>critical</span>
      <span><b>${stats.dueSoonCount}</b>due within 5 min</span>
    `;
  }

  function renderQueue() {
    if (state.tickets.length === 0) {
      queueEl.innerHTML = '<p class="empty">Nothing in this queue.</p>';
      detailEl.innerHTML = '';
      return;
    }

    if (!state.tickets.some((t) => t.id === state.selectedId)) {
      state.selectedId = state.tickets[0].id;
    }

    queueEl.innerHTML = state.tickets
      .map((ticket) => {
        const sameTeamLinkedCount = ticket.linkedTickets.filter(
          (linked) => linked.department !== 'counselling' && ticket.department !== 'counselling'
        ).length;

        const linkedPill = sameTeamLinkedCount
          ? `<span class="pill ghost">Linked &times;${sameTeamLinkedCount + 1}</span>`
          : '';
        const originPill = ticket.isSample
          ? '<span class="pill ghost">Sample</span>'
          : '<span class="pill ok">New</span>';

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
                <span class="pill ghost">${escapeHtml(ticket.departmentShort)}</span>
              </span>
              <span class="sum" style="display:block">${escapeHtml(ticket.summary[0])}</span>
            </span>
            <span class="sla" data-due="${escapeHtml(ticket.id)}"></span>
            <span class="sub">${linkedPill}${originPill}</span>
          </button>
        `;
      })
      .join('');
  }

  function renderDetail() {
    const ticket = state.tickets.find((t) => t.id === state.selectedId);
    if (!ticket) {
      detailEl.innerHTML = '';
      return;
    }

    const linkedSection =
      ticket.linkedTickets.length > 0
        ? `
          <div class="sec">
            <h3>Linked tasks</h3>
            <div class="linked">
              ${ticket.linkedTickets
                .map(
                  (linked) =>
                    `<button class="chip" type="button" data-sel="${escapeHtml(linked.id)}">${escapeHtml(linked.departmentShort)} &middot; ${linked.status === 'replied' ? 'replied' : escapeHtml(linked.priority)}</button>`
                )
                .join('')}
            </div>
          </div>
        `
        : '';

    const detailRows = ticket.details
      .map((row) => `<div><dt>${escapeHtml(row.label)}</dt><dd>${escapeHtml(row.value)}</dd></div>`)
      .join('');

    const draftText = state.draftEdits.has(ticket.id)
      ? state.draftEdits.get(ticket.id)
      : ticket.draftReply;

    const replySection =
      ticket.status === 'replied'
        ? `
          <blockquote>${escapeHtml(ticket.sentReply)}</blockquote>
          <p class="note" style="margin-top:8px">Sent at ${escapeHtml(formatClockTime(ticket.repliedAt))}.</p>
        `
        : `
          <label for="reply" class="sr">Draft reply</label>
          <textarea id="reply">${escapeHtml(draftText)}</textarea>
          <div class="reply-bar">
            <button class="btn primary" type="button" data-act="send">Send reply</button>
            <span class="note">Pre-written draft. Fill any [brackets] and edit before sending.</span>
          </div>
        `;

    detailEl.innerHTML = `
      <div class="detail-top">
        <div>
          <span class="eyebrow">${escapeHtml(ticket.departmentName)} &middot; ${escapeHtml(ticket.slaRule)}</span>
          <h2>${escapeHtml(ticket.studentName)} <span class="mono" style="font-size:.85rem;color:var(--muted)">${escapeHtml(ticket.studentId)}</span></h2>
        </div>
        <div style="text-align:right">
          <span class="pill ${escapeHtml(ticket.priority)}">${escapeHtml(ticket.priority)} ${escapeHtml(ticket.priorityLabel)}</span>
          <div class="sla" data-due="${escapeHtml(ticket.id)}"></div>
        </div>
      </div>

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
        <h3>Reply</h3>
        ${replySection}
      </div>
    `;
  }

  async function refresh({ selectCaseId } = {}) {
    const response = await getTickets({ department: state.role });
    state.tickets = response.tickets;
    state.stats = response.stats;

    staffCountEl.textContent = response.stats.totalOpen;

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

  function bindEvents() {
    roleSelect.addEventListener('change', (e) => {
      state.role = e.target.value;
      refresh();
    });

    queueEl.addEventListener('click', (e) => {
      const item = e.target.closest('[data-sel]');
      if (!item) return;
      state.selectedId = item.getAttribute('data-sel');
      renderQueue();
      renderDetail();
      tickCountdowns();
    });

    detailEl.addEventListener('click', async (e) => {
      const linkedBtn = e.target.closest('[data-sel]');
      if (linkedBtn) {
        const targetId = linkedBtn.getAttribute('data-sel');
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

      const sendBtn = e.target.closest('[data-act="send"]');
      if (!sendBtn) return;

      const ticket = state.tickets.find((t) => t.id === state.selectedId);
      const replyBox = $('#reply');
      if (!ticket || !replyBox) return;

      sendBtn.disabled = true;
      try {
        const message = replyBox.value.trim() || ticket.draftReply;
        await replyToTicket(ticket.id, { message });
        state.draftEdits.delete(ticket.id);
        await refresh();
        onTicketReplied?.();
        onToast?.(`Reply sent to ${ticket.studentName.split(' ')[0]}`);
      } finally {
        sendBtn.disabled = false;
      }
    });

    detailEl.addEventListener('input', (e) => {
      if (e.target.id === 'reply' && state.selectedId) {
        state.draftEdits.set(state.selectedId, e.target.value);
      }
    });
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
  };
}

/* ==========================================================================
 * Application Bootstrap
 * ========================================================================== */

const studentPanel = $('#student');
const staffPanel = $('#staff');
const studentTab = $('#tab-student');
const staffTab = $('#tab-staff');
const toastEl = $('#toast');

let toastTimer = null;
let studentView;
let staffView;

function showToast(message) {
  toastEl.textContent = message;
  toastEl.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastEl.hidden = true;
  }, 2600);
}

function setView(viewName) {
  const isStaff = viewName === 'staff';
  studentPanel.hidden = isStaff;
  staffPanel.hidden = !isStaff;
  studentTab.setAttribute('aria-selected', String(!isStaff));
  staffTab.setAttribute('aria-selected', String(isStaff));

  if (isStaff && staffView) {
    staffView.refresh();
  }
}

async function init() {
  staffView = createStaffView({
    onTicketReplied: () => {
      studentView?.refreshReceipt();
    },
    onToast: showToast,
  });

  studentView = createStudentView({
    onCaseCreated: (receipt) => {
      staffView?.refresh({ selectCaseId: receipt.caseId });
    },
  });

  await Promise.all([studentView.init(), staffView.init()]);

  studentTab.addEventListener('click', () => {
    location.hash = 'student';
    setView('student');
  });

  staffTab.addEventListener('click', () => {
    location.hash = 'staff';
    setView('staff');
  });

  window.addEventListener('hashchange', () => {
    setView(location.hash === '#staff' ? 'staff' : 'student');
  });

  setView(location.hash === '#staff' ? 'staff' : 'student');
  setInterval(() => staffView.tickCountdowns(), 1000);
}

init();
