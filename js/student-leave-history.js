/* ===== Student Leave History Module (TG / CC / HOD only) ===== */

function initStudentLeaveHistory(user) {
  // Wire up the Search button
  const searchBtn = document.getElementById('slhSearchBtn');
  const clearBtn  = document.getElementById('slhClearBtn');

  if (searchBtn) searchBtn.addEventListener('click', () => searchLeaveHistory(user));
  if (clearBtn)  clearBtn.addEventListener('click',  () => clearLeaveHistoryFilters());
}

/* ---- Core search function ---- */
function searchLeaveHistory(user) {
  const studentName = (document.getElementById('slhStudentName')?.value || '').trim().toLowerCase();
  const rollNo      = (document.getElementById('slhRollNo')?.value      || '').trim().toLowerCase();
  const batch       = (document.getElementById('slhBatch')?.value       || '').trim().toLowerCase();
  const fromDate    = document.getElementById('slhFromDate')?.value || '';
  const toDate      = document.getElementById('slhToDate')?.value   || '';

  // Validation: at least one field must be filled
  if (!studentName && !rollNo && !batch && !fromDate && !toDate) {
    showSlhAlert('Please fill at least one filter field before searching.', 'error');
    renderLeaveHistoryTable([]);
    return;
  }

  // Validation: from date must not exceed to date
  if (fromDate && toDate && fromDate > toDate) {
    showSlhAlert('From Date cannot be after To Date.', 'error');
    renderLeaveHistoryTable([]);
    return;
  }

  // Get leaves visible to this role using existing App utility
  let leaves = App.getFilteredLeaves(user);

  // Filter by student name
  if (studentName) {
    leaves = leaves.filter(l => (l.userName || '').toLowerCase().includes(studentName));
  }

  // Filter by roll number
  if (rollNo) {
    leaves = leaves.filter(l => (l.rollNumber || '').toLowerCase().includes(rollNo));
  }

  // Filter by batch
  if (batch) {
    leaves = leaves.filter(l => (l.batch || '').toLowerCase().includes(batch));
  }

  // Filter by date range
  if (fromDate) {
    leaves = leaves.filter(l => l.startDate >= fromDate);
  }
  if (toDate) {
    leaves = leaves.filter(l => l.endDate <= toDate);
  }

  if (leaves.length === 0) {
    clearSlhAlert();
    renderLeaveHistoryTable([]);
    return;
  }

  // Count how many times each user applied for leave in the filtered set
  const countByUser = {};
  leaves.forEach(l => {
    countByUser[l.userId] = (countByUser[l.userId] || 0) + 1;
  });

  // Sort results by student name then by start date
  leaves.sort((a, b) => {
    const nameComp = (a.userName || '').localeCompare(b.userName || '');
    if (nameComp !== 0) return nameComp;
    return a.startDate.localeCompare(b.startDate);
  });

  clearSlhAlert();
  renderLeaveHistoryTable(leaves, countByUser);
}

/* ---- Render results table ---- */
function renderLeaveHistoryTable(leaves, countByUser) {
  const container = document.getElementById('slhResultContainer');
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
      <table class="table">
        <thead>
          <tr>
            <th>Student Name</th>
            <th>Roll Number</th>
            <th>Batch</th>
            <th>Leave From Date</th>
            <th>Leave To Date</th>
            <th>Leave Days</th>
            <th>Reason</th>
            <th>Times Leave Applied</th>
          </tr>
        </thead>
        <tbody>
          ${leaves.map(l => {
            const days = l.days || App.calcDays(l.startDate, l.endDate);
            const timesApplied = (countByUser && countByUser[l.userId]) ? countByUser[l.userId] : 1;
            return `
              <tr>
                <td>${l.userName || 'N/A'}</td>
                <td>${l.rollNumber || 'N/A'}</td>
                <td>${l.batch || 'N/A'}</td>
                <td>${App.formatDate(l.startDate)}</td>
                <td>${App.formatDate(l.endDate)}</td>
                <td><span class="slh-days-badge">${days} day${days !== 1 ? 's' : ''}</span></td>
                <td>${l.reason || 'N/A'}</td>
                <td><span class="slh-count-badge">${timesApplied}</span></td>
              </tr>`;
          }).join('')}
        </tbody>
      </table>
    </div>`;
}

/* ---- Clear filters ---- */
function clearLeaveHistoryFilters() {
  const ids = ['slhStudentName', 'slhRollNo', 'slhBatch', 'slhFromDate', 'slhToDate'];
  ids.forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = '';
  });
  clearSlhAlert();
  const container = document.getElementById('slhResultContainer');
  if (container) container.innerHTML = '';
}

/* ---- Alert helpers ---- */
function showSlhAlert(message, type) {
  const el = document.getElementById('slhAlert');
  if (!el) return;
  el.textContent = message;
  el.className = `alert alert--${type} show`;
}

function clearSlhAlert() {
  const el = document.getElementById('slhAlert');
  if (!el) return;
  el.className = 'alert';
  el.textContent = '';
}
