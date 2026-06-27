/* ===== Admin Page Logic (Workflow-Aware) ===== */

document.addEventListener('DOMContentLoaded', async () => {
  const user = App.requireAuth(['admin']);
  if (!user) return;

  App.renderNavbar('admin');
  ProfileDropdown.render();
  await App.refreshLeavesForCurrentUser();

  const filterEl = document.getElementById('filterStatus');
  const wf = App.WORKFLOW[user.role];

  function render() {
    const allLeaves = App.getFilteredLeaves(user);
    const filter = filterEl.value;
    let leaves;

    switch (filter) {
      case 'actionable':
        // Only leaves pending THIS role's approval
        leaves = allLeaves.filter(l => l.status === wf.pending);
        break;
      case 'approved':
        leaves = allLeaves.filter(l => l.status === 'approved');
        break;
      case 'rejected':
        leaves = allLeaves.filter(l => App.isRejected(l.status));
        break;
      case 'in_progress':
        // Pending at other approval levels (not this role's)
        leaves = allLeaves.filter(l => App.isPending(l.status) && l.status !== wf.pending);
        break;
      default:
        leaves = allLeaves;
    }

    leaves.sort((a, b) => new Date(b.appliedOn) - new Date(a.appliedOn));

    const container = document.getElementById('requestsList');

    if (leaves.length === 0) {
      container.innerHTML = `
        <div class="empty-state">
          <span>&#128203;</span>
          <p>No leave requests found.</p>
        </div>`;
      return;
    }

    container.innerHTML = `
      <div class="request-cards">
        ${leaves.map(l => renderCard(l)).join('')}
      </div>`;
  }

  function renderCard(l) {
    const isActionable = l.status === wf.pending;
    const statusLabel = App.getStatusLabel(l.status);
    const badgeClass = App.getStatusBadgeClass(l.status);

    // Build approval timeline HTML
    let timelineHTML = '';
    if (l.approvalTimeline && l.approvalTimeline.length > 0) {
      timelineHTML = `<div class="timeline">
        <strong>Approval Timeline:</strong>
        <ul class="timeline-list">
          ${l.approvalTimeline.map(t => {
            const icon = t.action === 'approve' || t.action === 'approved' ? '&#9989;' : '&#10060;';
            const roleLabel = App.ROLE_LABELS[t.role] || t.role;
            return `<li>${icon} <strong>${roleLabel}</strong> &mdash; ${t.action} by ${t.by} <span class="timeline-date">(${App.formatDateTime(t.at)})</span></li>`;
          }).join('')}
        </ul>
      </div>`;
    }

    return `
      <div class="request-card" id="request-${l.id}">
        <div class="request-card__info">
          <h3>${l.userName} &mdash; Roll No: ${l.rollNumber || 'N/A'}</h3>
          <div class="request-card__meta">
            <strong>Class:</strong> ${l.className || 'N/A'} &nbsp; <strong>Section:</strong> ${l.section || 'N/A'} &nbsp; <strong>Dept:</strong> ${l.department || 'N/A'}<br>
            <strong>Dates:</strong> ${App.formatDate(l.startDate)} &ndash; ${App.formatDate(l.endDate)} (${l.days} day${l.days > 1 ? 's' : ''})<br>
            <strong>Reason:</strong> ${l.reason}<br>
            <strong>Applied:</strong> ${App.formatDate(l.appliedOn)}
            &nbsp; <span class="badge ${badgeClass}">${statusLabel}</span><br>
            <strong>Proof:</strong> ${l.proof
              ? `<a href="#" class="btn btn--outline btn--sm proof-btn" onclick="viewProof('${l.id}'); return false;">&#128206; View / Download</a>`
              : '<span style="opacity:0.5">No proof attached</span>'}
            ${timelineHTML}
          </div>
        </div>
        <div class="request-card__actions">
          ${isActionable ? `
            <button class="btn btn--success btn--sm" onclick="handleAction('${l.id}', 'approve')">&#9989; Approve</button>
            <button class="btn btn--danger btn--sm" onclick="handleAction('${l.id}', 'reject')">&#10060; Reject</button>
          ` : ''}
        </div>
      </div>`;
  }

  // Expose action handler globally
  window.handleAction = async function (leaveId, action) {
    const updatedLeave = await App.processLeaveAction(leaveId, action, user);
    if (!updatedLeave) {
      App.showAlert('alert', 'Failed to process this request.', 'error');
      return;
    }

    const label = action === 'approve' ? 'approved' : 'rejected';
    App.showAlert('alert', `Leave request ${label} successfully.`, 'success');

    render();
  };

  // View / Download proof
  window.viewProof = async function (leaveId) {
    const leaves = App.getLeaves();
    const leave = leaves.find(l => String(l.id) === String(leaveId));
    if (!leave || !leave.proof) return;

    const resp = await App.apiFetch(`/api/leaves/${leaveId}/proof`);
    if (!resp.ok) {
      const out = await resp.json().catch(() => ({}));
      App.showAlert('alert', out.error || 'Unable to fetch proof.', 'error');
      return;
    }
    const blob = await resp.blob();
    const url = URL.createObjectURL(blob);
    window.open(url, '_blank');
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  };

  filterEl.addEventListener('change', render);
  render();
});
