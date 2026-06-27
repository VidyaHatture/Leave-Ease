/* ===== Profile Dropdown Module ===== */

const ProfileDropdown = (() => {

  // Role-based field configuration
  // Each entry maps a user property to a display label
  const ROLE_FIELDS = {
    student: [
      { key: 'name',           label: 'Name' },
      { key: 'enNo',           label: 'EN No' },
      { key: 'rollNumber',     label: 'Roll No' },
      { key: 'email',          label: 'Email' },
      { key: 'mobile',         label: 'Mobile No' },
      { key: 'parentWhatsapp', label: 'Parent WhatsApp Number' },
      { key: 'year',           label: 'Year' },
      { key: 'department',     label: 'Department' },
    ],
    tg: [
      { key: 'name',         label: 'Name' },
      { key: 'email',        label: 'Email' },
      { key: 'mobile',       label: 'Mobile Number' },
      { key: 'department',   label: 'Department' },
      { key: 'role',         label: 'Role' },
    ],
    hod: [
      { key: 'name',         label: 'Name' },
      { key: 'email',        label: 'Email' },
      { key: 'mobile',       label: 'Mobile Number' },
      { key: 'department',   label: 'Department' },
      { key: 'role',         label: 'Role' },
    ],
    cc: [
      { key: 'name',         label: 'Name' },
      { key: 'email',        label: 'Email' },
      { key: 'mobile',       label: 'Mobile Number' },
      { key: 'department',   label: 'Department' },
      { key: 'role',         label: 'Role' },
    ],
    admin: [
      { key: 'name',         label: 'Name' },
      { key: 'email',        label: 'Email' },
      { key: 'mobile',       label: 'Mobile Number' },
      { key: 'department',   label: 'Department' },
      { key: 'role',         label: 'Role' },
    ],
  };

  /**
   * Get the user's initials for the avatar.
   */
  function getInitials(user) {
    const name = user.name || user.username || user.email || '';
    const cleaned = name.split('@')[0]; // strip email domain
    const parts = cleaned.split(/[\s._-]+/).filter(Boolean);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return cleaned.substring(0, 2).toUpperCase();
  }

  /**
   * Get display name from user object.
   */
  function getDisplayName(user) {
    const raw = user.name || user.username || user.email || 'User';
    // Clean up email-style names
    const cleaned = raw.split('@')[0];
    return cleaned
      .split(/[\s._-]+/)
      .map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
      .join(' ');
  }

  /**
   * Build the info list HTML based on the user's role.
   */
  function buildInfoHTML(user) {
    const fields = ROLE_FIELDS[user.role] || [];
    if (fields.length === 0) return '';

    const items = fields.map(f => {
      const value = user[f.key] || 'N/A';
      return `
        <li>
          <span class="profile-dropdown__info-label">${f.label}</span>
          <span class="profile-dropdown__info-value" title="${value}">${value}</span>
        </li>`;
    }).join('');

    return `<ul class="profile-dropdown__info">${items}</ul>`;
  }

  /**
   * Render the profile avatar + dropdown into the navbar.
   * Call this after App.renderNavbar() has run.
   */
  function render() {
    const user = App.getCurrentUser();
    if (!user) return;

    const navbarUser = document.querySelector('.navbar__user');
    if (!navbarUser) return;

    const initials = getInitials(user);
    const displayName = getDisplayName(user);
    const roleLabel = App.ROLE_LABELS[user.role] || user.role;

    navbarUser.innerHTML = `
      <div class="profile-dropdown-wrapper">
        <button class="profile-avatar" id="profileAvatarBtn" aria-label="User profile" title="${displayName}">
          ${initials}
        </button>
        <div class="profile-dropdown" id="profileDropdown">
          <div class="profile-dropdown__header">
            <div class="profile-dropdown__avatar-lg">${initials}</div>
            <div class="profile-dropdown__name">${displayName}</div>
            <span class="profile-dropdown__role">${roleLabel}</span>
          </div>
          ${buildInfoHTML(user)}
          <div class="profile-dropdown__footer">
            <button class="profile-dropdown__logout" id="profileLogoutBtn">
              &#9109; Logout
            </button>
          </div>
        </div>
      </div>
    `;

    bindEvents();
  }

  /**
   * Bind toggle and close events.
   */
  function bindEvents() {
    const avatarBtn = document.getElementById('profileAvatarBtn');
    const dropdown = document.getElementById('profileDropdown');
    const logoutBtn = document.getElementById('profileLogoutBtn');

    if (!avatarBtn || !dropdown) return;

    // Toggle dropdown on avatar click
    avatarBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const isOpen = dropdown.classList.contains('open');
      dropdown.classList.toggle('open', !isOpen);
      avatarBtn.classList.toggle('active', !isOpen);
    });

    // Close on click outside
    document.addEventListener('click', (e) => {
      if (!dropdown.contains(e.target) && e.target !== avatarBtn) {
        dropdown.classList.remove('open');
        avatarBtn.classList.remove('active');
      }
    });

    // Close on Escape key
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        dropdown.classList.remove('open');
        avatarBtn.classList.remove('active');
      }
    });

    // Logout
    if (logoutBtn) {
      logoutBtn.addEventListener('click', () => App.logout());
    }
  }

  return { render };
})();
