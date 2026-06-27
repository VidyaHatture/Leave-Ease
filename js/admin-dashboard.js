/* ===== Admin Dashboard - LeaveEase ===== */

document.addEventListener('DOMContentLoaded', async () => {
  const admin = App.getCurrentUser();
  if (!admin || admin.role !== 'admin') {
    window.location.href = 'admin_login.html';
    return;
  }

  document.getElementById('adminName').textContent = 'Welcome, ' + admin.name;

  // Logout
  document.getElementById('logoutBtn').addEventListener('click', () => {
    localStorage.removeItem('leaveApp_currentUser');
    localStorage.removeItem('leaveApp_token');
    localStorage.removeItem('leaveApp_leaves');
    localStorage.removeItem('leaveApp_users');
    window.location.href = 'admin_login.html';
  });

  // Load latest approved leaves + students list from MongoDB
  await App.refreshLeavesForCurrentUser();
  const sResp = await App.apiFetch('/api/auth/admin/students');
  const sOut = await sResp.json().catch(() => ({}));
  const students = (sOut.students || []).map(s => ({
    id: s._id,
    role: 'student',
    name: s.name,
    username: s.username,
    enNo: s.en_no,
    rollNumber: s.roll_no,
    email: s.email,
    mobile: s.mobile_no,
    parentWhatsapp: s.parent_whatsapp_number,
    year: s.year,
    batch: s.batch,
    department: s.department,
  }));
  localStorage.setItem('leaveApp_users', JSON.stringify(students));

  initSidebar();
  renderDashboardTable();
  initAttendanceModule();
  initStudentLeaveReport();
  initYearwiseReport();
  initSidebarToggle();
});

function isFullyApproved(leave) {
  if (leave.status !== 'approved') return false;
  const timeline = leave.approvalTimeline || [];
  const tgApproved = timeline.some(e => e.role === 'tg' && (e.action === 'approved' || e.action === 'approve'));
  const ccApproved = timeline.some(e => e.role === 'cc' && (e.action === 'approved' || e.action === 'approve'));
  const hodApproved = timeline.some(e => e.role === 'hod' && (e.action === 'approved' || e.action === 'approve'));
  return tgApproved && ccApproved && hodApproved;
}

function initSidebar() {
  const links = document.querySelectorAll('.sidebar__link');
  const sections = document.querySelectorAll('.content-section');

  links.forEach(link => {
    link.addEventListener('click', () => {
      const target = link.dataset.section;
      links.forEach(l => l.classList.remove('active'));
      link.classList.add('active');
      sections.forEach(s => s.classList.remove('active'));
      const targetSection = document.getElementById(`section-${target}`);
      if (targetSection) targetSection.classList.add('active');
      document.getElementById('sidebar')?.classList.remove('open');

      if (target === 'dashboard') renderDashboardTable();
      // Yearwise report renders only when user clicks "Generate Report"
    });
  });
}

function initSidebarToggle() {
  const toggle = document.getElementById('sidebarToggle');
  const sidebar = document.getElementById('sidebar');
  if (toggle && sidebar) {
    toggle.addEventListener('click', () => sidebar.classList.toggle('open'));
    document.addEventListener('click', (e) => {
      if (!sidebar.contains(e.target) && e.target !== toggle) sidebar.classList.remove('open');
    });
  }
}

/* ========== DASHBOARD SECTION ========== */
function renderDashboardTable() {
  const container = document.getElementById('leaveTableContainer');
  if (!container) return;

  const leaves = App.getLeaves().filter(isFullyApproved);
  const users = App.getUsers();

  if (leaves.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <span>&#128196;</span>
        <p>No leave requests are fully approved by HOD yet.</p>
      </div>`;
    return;
  }

  leaves.sort((a, b) => new Date(b.appliedOn) - new Date(a.appliedOn));

  let rows = '';
  leaves.forEach((leave, idx) => {
    const student = users.find(u => u.id === leave.userId) || {};
    const days = leave.days || App.calcDays(leave.startDate, leave.endDate);
    rows += `<tr>
      <td>${idx + 1}</td>
      <td>${leave.userName || student.name || '-'}</td>
      <td>${leave.rollNumber || student.rollNumber || '-'}</td>
      <td>${leave.department || student.department || '-'}</td>
      <td>${leave.year || '-'}</td>
      <td>${App.formatDate(leave.startDate)}</td>
      <td>${App.formatDate(leave.endDate)}</td>
      <td>${days}</td>
      <td>${leave.reason || '-'}</td>
      <td><span class="badge badge--approved">HOD Approved</span></td>
    </tr>`;
  });

  container.innerHTML = `
    <div class="table-wrapper">
      <table class="table">
        <thead>
          <tr>
            <th>Sr No</th>
            <th>Student Name</th>
            <th>Roll Number</th>
            <th>Department</th>
            <th>Year</th>
            <th>Leave From Date</th>
            <th>Leave To Date</th>
            <th>Total Leave Days</th>
            <th>Reason</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
    </div>`;
}

/* ========== ATTENDANCE FILTER + RESULTS (Admin Dashboard) ========== */
let _attendanceReport = null;

function initAttendanceModule() {
  const submitBtn = document.getElementById('attSubmitBtn');
  const pdfBtn = document.getElementById('attPdfBtn');
  if (submitBtn) submitBtn.addEventListener('click', (e) => {
    e.preventDefault();
    generateAttendanceResults();
  });
  if (pdfBtn) pdfBtn.addEventListener('click', downloadAttendancePdf);
}

function showAttendanceAlert(message, type) {
  const el = document.getElementById('attendanceAlert');
  if (!el) return;
  el.textContent = message;
  el.className = `alert alert--${type} show`;
}

function clearAttendanceAlert() {
  const el = document.getElementById('attendanceAlert');
  if (!el) return;
  el.className = 'alert';
  el.textContent = '';
}

function normalizeDeptFilter(deptVal) {
  if (deptVal === 'EE') return ['EE', 'ELECTRICAL'];
  return deptVal ? [deptVal] : [];
}

function findAbsentLeaveForStudent(student, leaves, selectedDate) {
  // Absent only if selected date overlaps leave range AND fully approved by TG/CC/HOD
  const matches = leaves.filter(l => {
    const sameStudent = (l.userId && l.userId === student.id) ||
      ((l.rollNumber || '').toLowerCase() === (student.rollNumber || '').toLowerCase());
    if (!sameStudent) return false;
    if (!isFullyApproved(l)) return false;
    const start = l.startDate;
    const end = l.endDate;
    return selectedDate >= start && selectedDate <= end;
  });
  if (matches.length === 0) return null;
  matches.sort((a, b) => a.startDate.localeCompare(b.startDate));
  return matches[0];
}

function generateAttendanceResults() {
  const deptVal = document.getElementById('attDepartment')?.value || '';
  const yearVal = document.getElementById('attYear')?.value || '';
  const selectedDate = document.getElementById('attDate')?.value || '';

  if (!deptVal || !yearVal || !selectedDate) {
    showAttendanceAlert('Please select Department, Year, and Date.', 'error');
    hideAttendanceResults();
    return;
  }

  const deptOptions = normalizeDeptFilter(deptVal);
  const users = App.getUsers();
  const leaves = App.getLeaves();

  const students = users
    .filter(u => u.role === 'student')
    .filter(u => deptOptions.includes(u.department || ''))
    .filter(u => u.year === yearVal);

  if (students.length === 0) {
    clearAttendanceAlert();
    showAttendanceAlert('No students found for the selected Department and Year.', 'error');
    hideAttendanceResults();
    return;
  }

  const absent = [];

  students.forEach(s => {
    const leave = findAbsentLeaveForStudent(s, leaves, selectedDate);
    if (leave) absent.push({ student: s, leave });
  });

  _attendanceReport = {
    department: deptVal,
    year: yearVal,
    selectedDate,
    generatedDate: new Date().toISOString(),
    absentStudents: absent,
  };

  clearAttendanceAlert();
  renderAttendanceSummary(_attendanceReport);
  renderAbsentStudentsTable(_attendanceReport.absentStudents);
  showAttendanceResults();
}

function showAttendanceResults() {
  const card = document.getElementById('attendanceResultsCard');
  const pdfBtn = document.getElementById('attPdfBtn');
  if (card) card.style.display = 'block';
  if (pdfBtn) pdfBtn.style.display = (_attendanceReport && (_attendanceReport.absentStudents || []).length > 0) ? 'inline-flex' : 'none';
}

function hideAttendanceResults() {
  const card = document.getElementById('attendanceResultsCard');
  const pdfBtn = document.getElementById('attPdfBtn');
  if (card) card.style.display = 'none';
  if (pdfBtn) pdfBtn.style.display = 'none';
  _attendanceReport = null;
}

function renderAttendanceSummary(report) {
  const el = document.getElementById('attendanceSummaryCards');
  if (!el) return;
  el.innerHTML = `
    <div class="stat-card">
      <div class="stat-card__icon stat-card__icon--primary">&#128736;</div>
      <div class="stat-card__info">
        <h3>${report.department}</h3>
        <p>Department</p>
      </div>
    </div>
    <div class="stat-card">
      <div class="stat-card__icon stat-card__icon--primary">&#127891;</div>
      <div class="stat-card__info">
        <h3>${report.year}</h3>
        <p>Year</p>
      </div>
    </div>
    <div class="stat-card">
      <div class="stat-card__icon stat-card__icon--warning">&#128197;</div>
      <div class="stat-card__info">
        <h3>${App.formatDate(report.selectedDate)}</h3>
        <p>Selected Date</p>
      </div>
    </div>
    <div class="stat-card">
      <div class="stat-card__icon stat-card__icon--danger">&#128308;</div>
      <div class="stat-card__info">
        <h3>${(report.absentStudents || []).length}</h3>
        <p>Total Absent Students</p>
      </div>
    </div>
  `;
}

function renderAbsentStudentsTable(items) {
  const container = document.getElementById('absentStudentsContainer');
  if (!container) return;

  if (!items || items.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <span>&#9989;</span>
        <p>No absent students found for the selected filters.</p>
      </div>`;
    return;
  }

  const rows = items
    .slice()
    .sort((a, b) => (a.student.name || '').localeCompare(b.student.name || ''))
    .map((x, i) => `
      <tr>
        <td>${i + 1}</td>
        <td>${x.student.name || 'N/A'}</td>
        <td>${x.student.rollNumber || 'N/A'}</td>
        <td>${x.student.department || 'N/A'}</td>
        <td>${x.student.year || 'N/A'}</td>
        <td>${App.formatDate(x.leave.startDate)}</td>
        <td>${App.formatDate(x.leave.endDate)}</td>
        <td>${x.leave.reason || 'N/A'}</td>
        <td><span class="badge badge--absent">Absent</span></td>
      </tr>
    `).join('');

  container.innerHTML = `
    <div class="table-wrapper">
      <table class="table" id="absentStudentsTable">
        <thead>
          <tr>
            <th>Sr No</th>
            <th>Student Name</th>
            <th>Roll Number</th>
            <th>Department</th>
            <th>Year</th>
            <th>Leave From Date</th>
            <th>Leave To Date</th>
            <th>Reason</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
  `;
}

function downloadAttendancePdf() {
  if (!_attendanceReport) return;

  const report = _attendanceReport;
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF();
  let y = 18;

  doc.setFontSize(18);
  doc.text('Approved Absent Students Report', 14, y);
  y += 10;

  doc.setFontSize(10);
  doc.text(`Department: ${report.department}`, 14, y); y += 6;
  doc.text(`Year: ${report.year}`, 14, y); y += 6;
  doc.text(`Selected Date: ${App.formatDate(report.selectedDate)}`, 14, y); y += 6;
  doc.text(`Generated Date: ${new Date(report.generatedDate).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })}`, 14, y); y += 8;
  doc.text(`Total Absent Students: ${(report.absentStudents || []).length}`, 14, y);
  y += 12;

  y = pdfAddSectionTitle(doc, 'Absent Students (TG + CC + HOD Approved)', y);
  y = pdfAddAbsentTable(doc, report.absentStudents, y);

  doc.save('Approved_Absent_Students_Report.pdf');
}

function pdfAddSectionTitle(doc, title, y) {
  if (y > 270) { doc.addPage(); return 18; }
  doc.setFont(undefined, 'bold');
  doc.setFontSize(12);
  doc.text(title, 14, y);
  doc.setFont(undefined, 'normal');
  return y + 8;
}

function pdfEnsureSpace(doc, y, needed) {
  if (y + needed <= 280) return y;
  doc.addPage();
  return 18;
}

function pdfAddAbsentTable(doc, items, yStart) {
  let y = yStart;
  doc.setFontSize(8);
  const cols = [
    { x: 14, label: 'Sr' },
    { x: 24, label: 'Name' },
    { x: 62, label: 'Roll No' },
    { x: 88, label: 'Dept' },
    { x: 104, label: 'Year' },
    { x: 128, label: 'From' },
    { x: 150, label: 'To' },
    { x: 172, label: 'Reason' },
    { x: 196, label: 'Status' },
  ];

  y = pdfEnsureSpace(doc, y, 10);
  doc.setFont(undefined, 'bold');
  cols.forEach(c => doc.text(c.label, c.x, y));
  doc.setFont(undefined, 'normal');
  y += 6;

  const list = (items || []).slice().sort((a, b) => (a.student?.name || '').localeCompare(b.student?.name || ''));
  if (list.length === 0) {
    y = pdfEnsureSpace(doc, y, 6);
    doc.text('No absent students found.', 14, y);
    return y + 6;
  }

  list.forEach((x, idx) => {
    y = pdfEnsureSpace(doc, y, 6);
    doc.text(String(idx + 1), 14, y);
    doc.text((x.student?.name || 'N/A').substring(0, 16), 24, y);
    doc.text((x.student?.rollNumber || 'N/A').substring(0, 12), 62, y);
    doc.text((x.student?.department || 'N/A').substring(0, 8), 88, y);
    doc.text((x.student?.year || 'N/A').substring(0, 12), 104, y);
    doc.text(App.formatDate(x.leave?.startDate), 128, y);
    doc.text(App.formatDate(x.leave?.endDate), 150, y);
    doc.text((x.leave?.reason || 'N/A').substring(0, 18), 172, y);
    doc.text('Absent', 196, y);
    y += 5;
  });
  return y;
}

/* ========== STUDENT LEAVE REPORT ========== */
let _slrLeaves = [];
let _slrReportMeta = null;

function initStudentLeaveReport() {
  const genBtn = document.getElementById('slrGenerateBtn');
  const clearBtn = document.getElementById('slrClearBtn');
  const pdfBtn = document.getElementById('slrPdfBtn');

  if (genBtn) genBtn.addEventListener('click', generateStudentLeaveReport);
  if (clearBtn) clearBtn.addEventListener('click', clearStudentLeaveReport);
  if (pdfBtn) pdfBtn.addEventListener('click', downloadStudentLeaveReportPdf);
}

function getDeptFilterValue() {
  const val = document.getElementById('slrDepartment')?.value || '';
  if (val === 'EE') return ['EE', 'ELECTRICAL'];
  return val ? [val] : [];
}

function generateStudentLeaveReport() {
  const deptVal = document.getElementById('slrDepartment')?.value || '';
  const yearVal = document.getElementById('slrYear')?.value || '';
  const studentName = (document.getElementById('slrStudentName')?.value || '').trim().toLowerCase();
  const rollNo = (document.getElementById('slrRollNo')?.value || '').trim().toLowerCase();
  const fromDate = document.getElementById('slrFromDate')?.value || '';
  const toDate = document.getElementById('slrToDate')?.value || '';

  if (!studentName && !rollNo && !deptVal && !yearVal && !fromDate && !toDate) {
    showSlrAlert('Please fill at least one filter field.', 'error');
    return;
  }
  if (fromDate && toDate && fromDate > toDate) {
    showSlrAlert('From Date cannot be after To Date.', 'error');
    return;
  }

  let leaves = App.getLeaves();
  const users = App.getUsers();

  if (deptVal) {
    const depts = getDeptFilterValue();
    leaves = leaves.filter(l => depts.includes(l.department || ''));
  }
  if (yearVal) {
    leaves = leaves.filter(l => l.year === yearVal);
  }
  if (studentName) {
    leaves = leaves.filter(l => (l.userName || '').toLowerCase().includes(studentName));
  }
  if (rollNo) {
    leaves = leaves.filter(l => (l.rollNumber || '').toLowerCase().includes(rollNo));
  }
  if (fromDate) leaves = leaves.filter(l => l.startDate >= fromDate);
  if (toDate) leaves = leaves.filter(l => l.endDate <= toDate);

  if (leaves.length === 0) {
    clearSlrAlert();
    renderSlrTable([]);
    hideSlrExtras();
    return;
  }

  leaves.sort((a, b) => {
    const nc = (a.userName || '').localeCompare(b.userName || '');
    return nc !== 0 ? nc : a.startDate.localeCompare(b.startDate);
  });

  const reportFrom = fromDate || leaves.reduce((min, l) => l.startDate < min ? l.startDate : min, leaves[0].startDate);
  const reportTo = toDate || leaves.reduce((max, l) => l.endDate > max ? l.endDate : max, leaves[0].endDate);

  const uniqueUsers = new Set(leaves.map(l => l.userId));
  const isSingleStudent = uniqueUsers.size === 1;

  _slrLeaves = leaves;
  _slrReportMeta = {
    studentName: isSingleStudent ? (leaves[0]?.userName || '') : 'Multiple Students',
    rollNumber: isSingleStudent ? (leaves[0]?.rollNumber || '') : '-',
    department: isSingleStudent ? (leaves[0]?.department || '') : (deptVal || 'All'),
    year: isSingleStudent ? (leaves[0]?.year || '') : (yearVal || 'All'),
    fromDate: reportFrom,
    toDate: reportTo,
  };

  clearSlrAlert();
  renderSlrTable(leaves);
  renderSlrSummaryCards(leaves, reportFrom, reportTo);
  renderSlrCalendar(leaves, reportFrom, reportTo);
  document.getElementById('slrPdfBtn').style.display = 'inline-flex';
}

function countWorkingDays(fromStr, toStr) {
  const from = new Date(fromStr);
  const to = new Date(toStr);
  let count = 0;
  const d = new Date(from);
  while (d <= to) {
    const day = d.getDay();
    if (day !== 0 && day !== 6) count++;
    d.setDate(d.getDate() + 1);
  }
  return count;
}

function renderSlrSummaryCards(leaves, fromDate, toDate) {
  const totalLeaveDays = leaves.reduce((sum, l) => sum + (l.days || App.calcDays(l.startDate, l.endDate)), 0);
  const totalWorkingDays = countWorkingDays(fromDate, toDate);
  const attendancePct = totalWorkingDays > 0
    ? (((totalWorkingDays - totalLeaveDays) / totalWorkingDays) * 100).toFixed(2)
    : '0.00';

  const cardsEl = document.getElementById('slrSummaryCards');
  if (!cardsEl) return;
  cardsEl.style.display = 'grid';
  cardsEl.innerHTML = `
    <div class="stat-card">
      <div class="stat-card__icon stat-card__icon--primary">&#128197;</div>
      <div class="stat-card__info">
        <h3>${totalLeaveDays}</h3>
        <p>Total Leave Days</p>
      </div>
    </div>
    <div class="stat-card">
      <div class="stat-card__icon stat-card__icon--success">&#128197;</div>
      <div class="stat-card__info">
        <h3>${totalWorkingDays}</h3>
        <p>Total Working Days</p>
      </div>
    </div>
    <div class="stat-card">
      <div class="stat-card__icon stat-card__icon--warning">&#128200;</div>
      <div class="stat-card__info">
        <h3>${attendancePct}%</h3>
        <p>Attendance Percentage</p>
      </div>
    </div>
  `;
}

function renderSlrTable(leaves) {
  const container = document.getElementById('slrResultContainer');
  if (!container) return;

  if (!leaves || leaves.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <span>&#128196;</span>
        <p>No leave records found for the selected filters.</p>
      </div>`;
    return;
  }

  container.innerHTML = `
    <div class="table-wrapper">
      <table class="table" id="slrTable">
        <thead>
          <tr>
            <th>Sr No</th>
            <th>Student Name</th>
            <th>Roll Number</th>
            <th>Department</th>
            <th>Year</th>
            <th>Leave From Date</th>
            <th>Leave To Date</th>
            <th>Total Leave Days</th>
            <th>Reason</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          ${leaves.map((l, i) => {
            const days = l.days || App.calcDays(l.startDate, l.endDate);
            const statusLabel = l.status === 'approved' ? 'Approved' : App.getStatusLabel(l.status);
            const badgeClass = App.getStatusBadgeClass(l.status);
            return `
              <tr>
                <td>${i + 1}</td>
                <td>${l.userName || 'N/A'}</td>
                <td>${l.rollNumber || 'N/A'}</td>
                <td>${l.department || 'N/A'}</td>
                <td>${l.year || 'N/A'}</td>
                <td>${App.formatDate(l.startDate)}</td>
                <td>${App.formatDate(l.endDate)}</td>
                <td>${days}</td>
                <td>${l.reason || 'N/A'}</td>
                <td><span class="badge ${badgeClass}">${statusLabel}</span></td>
              </tr>`;
          }).join('')}
        </tbody>
      </table>
    </div>`;
}

function renderSlrCalendar(leaves, fromDate, toDate) {
  const container = document.getElementById('slrCalendarContainer');
  const card = document.getElementById('slrCalendarCard');
  if (!container || !card) return;

  const leaveDates = new Set();
  leaves.forEach(l => {
    const start = new Date(l.startDate);
    const end = new Date(l.endDate);
    const d = new Date(start);
    while (d <= end) {
      leaveDates.add(d.toISOString().split('T')[0]);
      d.setDate(d.getDate() + 1);
    }
  });

  const from = new Date(fromDate);
  const to = new Date(toDate);
  const month = from.toLocaleString('default', { month: 'long' });
  const year = from.getFullYear();

  let html = `<div class="calendar-header"><strong>${month} ${year}</strong></div>`;
  html += '<div class="calendar-grid">';
  html += '<div class="calendar-day-name">Sun</div><div class="calendar-day-name">Mon</div><div class="calendar-day-name">Tue</div><div class="calendar-day-name">Wed</div><div class="calendar-day-name">Thu</div><div class="calendar-day-name">Fri</div><div class="calendar-day-name">Sat</div>';

  const first = new Date(from.getFullYear(), from.getMonth(), 1);
  const startOffset = first.getDay();
  const daysInMonth = new Date(from.getFullYear(), from.getMonth() + 1, 0).getDate();

  for (let i = 0; i < startOffset; i++) {
    html += '<div class="calendar-day calendar-day--empty"></div>';
  }
  for (let d = 1; d <= daysInMonth; d++) {
    const dateStr = `${from.getFullYear()}-${String(from.getMonth() + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const isLeave = leaveDates.has(dateStr);
    const cls = isLeave ? 'calendar-day calendar-day--leave' : 'calendar-day';
    html += `<div class="${cls}" title="${dateStr}${isLeave ? ' (Leave)' : ''}">${d}</div>`;
  }
  html += '</div>';

  container.innerHTML = html;
  card.style.display = 'block';
}

function hideSlrExtras() {
  document.getElementById('slrSummaryCards').style.display = 'none';
  document.getElementById('slrPdfBtn').style.display = 'none';
  const card = document.getElementById('slrCalendarCard');
  if (card) card.style.display = 'none';
}

function clearStudentLeaveReport() {
  ['slrDepartment', 'slrYear', 'slrStudentName', 'slrRollNo', 'slrFromDate', 'slrToDate'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = '';
  });
  clearSlrAlert();
  renderSlrTable([]);
  hideSlrExtras();
  _slrLeaves = [];
  _slrReportMeta = null;
}

function showSlrAlert(msg, type) {
  const el = document.getElementById('slrAlert');
  if (el) { el.textContent = msg; el.className = `alert alert--${type} show`; }
}
function clearSlrAlert() {
  const el = document.getElementById('slrAlert');
  if (el) { el.className = 'alert'; el.textContent = ''; }
}

function downloadStudentLeaveReportPdf() {
  if (!_slrLeaves || _slrLeaves.length === 0) return;
  const meta = _slrReportMeta || {};
  const totalLeaveDays = _slrLeaves.reduce((s, l) => s + (l.days || App.calcDays(l.startDate, l.endDate)), 0);
  const totalWorkingDays = countWorkingDays(meta.fromDate || '', meta.toDate || '');
  const attendancePct = totalWorkingDays > 0
    ? (((totalWorkingDays - totalLeaveDays) / totalWorkingDays) * 100).toFixed(2)
    : '0.00';

  const { jsPDF } = window.jspdf;
  const doc = new jsPDF();
  let y = 20;

  doc.setFontSize(18);
  doc.text('Student Leave Report', 14, y);
  y += 10;
  doc.setFontSize(10);
  doc.text(`Student Name: ${meta.studentName || 'N/A'}`, 14, y);
  y += 6;
  doc.text(`Roll Number: ${meta.rollNumber || 'N/A'}`, 14, y);
  y += 6;
  doc.text(`Department: ${meta.department || 'N/A'}`, 14, y);
  y += 6;
  doc.text(`Year: ${meta.year || 'N/A'}`, 14, y);
  y += 6;
  doc.text(`From Date: ${meta.fromDate ? App.formatDate(meta.fromDate) : 'N/A'}`, 14, y);
  y += 6;
  doc.text(`To Date: ${meta.toDate ? App.formatDate(meta.toDate) : 'N/A'}`, 14, y);
  y += 6;
  doc.text(`Generated Date: ${new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })}`, 14, y);
  y += 12;

  doc.setFontSize(11);
  doc.text('Leave History', 14, y);
  y += 8;

  const headers = ['Sr', 'Name', 'Roll No', 'Dept', 'Year', 'From', 'To', 'Days', 'Reason', 'Status'];
  doc.setFontSize(8);
  doc.setFont(undefined, 'bold');
  headers.forEach((h, i) => doc.text(h, 14 + i * 18, y));
  doc.setFont(undefined, 'normal');
  y += 6;

  _slrLeaves.forEach((l, i) => {
    if (y > 270) { doc.addPage(); y = 20; }
    const row = [
      i + 1,
      (l.userName || 'N/A').substring(0, 12),
      (l.rollNumber || 'N/A').substring(0, 10),
      (l.department || 'N/A').substring(0, 6),
      (l.year || 'N/A').substring(0, 8),
      App.formatDate(l.startDate),
      App.formatDate(l.endDate),
      String(l.days || App.calcDays(l.startDate, l.endDate)),
      (l.reason || 'N/A').substring(0, 15),
      l.status === 'approved' ? 'Approved' : 'Other',
    ];
    row.forEach((cell, j) => doc.text(String(cell), 14 + j * 18, y));
    y += 5;
  });

  y += 10;
  doc.setFont(undefined, 'bold');
  doc.text('Attendance Summary', 14, y);
  y += 6;
  doc.setFont(undefined, 'normal');
  doc.text(`Total Leave Days: ${totalLeaveDays}`, 14, y);
  y += 6;
  doc.text(`Total Working Days: ${totalWorkingDays}`, 14, y);
  y += 6;
  doc.text(`Attendance Percentage: ${attendancePct}%`, 14, y);

  doc.save('Student_Leave_Report.pdf');
}

/* ========== YEARWISE REPORT ========== */
let _ywrData = null;

function initYearwiseReport() {
  const genBtn = document.getElementById('ywrGenerateBtn');
  const pdfBtn = document.getElementById('ywrPdfBtn');
  if (genBtn) genBtn.addEventListener('click', generateYearwiseReport);
  if (pdfBtn) pdfBtn.addEventListener('click', downloadYearwiseReportPdf);
}

function generateYearwiseReport() {
  renderYearwiseReport();
}

function showYwrAlert(msg, type) {
  const el = document.getElementById('ywrAlert');
  if (!el) return;
  el.textContent = msg;
  el.className = `alert alert--${type} show`;
}

function clearYwrAlert() {
  const el = document.getElementById('ywrAlert');
  if (!el) return;
  el.className = 'alert';
  el.textContent = '';
}

function setYwrPdfVisibility(show) {
  const pdfBtn = document.getElementById('ywrPdfBtn');
  if (!pdfBtn) return;
  pdfBtn.style.display = show ? 'inline-flex' : 'none';
}

function renderYwrSummaryCards(report) {
  const el = document.getElementById('ywrSummaryCards');
  if (!el) return;
  if (!report) {
    el.style.display = 'none';
    el.innerHTML = '';
    return;
  }
  el.style.display = 'grid';
  el.innerHTML = `
    <div class="stat-card">
      <div class="stat-card__icon stat-card__icon--primary">&#128736;</div>
      <div class="stat-card__info">
        <h3>${report.department}</h3>
        <p>Department</p>
      </div>
    </div>
    <div class="stat-card">
      <div class="stat-card__icon stat-card__icon--primary">&#127891;</div>
      <div class="stat-card__info">
        <h3>${report.year}</h3>
        <p>Year</p>
      </div>
    </div>
    <div class="stat-card">
      <div class="stat-card__icon stat-card__icon--warning">&#128197;</div>
      <div class="stat-card__info">
        <h3>${App.formatDate(report.fromDate)}</h3>
        <p>From Date</p>
      </div>
    </div>
    <div class="stat-card">
      <div class="stat-card__icon stat-card__icon--warning">&#128197;</div>
      <div class="stat-card__info">
        <h3>${App.formatDate(report.toDate)}</h3>
        <p>To Date</p>
      </div>
    </div>
    <div class="stat-card">
      <div class="stat-card__icon stat-card__icon--danger">&#128308;</div>
      <div class="stat-card__info">
        <h3>${report.totalAbsentStudents}</h3>
        <p>Total Absent Students</p>
      </div>
    </div>
  `;
}

function ywrStudentKey(student, leave) {
  const roll = (leave?.rollNumber || student?.rollNumber || '').trim().toLowerCase();
  const id = (leave?.userId || student?.id || '').toString().trim();
  return roll || id || Math.random().toString(36).slice(2);
}

function ywrLeaveOverlaps(leave, fromDate, toDate) {
  if (!leave || !leave.startDate || !leave.endDate) return false;
  // Overlap condition:
  // leave_from <= selected_to_date AND leave_to >= selected_from_date
  return leave.startDate <= toDate && leave.endDate >= fromDate;
}

function renderYearwiseReport() {
  const container = document.getElementById('yearwiseReportContainer');
  if (!container) return;

  const deptVal = document.getElementById('ywrDepartment')?.value || '';
  const yearVal = document.getElementById('ywrYear')?.value || '';
  const fromDate = document.getElementById('ywrFromDate')?.value || '';
  const toDate = document.getElementById('ywrToDate')?.value || '';

  if (!deptVal || !yearVal || !fromDate || !toDate) {
    showYwrAlert('Please select Department, Year, From Date, and To Date.', 'error');
    setYwrPdfVisibility(false);
    renderYwrSummaryCards(null);
    _ywrData = null;
    container.innerHTML = `
      <div class="empty-state">
        <span>&#128197;</span>
        <p>Please fill the filters and click Generate Report.</p>
      </div>`;
    return;
  }
  if (fromDate > toDate) {
    showYwrAlert('From Date cannot be after To Date.', 'error');
    setYwrPdfVisibility(false);
    renderYwrSummaryCards(null);
    _ywrData = null;
    container.innerHTML = `
      <div class="empty-state">
        <span>&#128197;</span>
        <p>Please correct the date range and try again.</p>
      </div>`;
    return;
  }

  clearYwrAlert();

  const users = App.getUsers();
  let leaves = App.getLeaves().filter(isFullyApproved);

  if (deptVal) {
    const depts = deptVal === 'EE' ? ['EE', 'ELECTRICAL'] : [deptVal];
    leaves = leaves.filter(l => depts.includes(l.department || ''));
  }
  if (yearVal) {
    leaves = leaves.filter(l => l.year === yearVal);
  }
  leaves = leaves.filter(l => ywrLeaveOverlaps(l, fromDate, toDate));

  if (leaves.length === 0) {
    _ywrData = null;
    setYwrPdfVisibility(false);
    renderYwrSummaryCards({
      department: deptVal,
      year: yearVal,
      fromDate,
      toDate,
      totalAbsentStudents: 0,
    });
    container.innerHTML = `
      <div class="empty-state">
        <span>&#128197;</span>
        <p>No absent students found for the selected date range.</p>
      </div>`;
    return;
  }

  const items = leaves
    .slice()
    .sort((a, b) => {
      const nameA = (a.userName || '').toLowerCase();
      const nameB = (b.userName || '').toLowerCase();
      if (nameA !== nameB) return nameA.localeCompare(nameB);
      return (a.startDate || '').localeCompare(b.startDate || '');
    })
    .map(l => {
      const student = users.find(u =>
        (l.userId && u.id === l.userId) ||
        ((l.rollNumber || '').toLowerCase() === (u.rollNumber || '').toLowerCase())
      ) || {};
      return { leave: l, student };
    });

  const uniqueStudents = new Set(items.map(x => ywrStudentKey(x.student, x.leave)));

  _ywrData = {
    department: deptVal,
    year: yearVal,
    fromDate,
    toDate,
    generatedDate: new Date().toISOString(),
    items,
    totalAbsentStudents: uniqueStudents.size,
  };

  renderYwrSummaryCards(_ywrData);

  const rows = items.map((x, i) => {
    const l = x.leave || {};
    const s = x.student || {};
    const days = l.days || App.calcDays(l.startDate, l.endDate);
    return `
      <tr>
        <td>${i + 1}</td>
        <td>${l.userName || s.name || 'N/A'}</td>
        <td>${l.rollNumber || s.rollNumber || 'N/A'}</td>
        <td>${l.department || s.department || 'N/A'}</td>
        <td>${l.year || s.year || 'N/A'}</td>
        <td>${App.formatDate(l.startDate)}</td>
        <td>${App.formatDate(l.endDate)}</td>
        <td>${days}</td>
        <td>${l.reason || 'N/A'}</td>
        <td><span class="badge badge--approved">Approved Leave</span></td>
      </tr>
    `;
  }).join('');

  container.innerHTML = `
    <div class="table-wrapper">
      <table class="table" id="ywrTable">
        <thead>
          <tr>
            <th>Sr No</th>
            <th>Student Name</th>
            <th>Roll Number</th>
            <th>Department</th>
            <th>Year</th>
            <th>Leave From Date</th>
            <th>Leave To Date</th>
            <th>Total Leave Days</th>
            <th>Reason</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
  `;

  setYwrPdfVisibility(items.length > 0);
}

function downloadYearwiseReportPdf() {
  if (!_ywrData) return;
  const report = _ywrData;
  const items = report.items || [];
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF();
  let y = 20;

  doc.setFontSize(18);
  doc.text('Yearwise Absent Students Report', 14, y);
  y += 10;
  doc.setFontSize(10);
  doc.text(`Department: ${report.department}`, 14, y); y += 6;
  doc.text(`Year: ${report.year}`, 14, y); y += 6;
  doc.text(`From Date: ${App.formatDate(report.fromDate)}`, 14, y); y += 6;
  doc.text(`To Date: ${App.formatDate(report.toDate)}`, 14, y); y += 6;
  doc.text(`Generated Date: ${new Date(report.generatedDate || Date.now()).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })}`, 14, y);
  y += 10;

  doc.setFontSize(11);
  doc.setFont(undefined, 'bold');
  doc.text('Absent Students (TG + CC + HOD Approved)', 14, y);
  doc.setFont(undefined, 'normal');
  y += 8;

  doc.setFontSize(8);
  const cols = [
    { x: 14, label: 'Sr' },
    { x: 24, label: 'Name' },
    { x: 62, label: 'Roll No' },
    { x: 88, label: 'Dept' },
    { x: 104, label: 'Year' },
    { x: 126, label: 'From' },
    { x: 146, label: 'To' },
    { x: 160, label: 'Days' },
    { x: 172, label: 'Reason' },
    { x: 196, label: 'Status' },
  ];

  y = pdfEnsureSpace(doc, y, 10);
  doc.setFont(undefined, 'bold');
  cols.forEach(c => doc.text(c.label, c.x, y));
  doc.setFont(undefined, 'normal');
  y += 6;

  if (items.length === 0) {
    y = pdfEnsureSpace(doc, y, 6);
    doc.text('No absent students found.', 14, y);
    doc.save('Yearwise_Absent_Students_Report.pdf');
    return;
  }

  items.forEach((x, idx) => {
    const l = x.leave || {};
    const s = x.student || {};
    const days = l.days || App.calcDays(l.startDate, l.endDate);
    y = pdfEnsureSpace(doc, y, 6);
    doc.text(String(idx + 1), 14, y);
    doc.text(((l.userName || s.name || 'N/A') + '').substring(0, 16), 24, y);
    doc.text(((l.rollNumber || s.rollNumber || 'N/A') + '').substring(0, 12), 62, y);
    doc.text(((l.department || s.department || 'N/A') + '').substring(0, 8), 88, y);
    doc.text(((l.year || s.year || 'N/A') + '').substring(0, 12), 104, y);
    doc.text(App.formatDate(l.startDate), 126, y);
    doc.text(App.formatDate(l.endDate), 146, y);
    doc.text(String(days), 160, y);
    doc.text(((l.reason || 'N/A') + '').substring(0, 18), 172, y);
    doc.text('Approved', 196, y);
    y += 5;
  });

  doc.save('Yearwise_Absent_Students_Report.pdf');
}
