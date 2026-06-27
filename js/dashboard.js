/* ===== Dashboard Page Logic (Unified Role-Based) ===== */

// Tracks which leave is pending rejection via the modal
let _rejectLeaveId = null;

// Helper: display label for applyType
function formatApplyType(val) {
  if (val === 'post') return 'Post Apply';
  return 'Pre Apply'; // default for 'pre' or missing
}

document.addEventListener('DOMContentLoaded', async () => {
  const user = App.requireAuth();
  if (!user) return;

  const isAdmin = App.ADMIN_ROLES.includes(user.role);

  App.renderNavbar();
  ProfileDropdown.render();
  await App.refreshLeavesForCurrentUser();
  initSidebar(user);
  initOverview(user);

  if (isAdmin) {
    initPendingApprovals(user);
    initAllRequests(user);
    initStudentLeaveHistory(user);
  } else {
    initApplyLeave(user);
    initLeaveHistory(user);
  }

  initProfile(user);
  initRejectModal();
});

/* ========== SIDEBAR NAVIGATION ========== */
function initSidebar(user) {
  const links = document.querySelectorAll('.sidebar__link');
  const sections = document.querySelectorAll('.content-section');
  const sidebar = document.getElementById('sidebar');
  const toggle = document.getElementById('sidebarToggle');
  const role = user.role;

  // Show/hide sidebar items based on role
  links.forEach(link => {
    const allowedRoles = (link.dataset.roles || '').split(' ');
    if (!allowedRoles.includes(role)) {
      link.style.display = 'none';
    }
  });

  // Student dashboard must contain ONLY: Apply Leave, Previous Requests, Profile
  if (role === 'student') {
    links.forEach(link => {
      const section = link.dataset.section;
      if (!['apply-leave', 'leave-history', 'profile'].includes(section)) {
        link.style.display = 'none';
      }
    });

    // Default to Apply Leave section
    links.forEach(l => l.classList.remove('active'));
    const applyLink = document.querySelector('.sidebar__link[data-section="apply-leave"]');
    if (applyLink) applyLink.classList.add('active');
    sections.forEach(s => s.classList.remove('active'));
    const applySection = document.getElementById('section-apply-leave');
    if (applySection) applySection.classList.add('active');
  }

  links.forEach(link => {
    link.addEventListener('click', () => {
      const target = link.dataset.section;
      if (link.style.display === 'none') return;

      links.forEach(l => l.classList.remove('active'));
      link.classList.add('active');

      sections.forEach(s => s.classList.remove('active'));
      const targetSection = document.getElementById(`section-${target}`);
      if (targetSection) targetSection.classList.add('active');

      if (sidebar) sidebar.classList.remove('open');

      // Refresh data on section switch
      const currentUser = App.getCurrentUser();
      if (!currentUser) return;
      if (target === 'leave-history') renderLeaveHistory(currentUser);
      if (target === 'pending-approvals') renderPendingApprovals(currentUser);
      if (target === 'all-requests') renderAllRequests(currentUser);
      if (target === 'student-leave-history') { /* ready on demand — form driven */ }
      if (target === 'overview') {
        const isAdm = App.ADMIN_ROLES.includes(currentUser.role);
        const lvs = isAdm ? App.getFilteredLeaves(currentUser) : App.getUserLeaves(currentUser.id);
        renderStats(lvs, isAdm, currentUser);
        renderRecentTable(lvs, currentUser);
      }
    });
  });

  if (toggle && sidebar) {
    toggle.addEventListener('click', () => sidebar.classList.toggle('open'));
    document.addEventListener('click', (e) => {
      if (!sidebar.contains(e.target) && e.target !== toggle) sidebar.classList.remove('open');
    });
  }
}

/* ========== OVERVIEW SECTION ========== */
function initOverview(user) {
  const isAdmin = App.ADMIN_ROLES.includes(user.role);
  const leaves = isAdmin ? App.getFilteredLeaves(user) : App.getUserLeaves(user.id);

  const greetingEl = document.getElementById('greeting');
  if (greetingEl) {
    greetingEl.textContent = `Welcome, ${user.name || user.username || 'User'}!`;
  }

  renderStats(leaves, isAdmin, user);
  renderRecentTable(leaves, user);
}

function renderStats(leaves, isAdmin, user) {
  const total = leaves.length;
  const approved = leaves.filter(l => l.status === 'approved').length;
  const pending = leaves.filter(l => App.isPending(l.status)).length;
  const rejected = leaves.filter(l => App.isRejected(l.status)).length;

  const stats = [
    { label: 'Total Applications', value: total, icon: '&#128203;', theme: 'primary' },
    { label: 'Approved', value: approved, icon: '&#9989;', theme: 'success' },
    { label: 'Pending', value: pending, icon: '&#9200;', theme: 'warning' },
    { label: 'Rejected', value: rejected, icon: '&#10060;', theme: 'danger' },
  ];

  if (isAdmin) {
    const actionable = App.getPendingForRole(user).length;
    stats.push({ label: 'Needs My Action', value: actionable, icon: '&#128276;', theme: 'primary' });
  }

  const grid = document.getElementById('statsGrid');
  if (grid) {
    grid.innerHTML = stats.map(s => `
      <div class="stat-card">
        <div class="stat-card__icon stat-card__icon--${s.theme}">${s.icon}</div>
        <div class="stat-card__info">
          <h3>${s.value}</h3>
          <p>${s.label}</p>
        </div>
      </div>
    `).join('');
  }
}

function renderRecentTable(leaves, user) {
  const recent = leaves
    .sort((a, b) => new Date(b.appliedOn) - new Date(a.appliedOn))
    .slice(0, 5);

  const container = document.getElementById('recentTable');
  if (!container) return;

  if (recent.length === 0) {
    container.innerHTML = `<div class="empty-state"><span>&#128196;</span><p>No leave applications yet.</p></div>`;
    return;
  }

  const showName = user.role !== 'student';
  container.innerHTML = `
    <table class="table">
      <thead>
        <tr>
          ${showName ? '<th>Student</th>' : ''}
          ${showName ? '<th>Attendance (%)</th>' : ''}
          <th>EN No.</th>
          <th>Type</th>
          <th>From</th>
          <th>To</th>
          <th>Days</th>
          <th>Status</th>
        </tr>
      </thead>
      <tbody>
        ${recent.map(l => {
    let attendanceCell = '';
    if (showName) {
      const pct = App.calculateAttendance(l.userId);
      const cls = pct >= 75 ? 'attendance--good' : 'attendance--low';
      const icon = pct < 75 ? '&#128308; ' : '';
      attendanceCell = `<td><span class="${cls}">${icon}${pct.toFixed(2)}%</span></td>`;
    }
    return `
          <tr>
            ${showName ? `<td>${l.userName}</td>` : ''}
            ${attendanceCell}
            <td>${l.enNo || 'N/A'}</td>
            <td>${l.leaveType || 'N/A'}</td>
            <td>${App.formatDate(l.startDate)}</td>
            <td>${App.formatDate(l.endDate)}</td>
            <td>${l.days}</td>
            <td><span class="badge ${App.getStatusBadgeClass(l.status)}">${App.getStatusLabel(l.status)}</span></td>
          </tr>`;
  }).join('')}
      </tbody>
    </table>`;
}

/* ========== STEP-WISE APPROVAL PROGRESS ========== */
function renderApprovalSteps(leave) {
  const steps = [
    { role: 'tg', label: 'Teacher Guardian' },
    { role: 'cc', label: 'Class Coordinator' },
    { role: 'hod', label: 'HOD' },
  ];

  const timeline = leave.approvalTimeline || [];

  return `
    <div class="approval-steps">
      ${steps.map((step, i) => {
    const entry = timeline.find(t => t.role === step.role);
    let cls = 'step--pending';
    let icon = '&#9200;';
    let detail = 'Pending';

    if (entry) {
      if (entry.action === 'approve' || entry.action === 'approved') {
        cls = 'step--approved';
        icon = '&#9989;';
        detail = `Approved by ${entry.by}`;
      } else {
        cls = 'step--rejected';
        icon = '&#10060;';
        detail = `Rejected by ${entry.by}`;
      }
    } else {
      const prevRejected = timeline.some(t => t.action === 'reject' || t.action === 'rejected');
      if (prevRejected) {
        cls = 'step--skipped';
        icon = '&#9644;';
        detail = 'Skipped';
      }
    }

    return `
          <div class="approval-step ${cls}">
            <div class="approval-step__icon">${icon}</div>
            <div class="approval-step__info">
              <div class="approval-step__label">${step.label}</div>
              <div class="approval-step__detail">${detail}</div>
            </div>
            ${i < steps.length - 1 ? '<div class="approval-step__connector"></div>' : ''}
          </div>`;
  }).join('')}
    </div>`;
}

/* ========== APPLY LEAVE SECTION (Student) ========== */
function initApplyLeave(user) {
  const nameEl = document.getElementById('studentName');
  const enNoEl = document.getElementById('enNo');
  const rollEl = document.getElementById('rollNumber');

  if (nameEl) nameEl.value = user.name || '';
  if (enNoEl) enNoEl.value = user.enNo || '';
  if (rollEl) rollEl.value = user.rollNumber || '';

  const leaveTypeEl = document.getElementById('leaveType');
  if (leaveTypeEl) {
    App.LEAVE_TYPES.forEach(t => {
      const opt = document.createElement('option');
      opt.value = t;
      opt.textContent = t;
      leaveTypeEl.appendChild(opt);
    });
  }

  const startEl = document.getElementById('startDate');
  const endEl = document.getElementById('endDate');
  const reportEl = document.getElementById('reportingDate');
  const daysEl = document.getElementById('daysCount');

  const today = new Date().toISOString().split('T')[0];
  if (startEl) startEl.min = today;
  if (endEl) endEl.min = today;
  if (reportEl) reportEl.min = today;

  function updateDays() {
    if (startEl.value && endEl.value) {
      const days = App.calcDays(startEl.value, endEl.value);
      daysEl.textContent = days > 0 ? days : 0;
      endEl.min = startEl.value;
      if (reportEl) reportEl.min = endEl.value;
    } else {
      daysEl.textContent = '0';
    }
  }

  if (startEl) startEl.addEventListener('change', updateDays);
  if (endEl) endEl.addEventListener('change', updateDays);

  const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'application/pdf'];
  const MAX_FILE_SIZE = 2 * 1024 * 1024;

  const form = document.getElementById('leaveForm');
  if (!form) return;

  form.addEventListener('submit', async (e) => {
    e.preventDefault();

    const startDate = startEl.value;
    const endDate = endEl.value;
    const reportingDate = reportEl ? reportEl.value : '';
    const leaveType = leaveTypeEl ? leaveTypeEl.value : '';
    const reason = document.getElementById('reason').value.trim();
    const days = App.calcDays(startDate, endDate);

    if (!leaveType) { App.showAlert('applyAlert', 'Please select a leave type.', 'error'); return; }

    const applyTypeEl = document.getElementById('applyType');
    const applyType = applyTypeEl ? applyTypeEl.value : '';
    if (!applyType) { App.showAlert('applyAlert', 'Please select an apply type.', 'error'); return; }
    if (!startDate || !endDate) { App.showAlert('applyAlert', 'Please select From and To dates.', 'error'); return; }
    if (days <= 0) { App.showAlert('applyAlert', 'To date must be on or after From date.', 'error'); return; }
    if (days > 30) { App.showAlert('applyAlert', 'Leave cannot exceed 30 days at once.', 'error'); return; }
    if (!reportingDate) { App.showAlert('applyAlert', 'Please select a Reporting Date.', 'error'); return; }
    if (!reason) { App.showAlert('applyAlert', 'Please provide a reason for leave.', 'error'); return; }

    const proofInput = document.getElementById('proof');
    if (!proofInput || proofInput.files.length === 0) {
      App.showAlert('applyAlert', 'Please upload leave proof (PDF/JPG/PNG).', 'error'); return;
    }

    const file = proofInput.files[0];
    if (!ALLOWED_TYPES.includes(file.type)) {
      App.showAlert('applyAlert', 'Invalid file type. Upload PDF/JPG/PNG.', 'error'); return;
    }
    if (file.size > MAX_FILE_SIZE) {
      App.showAlert('applyAlert', 'File size exceeds 2MB limit.', 'error'); return;
    }

    const fd = new FormData();
    fd.append('reason', reason);
    fd.append('from_date', startDate);
    fd.append('to_date', endDate);
    fd.append('reporting_date', reportingDate);
    fd.append('number_of_days', String(days));
    fd.append('leave_type', applyType);
    fd.append('proof_file', file);

    const resp = await App.apiFetch('/api/leaves', { method: 'POST', body: fd });
    const out = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      App.showAlert('applyAlert', out.error || 'Failed to submit leave request.', 'error'); return;
    }

    await App.refreshLeavesForCurrentUser();

    const statusEl = document.getElementById('submissionStatus');
    if (statusEl) {
      statusEl.style.display = 'block';
      statusEl.innerHTML = `
        <div class="status-card status-card--pending">
          <div class="status-card__icon">&#9200;</div>
          <div class="status-card__content">
            <h3>Leave Request Submitted Successfully!</h3>
            <p><strong>Leave Type:</strong> ${leaveType} &nbsp; <strong>Apply Type:</strong> ${formatApplyType(applyType)}</p>
            <p><strong>Duration:</strong> ${App.formatDate(startDate)} &ndash; ${App.formatDate(endDate)} (${days} day${days > 1 ? 's' : ''})</p>
            <p><strong>Reporting Date:</strong> ${App.formatDate(reportingDate)}</p>
            <p><strong>Status:</strong> <span class="badge badge--pending">Pending - Teacher Guardian Approval</span></p>
          </div>
        </div>`;
    }

    App.showAlert('applyAlert', 'Leave request submitted! Awaiting Teacher Guardian approval.', 'success');
    form.reset();
    daysEl.textContent = '0';

    // Re-set the read-only fields cleared by form.reset()
    if (nameEl) nameEl.value = user.name || '';
    if (enNoEl) enNoEl.value = user.enNo || '';
    if (rollEl) rollEl.value = user.rollNumber || '';
  });
}

/* ========== LEAVE HISTORY SECTION (Student) ========== */
function initLeaveHistory(user) {
  const filterEl = document.getElementById('filterStatus');
  if (filterEl) filterEl.addEventListener('change', () => renderLeaveHistory(user));
  renderLeaveHistory(user);
}

function renderLeaveHistory(user) {
  let leaves = App.getUserLeaves(user.id);
  const filterEl = document.getElementById('filterStatus');
  const filter = filterEl ? filterEl.value : 'all';

  if (filter === 'pending') leaves = leaves.filter(l => App.isPending(l.status));
  else if (filter === 'approved') leaves = leaves.filter(l => l.status === 'approved');
  else if (filter === 'rejected') leaves = leaves.filter(l => App.isRejected(l.status));

  leaves.sort((a, b) => new Date(b.appliedOn) - new Date(a.appliedOn));

  const container = document.getElementById('leavesContainer');
  if (!container) return;

  if (leaves.length === 0) {
    container.innerHTML = `<div class="empty-state"><span>&#128196;</span><p>No leave applications found.</p></div>`;
    return;
  }

  container.innerHTML = leaves.map(l => {
    const statusLabel = App.getStatusLabel(l.status);
    const badgeClass = App.getStatusBadgeClass(l.status);

    return `
      <div class="leave-card">
        <div class="leave-card__header">
          <div>
            <strong>${App.formatDate(l.startDate)}</strong> &ndash; <strong>${App.formatDate(l.endDate)}</strong>
            <span class="leave-card__days">(${l.days} day${l.days > 1 ? 's' : ''})</span>
          </div>
          <span class="badge ${badgeClass}">${statusLabel}</span>
        </div>
        <div class="leave-card__body">
          <p><strong>Leave Type:</strong> ${l.leaveType || 'N/A'}</p>
          <p><strong>Reason:</strong> ${l.reason}</p>
          ${l.reportingDate ? `<p><strong>Reporting Date:</strong> ${App.formatDate(l.reportingDate)}</p>` : ''}
          <p class="leave-card__applied">Applied on ${App.formatDate(l.appliedOn)}</p>
          ${renderApprovalSteps(l)}
          ${App.isRejected(l.status) && l.rejectionReason ? `
            <div class="rejection-reason-box">
              <strong>&#10060; Rejection Details</strong><br>
              <strong>Rejected By:</strong> ${l.rejectedBy || App.getStatusLabel(l.status)}<br>
              <strong>Reason:</strong> ${l.rejectionReason}
            </div>` : ''}
        </div>
      </div>`;
  }).join('');
}

/* ========== PENDING APPROVALS SECTION (Admin) ========== */
function initPendingApprovals(user) {
  renderPendingApprovals(user);
}

function renderPendingApprovals(user) {
  const wf = App.WORKFLOW[user.role];
  if (!wf) return;
  const leaves = App.getPendingForRole(user);
  leaves.sort((a, b) => new Date(b.appliedOn) - new Date(a.appliedOn));

  const container = document.getElementById('pendingList');
  if (!container) return;

  if (leaves.length === 0) {
    container.innerHTML = `<div class="empty-state"><span>&#9989;</span><p>No pending approvals. All caught up!</p></div>`;
    return;
  }

  container.innerHTML = `<div class="request-cards">${leaves.map(l => renderAdminCard(l, user, true)).join('')}</div>`;
}

/* ========== ALL REQUESTS SECTION (Admin) ========== */
function initAllRequests(user) {
  const filterEl = document.getElementById('adminFilterStatus');
  if (filterEl) filterEl.addEventListener('change', () => renderAllRequests(user));
  renderAllRequests(user);
}

function renderAllRequests(user) {
  const wf = App.WORKFLOW[user.role];
  if (!wf) return;
  const allLeaves = App.getFilteredLeaves(user);
  const filterEl = document.getElementById('adminFilterStatus');
  const filter = filterEl ? filterEl.value : 'all';
  let leaves;

  switch (filter) {
    case 'actionable': leaves = allLeaves.filter(l => l.status === wf.pending); break;
    case 'approved': leaves = allLeaves.filter(l => l.status === 'approved'); break;
    case 'rejected': leaves = allLeaves.filter(l => App.isRejected(l.status)); break;
    case 'in_progress': leaves = allLeaves.filter(l => App.isPending(l.status) && l.status !== wf.pending); break;
    default: leaves = allLeaves;
  }

  leaves.sort((a, b) => new Date(b.appliedOn) - new Date(a.appliedOn));

  const container = document.getElementById('allRequestsList');
  if (!container) return;

  if (leaves.length === 0) {
    container.innerHTML = `<div class="empty-state"><span>&#128203;</span><p>No leave requests found.</p></div>`;
    return;
  }

  container.innerHTML = `<div class="request-cards">${leaves.map(l => renderAdminCard(l, user, l.status === wf.pending)).join('')}</div>`;
}

/* ========== ADMIN LEAVE CARD ========== */
function renderAdminCard(l, user, isActionable) {
  const statusLabel = App.getStatusLabel(l.status);
  const badgeClass = App.getStatusBadgeClass(l.status);

  // Calculate attendance for this student
  const attPct = App.calculateAttendance(l.userId);
  const attCls = attPct >= 75 ? 'attendance--good' : 'attendance--low';
  const attIcon = attPct < 75 ? '&#128308; ' : '&#128994; ';

  return `
    <div class="request-card" id="request-${l.id}">
      <div class="request-card__info">
        <h3>${l.userName} &mdash; EN No: ${l.enNo || 'N/A'}</h3>
        <div class="request-card__meta">
          <strong>Roll No:</strong> ${l.rollNumber || 'N/A'} &nbsp; <strong>Dept:</strong> ${l.department || 'N/A'} &nbsp; <strong>Year:</strong> ${l.year || 'N/A'} &nbsp;
          <strong>Attendance:</strong> <span class="${attCls}">${attIcon}${attPct.toFixed(2)}%</span><br>
          <strong>Leave Type:</strong> ${l.leaveType || 'N/A'} &nbsp; <strong>Apply Type:</strong> ${formatApplyType(l.applyType)}<br>
          <strong>Dates:</strong> ${App.formatDate(l.startDate)} &ndash; ${App.formatDate(l.endDate)} (${l.days} day${l.days > 1 ? 's' : ''})
          ${l.reportingDate ? `<br><strong>Reporting Date:</strong> ${App.formatDate(l.reportingDate)}` : ''}<br>
          <strong>Reason:</strong> ${l.reason}<br>
          <strong>Applied:</strong> ${App.formatDate(l.appliedOn)}
          &nbsp; <span class="badge ${badgeClass}">${statusLabel}</span><br>
          <strong>Proof:</strong> ${l.proof
      ? `<a href="#" class="btn btn--outline btn--sm proof-btn" onclick="viewProof('${l.id}'); return false;">&#128206; View / Download</a>`
      : '<span style="opacity:0.5">No proof attached</span>'}
        </div>
        ${renderApprovalSteps(l)}
      </div>
      <div class="request-card__actions">
        ${isActionable ? `
          <button class="btn btn--success btn--sm" onclick="handleAction('${l.id}', 'approve')">&#9989; Approve</button>
          <button class="btn btn--danger btn--sm" onclick="handleAction('${l.id}', 'reject')">&#10060; Reject</button>
        ` : ''}
      </div>
    </div>`;
}

/* ========== GLOBAL ACTION HANDLERS ========== */
window.handleAction = async function (leaveId, action) {
  if (action === 'reject') {
    // Show the rejection reason modal instead of rejecting immediately
    _rejectLeaveId = leaveId;
    const modal = document.getElementById('rejectModal');
    const textarea = document.getElementById('rejectReasonInput');
    const errEl = document.getElementById('rejectReasonError');
    if (textarea) textarea.value = '';
    if (errEl) errEl.style.display = 'none';
    if (modal) modal.style.display = 'flex';
    return;
  }

  // Approve path — unchanged
  const user = App.getCurrentUser();
  if (!user) return;
  const updatedLeave = await App.processLeaveAction(leaveId, action, user);
  if (!updatedLeave) {
    App.showAlert('adminAlert', 'Failed to process this request.', 'error');
    return;
  }

  App.showAlert('adminAlert', 'Leave request approved successfully.', 'success');

  renderPendingApprovals(user);
  renderAllRequests(user);
};

window.viewProof = async function (leaveId) {
  const leaves = App.getLeaves();
  const leave = leaves.find(l => String(l.id) === String(leaveId));
  if (!leave || !leave.proof) return;

  const resp = await App.apiFetch(`/api/leaves/${leaveId}/proof`);
  if (!resp.ok) {
    const out = await resp.json().catch(() => ({}));
    App.showAlert('adminAlert', out.error || 'Unable to fetch proof.', 'error');
    return;
  }
  const blob = await resp.blob();
  const url = URL.createObjectURL(blob);
  window.open(url, '_blank');
  setTimeout(() => URL.revokeObjectURL(url), 30000);
};

/* ========== REJECTION REASON MODAL ========== */
function initRejectModal() {
  const modal = document.getElementById('rejectModal');
  const textarea = document.getElementById('rejectReasonInput');
  const errEl = document.getElementById('rejectReasonError');
  const cancelBtn = document.getElementById('rejectModalCancel');
  const confirmBtn = document.getElementById('rejectModalConfirm');

  if (!modal) return; // not present on non-dashboard pages

  function closeModal() {
    modal.style.display = 'none';
    _rejectLeaveId = null;
    if (textarea) textarea.value = '';
    if (errEl) errEl.style.display = 'none';
  }

  // Close on Cancel
  if (cancelBtn) cancelBtn.addEventListener('click', closeModal);

  // Close on overlay background click
  modal.addEventListener('click', (e) => {
    if (e.target === modal) closeModal();
  });

  // Confirm rejection
  if (confirmBtn) {
    confirmBtn.addEventListener('click', async () => {
      const reason = textarea ? textarea.value.trim() : '';
      if (!reason) {
        if (errEl) errEl.style.display = 'block';
        if (textarea) textarea.focus();
        return;
      }

      const user = App.getCurrentUser();
      if (!user || _rejectLeaveId === null) { closeModal(); return; }

      const updatedLeave = await App.processLeaveAction(_rejectLeaveId, 'reject', user, reason);
      if (!updatedLeave) {
        App.showAlert('adminAlert', 'Failed to process this request.', 'error');
        closeModal();
        return;
      }

      App.showAlert('adminAlert', 'Leave request rejected successfully.', 'success');
      closeModal();
      renderPendingApprovals(user);
      renderAllRequests(user);
    });
  }
}


function initProfile(user) {
  const card = document.getElementById('profileCard');
  if (!card) return;

  const isStudent = user.role === 'student';
  let fields;

  if (isStudent) {
    fields = [
      { label: 'Name', value: user.name || 'N/A' },
      { label: 'EN No.', value: user.enNo || 'N/A' },
      { label: 'Roll No.', value: user.rollNumber || 'N/A' },
      { label: 'Email', value: user.email || 'N/A' },
      { label: 'Mobile Number', value: user.mobile || 'N/A' },
      { label: 'Parent WhatsApp', value: user.parentWhatsapp ? `+${user.parentWhatsapp}` : 'N/A' },
      { label: 'Year', value: user.year || 'N/A' },
      { label: 'Department', value: user.department || 'N/A' },
      { label: 'Attendance %', value: user.attendance ? `${user.attendance}%` : 'N/A' },
    ];
  } else {
    fields = [
      { label: 'Name', value: user.name || 'N/A' },
      { label: 'Email', value: user.email || 'N/A' },
      { label: 'Role', value: App.ROLE_LABELS[user.role] || user.role },
      { label: 'Year', value: user.year || 'N/A' },
      { label: 'Department', value: user.department || 'N/A' },
    ];
    if (user.batch) fields.push({ label: 'Batch', value: user.batch });
  }

  const name = user.name || user.username || '';
  const parts = name.split(/[\s._-]+/).filter(Boolean);
  const initials = parts.length >= 2
    ? (parts[0][0] + parts[1][0]).toUpperCase()
    : name.substring(0, 2).toUpperCase();

  card.innerHTML = `
    <div class="profile-card__header">
      <div class="profile-card__avatar">${initials}</div>
      <div>
        <h2 class="profile-card__name">${user.name || 'User'}</h2>
        <span class="profile-card__role">${App.ROLE_LABELS[user.role] || user.role}</span>
      </div>
    </div>
    <div class="profile-card__details">
      ${fields.map(f => `
        <div class="profile-card__row">
          <span class="profile-card__label">${f.label}</span>
          <span class="profile-card__value">${f.value}</span>
        </div>
      `).join('')}
    </div>
  `;
}
