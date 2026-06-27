/* ===== Login Page Logic ===== */

document.addEventListener('DOMContentLoaded', () => {
  if (App.getCurrentUser()) {
    window.location.href = 'dashboard.html';
    return;
  }

  let selectedRole = null;

  const steps = {
    role: document.getElementById('stepRole'),
    choice: document.getElementById('stepChoice'),
    register: document.getElementById('stepRegister'),
    login: document.getElementById('stepLogin'),
  };
  const subtitle = document.getElementById('stepSubtitle');

  function showStep(name) {
    Object.values(steps).forEach(s => s.classList.remove('active'));
    steps[name].classList.add('active');
  }

  function getRoleLabel() {
    return App.ROLE_LABELS[selectedRole] || selectedRole;
  }

  // ---- Step 1: Role Selection ----
  document.querySelectorAll('.role-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      selectedRole = btn.dataset.role;
      subtitle.textContent = `Continue as ${getRoleLabel()}`;
      showStep('choice');
    });
  });

  // ---- Step 2: Auth Choice ----
  document.getElementById('btnGoRegister').addEventListener('click', () => {
    subtitle.textContent = `Register as ${getRoleLabel()}`;
    buildRegisterForm();
    showStep('register');
  });

  document.getElementById('btnGoLogin').addEventListener('click', () => {
    subtitle.textContent = `Login as ${getRoleLabel()}`;
    buildLoginForm();
    showStep('login');
  });

  // ---- Back Buttons ----
  document.getElementById('backToRole').addEventListener('click', () => {
    selectedRole = null;
    subtitle.textContent = 'Select your role to continue';
    showStep('role');
  });

  document.getElementById('backFromRegister').addEventListener('click', () => {
    subtitle.textContent = `Continue as ${getRoleLabel()}`;
    showStep('choice');
  });

  document.getElementById('backFromLogin').addEventListener('click', () => {
    subtitle.textContent = `Continue as ${getRoleLabel()}`;
    showStep('choice');
  });

  // ---- Dropdown Helpers ----
  function buildOptions(arr, placeholder) {
    return `<option value="">${placeholder}</option>` +
      arr.map(v => `<option value="${v}">${v}</option>`).join('');
  }

  const hasBatch = () => selectedRole === 'student' || selectedRole === 'tg';

  // ---- Build Dynamic Forms ----
  function buildRegisterForm() {
    const isStudent = selectedRole === 'student';

    if (isStudent) {
      document.getElementById('registerFields').innerHTML = `
        <div class="form-group">
          <label for="regStudentName">Full Name</label>
          <input type="text" id="regStudentName" placeholder="Enter your full name" required>
        </div>
        <div class="form-group">
          <label for="regUsername">Username</label>
          <input type="text" id="regUsername" placeholder="Choose a username" required>
        </div>
        <div class="form-group">
          <label for="regPassword">Password</label>
          <input type="password" id="regPassword" placeholder="Create a password" required>
        </div>
        <div class="form-group">
          <label for="regEnNo">EN No. (Enrollment Number)</label>
          <input type="text" id="regEnNo" placeholder="e.g. EN2024001" required>
        </div>
        <div class="form-group">
          <label for="regRollNumber">Roll Number</label>
          <input type="text" id="regRollNumber" placeholder="e.g. CSE2024001" required>
        </div>
        <div class="form-group">
          <label for="regEmail">Email</label>
          <input type="email" id="regEmail" placeholder="Enter your email" required>
        </div>
        <div class="form-group">
          <label for="regMobile">Mobile Number</label>
          <input type="tel" id="regMobile" placeholder="e.g. 9876543210" required>
        </div>
        <div class="form-group">
          <label for="regParentWhatsapp">Parent WhatsApp Number</label>
          <input type="tel" id="regParentWhatsapp" placeholder="e.g. 919876543210 (with country code)" required>
        </div>
        <div class="form-group">
          <label for="regYear">Year</label>
          <select id="regYear" required>${buildOptions(App.YEARS, 'Select Year')}</select>
        </div>
        <div class="form-group">
          <label for="regBatch">Batch</label>
          <select id="regBatch" required>${buildOptions(App.BATCHES, 'Select Batch')}</select>
        </div>
        <div class="form-group">
          <label for="regDept">Department</label>
          <select id="regDept" required>${buildOptions(App.DEPARTMENTS, 'Select Department')}</select>
        </div>`;
      return;
    }

    // ---- Staff Registration Form (TG / CC / HOD) ----
    const credentialField = `<div class="form-group">
           <label for="regStaffName">Full Name</label>
           <input type="text" id="regStaffName" placeholder="Enter your full name" required>
         </div>
         <div class="form-group">
           <label for="regEmail">Email</label>
           <input type="email" id="regEmail" placeholder="Enter your email" required>
         </div>`;

    const yearField = `<div class="form-group">
      <label for="regYear">Year</label>
      <select id="regYear" required>${buildOptions(App.YEARS, 'Select Year')}</select>
    </div>`;

    const batchField = hasBatch()
      ? `<div class="form-group">
          <label for="regBatch">Batch</label>
          <select id="regBatch" required>${buildOptions(App.BATCHES, 'Select Batch')}</select>
        </div>`
      : '';

    const deptField = `<div class="form-group">
      <label for="regDept">Department</label>
      <select id="regDept" required>${buildOptions(App.DEPARTMENTS, 'Select Department')}</select>
    </div>`;

    document.getElementById('registerFields').innerHTML =
      credentialField +
      `<div class="form-group">
         <label for="regPassword">Password</label>
         <input type="password" id="regPassword" placeholder="Create a password" required>
       </div>` +
      yearField + batchField + deptField;
  }

  function buildLoginForm() {
    const isStudent = selectedRole === 'student';
    if (isStudent) {
      document.getElementById('loginFields').innerHTML = `
        <div class="form-group">
          <label for="loginUsername">Username</label>
          <input type="text" id="loginUsername" placeholder="Enter your username" required>
        </div>
        <div class="form-group">
          <label for="loginPassword">Password</label>
          <input type="password" id="loginPassword" placeholder="Enter your password" required>
        </div>`;
    } else {
      document.getElementById('loginFields').innerHTML = `
        <div class="form-group">
          <label for="loginEmail">Email</label>
          <input type="email" id="loginEmail" placeholder="Enter your email" required>
        </div>
        <div class="form-group">
          <label for="loginPassword">Password</label>
          <input type="password" id="loginPassword" placeholder="Enter your password" required>
        </div>`;
    }
  }

  // ---- Register Submit ----
  document.getElementById('registerForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const isStudent = selectedRole === 'student';
    const password = document.getElementById('regPassword').value.trim();

    if (!password) {
      App.showAlert('alert', 'Please fill in all fields.', 'error');
      return;
    }

    let result;

    if (isStudent) {
      const name = document.getElementById('regStudentName').value.trim();
      const username = document.getElementById('regUsername').value.trim();
      const enNo = document.getElementById('regEnNo').value.trim();
      const rollNumber = document.getElementById('regRollNumber').value.trim();
      const email = document.getElementById('regEmail').value.trim();
      const mobile = document.getElementById('regMobile').value.trim();
      const parentWhatsapp = document.getElementById('regParentWhatsapp').value.trim();
      const year = document.getElementById('regYear').value;
      const batch = document.getElementById('regBatch').value;
      const department = document.getElementById('regDept').value;
      if (!name || !username || !enNo || !rollNumber || !email || !mobile || !parentWhatsapp || !year || !batch || !department) {
        App.showAlert('alert', 'Please fill in all fields.', 'error');
        return;
      }
      result = await App.register({ role: 'student', name, username, password, enNo, rollNumber, email, mobile, parentWhatsapp, year, batch, department });
    } else {
      // Staff (TG, CC, HOD)
      const name = document.getElementById('regStaffName').value.trim();
      const email = document.getElementById('regEmail').value.trim();
      const year = document.getElementById('regYear').value;
      const department = document.getElementById('regDept').value;
      const batchEl = document.getElementById('regBatch');
      const batch = batchEl ? batchEl.value : '';
      if (!name || !email || !year || !department) {
        App.showAlert('alert', 'Please fill in all fields.', 'error');
        return;
      }
      if (hasBatch() && !batch) {
        App.showAlert('alert', 'Please select a Batch.', 'error');
        return;
      }
      result = await App.register({ role: selectedRole, name, email, password, year, batch, department });
    }

    if (result.error) {
      App.showAlert('alert', result.error, 'error');
      return;
    }

    App.showAlert('alert', 'Registration successful! Please login.', 'success');
    subtitle.textContent = `Login as ${getRoleLabel()}`;
    buildLoginForm();
    showStep('login');
  });

  // ---- Login Submit ----
  document.getElementById('loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const isStudent = selectedRole === 'student';
    const password = document.getElementById('loginPassword').value.trim();
    const credential = isStudent
      ? document.getElementById('loginUsername').value.trim()
      : document.getElementById('loginEmail').value.trim();

    if (!credential || !password) {
      App.showAlert('alert', 'Please fill in all fields.', 'error');
      return;
    }

    const result = await App.login(credential, password, selectedRole);
    if (result && result.success) {
      window.location.href = 'dashboard.html';
    } else {
      App.showAlert('alert', (result && result.error) ? result.error : 'Invalid credentials. Please try again.', 'error');
    }
  });
});
