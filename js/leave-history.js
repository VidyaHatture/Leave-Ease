/* ===== Leave History Page Logic ===== */

document.addEventListener('DOMContentLoaded', async () => {
  const user = App.requireAuth(['student']);
  if (!user) return;

  App.renderNavbar('leave-history');
  ProfileDropdown.render();

  const filterEl = document.getElementById('filterStatus');

  function render() {
    let leaves = App.getUserLeaves(user.id);
    const filter = filterEl.value;

    if (filter === 'pending') {
      leaves = leaves.filter(l => App.isPending(l.status));
    } else if (filter === 'approved') {
      leaves = leaves.filter(l => l.status === 'approved');
    } else if (filter === 'rejected') {
      leaves = leaves.filter(l => App.isRejected(l.status));
    }

    // Sort newest first
    leaves.sort((a, b) => new Date(b.appliedOn) - new Date(a.appliedOn));

    const container = document.getElementById('leavesTable');

    if (leaves.length === 0) {
      container.innerHTML = `
        <div class="empty-state">
          <span>&#128196;</span>
          <p>No leave applications found.</p>
        </div>`;
      return;
    }

    container.innerHTML = leaves.map(l => renderLeaveCard(l)).join('');
  }

  function renderLeaveCard(l) {
    const statusLabel = App.getStatusLabel(l.status);
    const badgeClass = App.getStatusBadgeClass(l.status);

    // Approval timeline
    let timelineHTML = '';
    if (l.approvalTimeline && l.approvalTimeline.length > 0) {
      timelineHTML = `
        <div class="timeline">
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
      <div class="leave-card">
        <div class="leave-card__header">
          <div>
            <strong>${App.formatDate(l.startDate)}</strong> &ndash; <strong>${App.formatDate(l.endDate)}</strong>
            <span class="leave-card__days">(${l.days} day${l.days > 1 ? 's' : ''})</span>
          </div>
          <span class="badge ${badgeClass}">${statusLabel}</span>
        </div>
        <div class="leave-card__body">
          <p><strong>Reason:</strong> ${l.reason}</p>
          <p class="leave-card__applied">Applied on ${App.formatDate(l.appliedOn)}</p>
          ${timelineHTML}
        </div>
      </div>`;
  }

  filterEl.addEventListener('change', render);
  await App.refreshLeavesForCurrentUser();
  render();
});
