/* ===== WhatsApp Notification Service ===== */

const WhatsAppService = (() => {

  /**
   * Build the approval notification message.
   */
  function buildMessage(leave) {
    return `Dear Parent,\nYour son/daughter ${leave.userName} has taken leave from ${App.formatDate(leave.startDate)} to ${App.formatDate(leave.endDate)} for ${leave.days} day(s).\nReason: ${leave.reason}.\nApproved by College Authority.`;
  }

  /**
   * Trigger WhatsApp notification when HOD approves a leave.
   * - Shows a modal with the formatted message
   * - Opens wa.me link to send via WhatsApp Web/App
   */
  function sendApprovalNotification(leave) {
    const phone = leave.parentWhatsapp || '';
    const message = buildMessage(leave);

    // Show the notification modal
    showModal(phone, message);

    // Also open WhatsApp Web link as fallback
    if (phone) {
      const encodedMsg = encodeURIComponent(message);
      const waLink = `https://wa.me/${phone}?text=${encodedMsg}`;
      // Small delay so user sees the modal first
      setTimeout(() => window.open(waLink, '_blank'), 1500);
    }
  }

  /**
   * Display a notification modal showing the WhatsApp message.
   */
  function showModal(phone, message) {
    // Remove existing modal if any
    const existing = document.getElementById('whatsappModal');
    if (existing) existing.remove();

    const overlay = document.createElement('div');
    overlay.id = 'whatsappModal';
    overlay.className = 'wa-modal-overlay';

    overlay.innerHTML = `
      <div class="wa-modal">
        <div class="wa-modal__header">
          <span class="wa-modal__icon">&#128172;</span>
          <h3>WhatsApp Notification Sent</h3>
        </div>
        <div class="wa-modal__body">
          <p class="wa-modal__phone"><strong>To:</strong> +${phone || 'N/A'}</p>
          <div class="wa-modal__message">${message.replace(/\n/g, '<br>')}</div>
        </div>
        <div class="wa-modal__footer">
          ${phone ? `<a href="https://wa.me/${phone}?text=${encodeURIComponent(message)}" target="_blank" class="btn btn--success btn--sm">&#128172; Open WhatsApp</a>` : ''}
          <button class="btn btn--outline btn--sm" id="waModalClose">Close</button>
        </div>
      </div>
    `;

    document.body.appendChild(overlay);

    // Close handlers
    document.getElementById('waModalClose').addEventListener('click', () => overlay.remove());
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) overlay.remove();
    });
  }

  return { sendApprovalNotification, buildMessage };
})();
