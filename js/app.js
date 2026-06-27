/* ===== Leave Application - Shared Utilities ===== */

const App = (() => {
  // ---- Storage Keys ----
  const KEYS = {
    USERS: 'leaveApp_users',
    CURRENT_USER: 'leaveApp_currentUser',
    LEAVES: 'leaveApp_leaves',
    TOKEN: 'leaveApp_token',
    SCHEMA_VERSION: 'leaveApp_schemaVersion',
  };
  const CURRENT_SCHEMA_VERSION = 5;

  // ---- Role Config ----
  const ADMIN_ROLES = ['tg', 'cc', 'hod'];
  const STUDENT_ROLES = ['student'];
  const ROLE_LABELS = {
    student: 'Student',
    tg: 'Teacher Guardian',
    cc: 'Class Coordinator',
    hod: 'HOD',
  };

  // ---- Workflow Status Config ----
  const STATUS = {
    PENDING_TG: 'pending_tg',
    PENDING_CC: 'pending_cc',
    PENDING_HOD: 'pending_hod',
    APPROVED: 'approved',
    REJECTED_TG: 'rejected_tg',
    REJECTED_CC: 'rejected_cc',
    REJECTED_HOD: 'rejected_hod',
  };

  const STATUS_LABELS = {
    pending_tg: 'Pending - TG Approval',
    pending_cc: 'Pending - CC Approval',
    pending_hod: 'Pending - HOD Approval',
    approved: 'Approved',
    rejected_tg: 'Rejected by TG',
    rejected_cc: 'Rejected by CC',
    rejected_hod: 'Rejected by HOD',
    pending: 'Pending',
    rejected: 'Rejected',
  };

  const WORKFLOW = {
    tg: { pending: STATUS.PENDING_TG, approved: STATUS.PENDING_CC, rejected: STATUS.REJECTED_TG },
    cc: { pending: STATUS.PENDING_CC, approved: STATUS.PENDING_HOD, rejected: STATUS.REJECTED_CC },
    hod: { pending: STATUS.PENDING_HOD, approved: STATUS.APPROVED, rejected: STATUS.REJECTED_HOD },
  };

  // ---- Academic Options ----
  const YEARS = ['1st Year', '2nd Year', '3rd Year', '4th Year'];
  const BATCHES = ['Batch 1', 'Batch 2', 'Batch 3', 'Batch 4'];
  const DEPARTMENTS = ['CSE', 'ENTC', 'MECH', 'CIVIL', 'ELECTRICAL'];
  const LEAVE_TYPES = ['Medical Leave', 'Personal Leave', 'Family Emergency', 'Function / Event', 'On Duty '];

  // ---- Initialization ----
  function init() {
    const storedVersion = parseInt(localStorage.getItem(KEYS.SCHEMA_VERSION) || '0', 10);
    if (storedVersion < CURRENT_SCHEMA_VERSION) {
      localStorage.removeItem(KEYS.USERS);
      localStorage.removeItem(KEYS.LEAVES);
      localStorage.removeItem(KEYS.CURRENT_USER);
      localStorage.removeItem(KEYS.TOKEN);
      localStorage.setItem(KEYS.SCHEMA_VERSION, String(CURRENT_SCHEMA_VERSION));
    }
  }

  function getToken() {
    return localStorage.getItem(KEYS.TOKEN) || '';
  }

  function setSession(token, user) {
    localStorage.setItem(KEYS.TOKEN, token);
    localStorage.setItem(KEYS.CURRENT_USER, JSON.stringify(user));
  }

  function clearSession() {
    localStorage.removeItem(KEYS.TOKEN);
    localStorage.removeItem(KEYS.CURRENT_USER);
    localStorage.removeItem(KEYS.LEAVES);
    localStorage.removeItem(KEYS.USERS);
  }

  async function apiFetch(url, options = {}) {
    const headers = options.headers ? { ...options.headers } : {};
    const token = getToken();
    if (token) headers.Authorization = `Bearer ${token}`;
    return fetch(url, { ...options, headers });
  }

  function mapUserFromApi(role, apiUser) {
    if (!apiUser) return null;
    if (role === 'student') {
      return {
        id: apiUser._id,
        role: 'student',
        name: apiUser.name,
        username: apiUser.username,
        enNo: apiUser.en_no,
        rollNumber: apiUser.roll_no,
        email: apiUser.email,
        mobile: apiUser.mobile_no,
        parentWhatsapp: apiUser.parent_whatsapp_number,
        year: apiUser.year,
        department: apiUser.department,
        batch: apiUser.batch,
      };
    }
    if (role === 'tg') {
      return {
        id: apiUser._id,
        role: 'tg',
        name: apiUser.name,
        email: apiUser.email,
        mobile: apiUser.mobile_number || '',
        year: apiUser.year,
        batch: apiUser.batch,
        department: apiUser.department,
      };
    }
    if (role === 'cc') {
      return {
        id: apiUser._id,
        role: 'cc',
        name: apiUser.name,
        email: apiUser.email,
        mobile: apiUser.mobile_number || '',
        year: apiUser.year,
        department: apiUser.department,
      };
    }
    if (role === 'hod') {
      return {
        id: apiUser._id,
        role: 'hod',
        name: apiUser.name,
        email: apiUser.email,
        mobile: apiUser.mobile_number || '',
        department: apiUser.department,
      };
    }
    if (role === 'admin') {
      return {
        id: apiUser._id,
        role: 'admin',
        name: apiUser.name,
        username: apiUser.username,
        email: apiUser.email || '',
        mobile: apiUser.mobile_number || '',
        department: apiUser.department || '',
      };
    }
    return { id: apiUser._id, role, name: apiUser.name };
  }

  function mapLeaveFromApi(apiLeave) {
    const state = (() => {
      if (apiLeave.teacher_guardian_status === 'rejected') return STATUS.REJECTED_TG;
      if (apiLeave.coordinator_status === 'rejected') return STATUS.REJECTED_CC;
      if (apiLeave.hod_status === 'rejected') return STATUS.REJECTED_HOD;
      if (apiLeave.hod_status === 'approved') return STATUS.APPROVED;
      if (apiLeave.coordinator_status === 'approved') return STATUS.PENDING_HOD;
      if (apiLeave.teacher_guardian_status === 'approved') return STATUS.PENDING_CC;
      return STATUS.PENDING_TG;
    })();

    const toDateOnly = (d) => (d ? new Date(d).toISOString().split('T')[0] : '');

    const leaveType = apiLeave.leave_type || '';
    const applyType = leaveType === 'Post Leave' ? 'post' : 'pre';

    return {
      id: apiLeave._id,
      userId: apiLeave.student_id,
      userName: apiLeave.student_name || '',
      rollNumber: apiLeave.roll_no || '',
      enNo: apiLeave.en_no || '',
      leaveType: apiLeave.leave_type || '',
      applyType,
      startDate: toDateOnly(apiLeave.from_date),
      endDate: toDateOnly(apiLeave.to_date),
      reportingDate: toDateOnly(apiLeave.reporting_date),
      days: apiLeave.number_of_days,
      reason: apiLeave.reason,
      proof: apiLeave.proof_file,
      proofName: (apiLeave.proof_file || '').split('/').pop(),
      status: state,
      appliedOn: toDateOnly(apiLeave.created_at),
      year: apiLeave.student_year || '',
      batch: apiLeave.student_batch || '',
      department: apiLeave.student_department || '',
      approvalTimeline: (apiLeave.approval_timeline || []).map(t => ({
        role: t.role,
        action: t.action,
        by: t.by,
        at: t.at,
      })),
      rejectionReason: apiLeave.rejection_reason || '',
      rejectedBy: apiLeave.rejected_by || '',
    };
  }

  // ---- Auth (API) ----
  async function login(credential, password, role) {
    const resp = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role, credential, password }),
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) return { error: data.error || 'Login failed' };
    const user = mapUserFromApi(role, data.user);
    setSession(data.token, user);
    return { success: true, user };
  }

  async function register(data) {
    const role = data.role;
    const payload = { role, password: data.password };

    if (role === 'student') {
      payload.name = data.name;
      payload.username = data.username;
      payload.en_no = data.enNo;
      payload.roll_no = data.rollNumber;
      payload.email = data.email;
      payload.mobile_no = data.mobile;
      payload.parent_whatsapp_number = data.parentWhatsapp;
      payload.year = data.year;
      payload.batch = data.batch;
      payload.department = data.department;
    } else {
      payload.name = data.name;
      payload.email = data.email;
      payload.year = data.year || '';
      payload.batch = data.batch || '';
      payload.department = data.department;
      payload.mobile_number = data.mobile || '';
    }

    const resp = await fetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const out = await resp.json().catch(() => ({}));
    if (!resp.ok) return { error: out.error || 'Registration failed' };
    return { success: true };
  }

  function logout() {
    clearSession();
    window.location.href = 'index.html';
  }

  function getCurrentUser() {
    const data = localStorage.getItem(KEYS.CURRENT_USER);
    return data ? JSON.parse(data) : null;
  }

  function updateCurrentUser(updates) {
    const user = getCurrentUser();
    if (!user) return null;
    const updated = { ...user, ...updates };
    localStorage.setItem(KEYS.CURRENT_USER, JSON.stringify(updated));
    const users = getUsers();
    const idx = users.findIndex(u => u.id === user.id);
    if (idx !== -1) {
      Object.assign(users[idx], updates);
      saveUsers(users);
    }
    return updated;
  }

  function requireAuth(allowedRoles) {
    const user = getCurrentUser();
    if (!user) { window.location.href = 'index.html'; return null; }
    if (allowedRoles) {
      const expanded = [];
      allowedRoles.forEach(r => {
        if (r === 'employee') expanded.push(...STUDENT_ROLES);
        else if (r === 'approver') expanded.push(...ADMIN_ROLES);
        else expanded.push(r);
      });
      if (!expanded.includes(user.role)) { window.location.href = 'dashboard.html'; return null; }
    }
    return user;
  }

  // ---- Users (cache only) ----
  function getUsers() { return JSON.parse(localStorage.getItem(KEYS.USERS) || '[]'); }
  function saveUsers(users) { localStorage.setItem(KEYS.USERS, JSON.stringify(users)); }

  // ---- Leaves ----
  function getLeaves() { return JSON.parse(localStorage.getItem(KEYS.LEAVES) || '[]'); }
  function saveLeaves(leaves) { localStorage.setItem(KEYS.LEAVES, JSON.stringify(leaves)); }

  async function refreshLeavesForCurrentUser() {
    const user = getCurrentUser();
    if (!user) return [];

    let resp;
    if (user.role === 'student') {
      resp = await apiFetch('/api/leaves/my');
      const data = await resp.json().catch(() => ({}));
      const mapped = (data.leaves || []).map(mapLeaveFromApi);
      saveLeaves(mapped);
      return mapped;
    }

    if (ADMIN_ROLES.includes(user.role)) {
      resp = await apiFetch('/api/leaves/all');
      const data = await resp.json().catch(() => ({}));
      const mapped = (data.leaves || []).map(mapLeaveFromApi);
      saveLeaves(mapped);
      return mapped;
    }

    if (user.role === 'admin') {
      resp = await apiFetch('/api/leaves/approved');
      const data = await resp.json().catch(() => ({}));
      const mapped = (data.leaves || []).map(mapLeaveFromApi);
      saveLeaves(mapped);
      return mapped;
    }

    return [];
  }

  async function processLeaveAction(leaveId, action, approver, rejectionReason) {
    const resp = await apiFetch(`/api/leaves/${leaveId}/action`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, rejection_reason: rejectionReason || '' }),
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) return null;

    const updated = mapLeaveFromApi(data.leave);
    const leaves = getLeaves();
    const idx = leaves.findIndex(l => String(l.id) === String(leaveId));
    if (idx !== -1) leaves[idx] = updated;
    else leaves.unshift(updated);
    saveLeaves(leaves);
    return updated;
  }

  function updateLeaveStatus(leaveId, status) {
    const leaves = getLeaves();
    const index = leaves.findIndex(l => l.id === leaveId);
    if (index !== -1) { leaves[index].status = status; saveLeaves(leaves); return true; }
    return false;
  }

  function getUserLeaves(userId) { return getLeaves().filter(l => String(l.userId) === String(userId)); }

  function getFilteredLeaves(user) {
    const leaves = getLeaves();
    if (user.role === 'tg') return leaves.filter(l => l.year === user.year && l.batch === user.batch && l.department === user.department);
    if (user.role === 'cc') return leaves.filter(l => l.year === user.year && l.department === user.department);
    if (user.role === 'hod') return leaves.filter(l => l.department === user.department);
    return leaves;
  }

  function getPendingForRole(user) {
    const wf = WORKFLOW[user.role];
    if (!wf) return [];
    return getFilteredLeaves(user).filter(l => l.status === wf.pending);
  }

  // ---- Status Helpers ----
  function getStatusLabel(s) { return STATUS_LABELS[s] || s; }
  function getStatusBadgeClass(s) {
    if (s === 'approved') return 'badge--approved';
    if (s.startsWith('rejected')) return 'badge--rejected';
    return 'badge--pending';
  }
  function isPending(s) { return s === 'pending_tg' || s === 'pending_cc' || s === 'pending_hod' || s === 'pending'; }
  function isRejected(s) { return s.startsWith('rejected'); }

  // ---- Helpers ----
  function calcDays(start, end) {
    const diff = Math.ceil((new Date(end) - new Date(start)) / (1000 * 60 * 60 * 24)) + 1;
    return diff > 0 ? diff : 0;
  }

  // ---- Attendance Calculation ----
  // Formula: ((totalWorkingDays - approvedLeaveDays) / totalWorkingDays) * 100
  const TOTAL_WORKING_DAYS = 100;
  function calculateAttendance(userId) {
    const leaves = getLeaves().filter(l => l.userId === userId && l.status === 'approved');
    const leaveDays = leaves.reduce((sum, l) => sum + (l.days || 0), 0);
    const pct = ((TOTAL_WORKING_DAYS - leaveDays) / TOTAL_WORKING_DAYS) * 100;
    return Math.max(0, parseFloat(pct.toFixed(2)));
  }

  function formatDate(dateStr) {
    return new Date(dateStr).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
  }

  function formatDateTime(isoStr) {
    const d = new Date(isoStr);
    return d.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' }) +
      ' ' + d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
  }

  function showAlert(elementId, message, type) {
    const el = document.getElementById(elementId);
    if (!el) return;
    el.textContent = message;
    el.className = `alert alert--${type} show`;
    setTimeout(() => el.classList.remove('show'), 4000);
  }

  function renderNavbar() {
    const user = getCurrentUser();
    if (!user) return;
    const nav = document.getElementById('navbar');
    if (!nav) return;
    nav.innerHTML = `
      <a class="navbar__brand" href="dashboard.html"><span>&#128197;</span> LeaveEase</a>
      <div class="navbar__greeting">Welcome, ${user.name || user.username || 'Student'}</div>
      <div class="navbar__user"></div>
    `;
  }

  init();

  return {
    login, register, logout, getCurrentUser, updateCurrentUser, requireAuth,
    getUsers, getLeaves, updateLeaveStatus, processLeaveAction,
    getUserLeaves, getFilteredLeaves, getPendingForRole,
    getStatusLabel, getStatusBadgeClass, isPending, isRejected,
    calcDays, formatDate, formatDateTime, showAlert, renderNavbar,
    calculateAttendance,
    refreshLeavesForCurrentUser,
    apiFetch,
    getToken,
    STATUS, STATUS_LABELS, WORKFLOW, ROLE_LABELS, ADMIN_ROLES,
    YEARS, BATCHES, DEPARTMENTS, LEAVE_TYPES,
  };
})();
