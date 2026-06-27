/* ===== Apply Leave Page Logic ===== */

document.addEventListener('DOMContentLoaded', () => {
  const user = App.requireAuth(['student']);
  if (!user) return;

  App.renderNavbar('apply-leave');
  ProfileDropdown.render();

  // Auto-fill student profile fields (read-only)
  document.getElementById('studentName').value = user.name || '';
  document.getElementById('enNo').value = user.enNo || '';
  document.getElementById('rollNumber').value = user.rollNumber || '';

  // Populate leave type dropdown
  const leaveTypeEl = document.getElementById('leaveType');
  if (leaveTypeEl) {
    ['Pre Leave', 'Post Leave'].forEach(t => {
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

  // Set min date to today
  const today = new Date().toISOString().split('T')[0];
  startEl.min = today;
  endEl.min = today;
  if (reportEl) reportEl.min = today;

  // Auto-calculate days
  function updateDays() {
    if (startEl.value && endEl.value) {
      const days = App.calcDays(startEl.value, endEl.value);
      daysEl.textContent = days > 0 ? days : 0;
      endEl.min = startEl.value;
      if (reportEl) reportEl.min = endEl.value;
    }
  }

  startEl.addEventListener('change', updateDays);
  endEl.addEventListener('change', updateDays);

  const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'application/pdf'];
  const MAX_FILE_SIZE = 2 * 1024 * 1024; // 2 MB

  // Submit form
  const form = document.getElementById('leaveForm');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();

    const startDate = startEl.value;
    const endDate = endEl.value;
    const reportingDate = reportEl ? reportEl.value : '';
    const leaveType = leaveTypeEl ? leaveTypeEl.value : '';
    const reason = document.getElementById('reason').value.trim();
    const days = App.calcDays(startDate, endDate);

    if (!leaveType) {
      App.showAlert('alert', 'Please select a leave type.', 'error');
      return;
    }

    if (!startDate || !endDate) {
      App.showAlert('alert', 'Please select From and To dates.', 'error');
      return;
    }

    if (days <= 0) {
      App.showAlert('alert', 'To date must be on or after From date.', 'error');
      return;
    }

    if (days > 30) {
      App.showAlert('alert', 'Leave cannot exceed 30 days at once.', 'error');
      return;
    }

    if (!reportingDate) {
      App.showAlert('alert', 'Please select a Reporting Date.', 'error');
      return;
    }

    if (!reason) {
      App.showAlert('alert', 'Please provide a reason for leave.', 'error');
      return;
    }

    // Proof upload is mandatory
    const proofInput = document.getElementById('proof');
    if (!proofInput || proofInput.files.length === 0) {
      App.showAlert('alert', 'Please upload leave proof (PDF/JPG/PNG).', 'error');
      return;
    }

    const file = proofInput.files[0];
    if (!ALLOWED_TYPES.includes(file.type)) {
      App.showAlert('alert', 'Invalid file type. Please upload PDF/JPG/PNG.', 'error');
      return;
    }
    if (file.size > MAX_FILE_SIZE) {
      App.showAlert('alert', 'File size exceeds 2MB limit.', 'error');
      return;
    }

    const fd = new FormData();
    fd.append('reason', reason);
    fd.append('from_date', startDate);
    fd.append('to_date', endDate);
    fd.append('reporting_date', reportingDate);
    fd.append('number_of_days', String(days));
    fd.append('leave_type', leaveType);
    fd.append('proof_file', file);

    const resp = await App.apiFetch('/api/leaves', { method: 'POST', body: fd });
    const out = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      App.showAlert('alert', out.error || 'Failed to submit leave request.', 'error');
      return;
    }

    await App.refreshLeavesForCurrentUser();

    // Show submission status
    const statusEl = document.getElementById('submissionStatus');
    if (statusEl) {
      statusEl.style.display = 'block';
      statusEl.innerHTML = `
        <div class="status-card status-card--pending">
          <div class="status-card__icon">&#9200;</div>
          <div class="status-card__content">
            <h3>Leave Request Submitted Successfully!</h3>
            <p><strong>Leave Type:</strong> ${leaveType}</p>
            <p><strong>Duration:</strong> ${App.formatDate(startDate)} &ndash; ${App.formatDate(endDate)} (${days} day${days > 1 ? 's' : ''})</p>
            <p><strong>Status:</strong> <span class="badge badge--pending">Pending - Teacher Guardian Approval</span></p>
          </div>
        </div>`;
    }

    App.showAlert('alert', 'Leave request submitted! Awaiting Teacher Guardian approval.', 'success');
    form.reset();
    daysEl.textContent = '0';

    // Re-fill read-only fields after reset
    document.getElementById('studentName').value = user.name || '';
    document.getElementById('enNo').value = user.enNo || '';
    document.getElementById('rollNumber').value = user.rollNumber || '';
  });
});
