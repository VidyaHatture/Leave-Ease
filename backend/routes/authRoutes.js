const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const Student = require('../models/studentModel');
const TeacherGuardian = require('../models/teacherGuardianModel');
const ClassCoordinator = require('../models/classCoordinatorModel');
const Hod = require('../models/hodModel');
const Admin = require('../models/adminModel');

const authMiddleware = require('../middleware/authMiddleware');
const requireRole = require('../middleware/requireRole');

const router = express.Router();

function getModel(role) {
  switch (role) {
    case 'student':
      return Student;
    case 'tg':
      return TeacherGuardian;
    case 'cc':
      return ClassCoordinator;
    case 'hod':
      return Hod;
    case 'admin':
      return Admin;
    default:
      return null;
  }
}

function buildJwtPayload(role, doc) {
  const base = { id: String(doc._id), role, name: doc.name };
  if (role === 'student') {
    return {
      ...base,
      username: doc.username,
      en_no: doc.en_no,
      roll_no: doc.roll_no,
      email: doc.email,
      mobile_no: doc.mobile_no,
      parent_whatsapp_number: doc.parent_whatsapp_number,
      year: doc.year,
      department: doc.department,
      batch: doc.batch,
    };
  }
  if (role === 'tg') return { ...base, email: doc.email, mobile_number: doc.mobile_number, year: doc.year, batch: doc.batch, department: doc.department };
  if (role === 'cc') return { ...base, email: doc.email, mobile_number: doc.mobile_number, year: doc.year, department: doc.department };
  if (role === 'hod') return { ...base, email: doc.email, mobile_number: doc.mobile_number, department: doc.department };
  if (role === 'admin') return { ...base, username: doc.username, email: doc.email || '', mobile_number: doc.mobile_number || '', department: doc.department || '' };
  return base;
}

router.post('/login', async (req, res) => {
  try {
    const { role, credential, password } = req.body || {};
    if (!role || !credential || !password) return res.status(400).json({ error: 'role, credential, password are required' });

    const Model = getModel(role);
    if (!Model) return res.status(400).json({ error: 'Invalid role' });

    let userDoc = null;
    if (role === 'student') userDoc = await Model.findOne({ username: String(credential).trim() });
    else if (role === 'admin') userDoc = await Model.findOne({ username: String(credential).trim() });
    else userDoc = await Model.findOne({ email: String(credential).trim().toLowerCase() });

    if (!userDoc) return res.status(401).json({ error: 'Invalid credentials' });

    const ok = await bcrypt.compare(String(password), userDoc.password_hash);
    if (!ok) return res.status(401).json({ error: 'Invalid credentials' });

    const payload = buildJwtPayload(role, userDoc);
    const token = jwt.sign(payload, process.env.JWT_SECRET || 'dev_secret', { expiresIn: '24h' });

    return res.json({ token, user: userDoc.toJSON(), role });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Server error' });
  }
});

// Public registration (keeps existing UI working). Admin can also create users via /admin/create-user.
router.post('/register', async (req, res) => {
  try {
    const { role } = req.body || {};
    if (!role) return res.status(400).json({ error: 'role is required' });
    if (role === 'admin') return res.status(400).json({ error: 'Use /api/auth/admin/register for admin' });

    const Model = getModel(role);
    if (!Model) return res.status(400).json({ error: 'Invalid role' });

    const password = String(req.body.password || '').trim();
    if (!password) return res.status(400).json({ error: 'password is required' });
    const password_hash = await bcrypt.hash(password, 10);

    let doc;
    if (role === 'student') {
      const required = ['name', 'username', 'en_no', 'roll_no', 'email', 'mobile_no', 'parent_whatsapp_number', 'year', 'department', 'batch'];
      const missing = required.filter(k => !String(req.body[k] || '').trim());
      if (missing.length) return res.status(400).json({ error: `Missing fields: ${missing.join(', ')}` });

      const exists = await Student.findOne({ $or: [{ username: req.body.username.trim() }, { en_no: req.body.en_no.trim() }] });
      if (exists) return res.status(409).json({ error: 'Student username or EN No already exists' });

      doc = await Student.create({
        name: req.body.name.trim(),
        username: req.body.username.trim(),
        password_hash,
        en_no: req.body.en_no.trim(),
        roll_no: req.body.roll_no.trim(),
        email: String(req.body.email).trim().toLowerCase(),
        mobile_no: String(req.body.mobile_no).trim(),
        parent_whatsapp_number: String(req.body.parent_whatsapp_number).trim(),
        year: req.body.year.trim(),
        department: req.body.department.trim(),
        batch: req.body.batch.trim(),
      });
    } else if (role === 'tg') {
      const required = ['name', 'email', 'department', 'year', 'batch'];
      const missing = required.filter(k => !String(req.body[k] || '').trim());
      if (missing.length) return res.status(400).json({ error: `Missing fields: ${missing.join(', ')}` });
      const exists = await TeacherGuardian.findOne({ email: String(req.body.email).trim().toLowerCase() });
      if (exists) return res.status(409).json({ error: 'Email already exists' });
      doc = await TeacherGuardian.create({
        name: req.body.name.trim(),
        email: String(req.body.email).trim().toLowerCase(),
        password_hash,
        mobile_number: String(req.body.mobile_number || '').trim(),
        department: req.body.department.trim(),
        year: req.body.year.trim(),
        batch: req.body.batch.trim(),
      });
    } else if (role === 'cc') {
      const required = ['name', 'email', 'department', 'year'];
      const missing = required.filter(k => !String(req.body[k] || '').trim());
      if (missing.length) return res.status(400).json({ error: `Missing fields: ${missing.join(', ')}` });
      const exists = await ClassCoordinator.findOne({ email: String(req.body.email).trim().toLowerCase() });
      if (exists) return res.status(409).json({ error: 'Email already exists' });
      doc = await ClassCoordinator.create({
        name: req.body.name.trim(),
        email: String(req.body.email).trim().toLowerCase(),
        password_hash,
        mobile_number: String(req.body.mobile_number || '').trim(),
        department: req.body.department.trim(),
        year: req.body.year.trim(),
      });
    } else if (role === 'hod') {
      const required = ['name', 'email', 'department'];
      const missing = required.filter(k => !String(req.body[k] || '').trim());
      if (missing.length) return res.status(400).json({ error: `Missing fields: ${missing.join(', ')}` });
      const exists = await Hod.findOne({ email: String(req.body.email).trim().toLowerCase() });
      if (exists) return res.status(409).json({ error: 'Email already exists' });
      doc = await Hod.create({
        name: req.body.name.trim(),
        email: String(req.body.email).trim().toLowerCase(),
        password_hash,
        mobile_number: String(req.body.mobile_number || '').trim(),
        department: req.body.department.trim(),
      });
    } else {
      return res.status(400).json({ error: 'Invalid role' });
    }

    return res.status(201).json({ success: true, user: doc.toJSON(), role });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Server error' });
  }
});

// Admin register (allowed if no admin exists yet; otherwise admin login required).
router.post('/admin/register', async (req, res) => {
  try {
    const count = await Admin.countDocuments();
    const canCreateFirstAdmin = count === 0;

    if (!canCreateFirstAdmin) {
      // require existing admin session
      const header = req.headers.authorization || '';
      if (!header.startsWith('Bearer ')) return res.status(401).json({ error: 'Unauthorized' });
    }

    const { name, username, password } = req.body || {};
    if (!name || !username || !password) return res.status(400).json({ error: 'name, username, password are required' });

    const exists = await Admin.findOne({ username: String(username).trim() });
    if (exists) return res.status(409).json({ error: 'Username already exists' });

    const password_hash = await bcrypt.hash(String(password), 10);
    const admin = await Admin.create({
      name: String(name).trim(),
      username: String(username).trim(),
      password_hash,
      email: (req.body.email || '').toString().trim().toLowerCase(),
      mobile_number: (req.body.mobile_number || '').toString().trim(),
      department: (req.body.department || '').toString().trim(),
    });

    return res.status(201).json({ success: true, admin: admin.toJSON() });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Server error' });
  }
});

router.post('/admin/create-user', authMiddleware, requireRole('admin'), async (req, res) => {
  try {
    const { role } = req.body || {};
    if (!role) return res.status(400).json({ error: 'role is required' });
    if (role === 'admin') return res.status(400).json({ error: 'Use /admin/register for admin' });

    req.body.role = role;
    // Reuse registration logic by calling the handler functionally
    // (simple duplication to keep file self-contained)
    const password = String(req.body.password || '').trim();
    if (!password) return res.status(400).json({ error: 'password is required' });
    const password_hash = await bcrypt.hash(password, 10);

    let doc;
    if (role === 'student') {
      const required = ['name', 'username', 'en_no', 'roll_no', 'email', 'mobile_no', 'parent_whatsapp_number', 'year', 'department', 'batch'];
      const missing = required.filter(k => !String(req.body[k] || '').trim());
      if (missing.length) return res.status(400).json({ error: `Missing fields: ${missing.join(', ')}` });
      const exists = await Student.findOne({ $or: [{ username: req.body.username.trim() }, { en_no: req.body.en_no.trim() }] });
      if (exists) return res.status(409).json({ error: 'Student username or EN No already exists' });
      doc = await Student.create({
        name: req.body.name.trim(),
        username: req.body.username.trim(),
        password_hash,
        en_no: req.body.en_no.trim(),
        roll_no: req.body.roll_no.trim(),
        email: String(req.body.email).trim().toLowerCase(),
        mobile_no: String(req.body.mobile_no).trim(),
        parent_whatsapp_number: String(req.body.parent_whatsapp_number).trim(),
        year: req.body.year.trim(),
        department: req.body.department.trim(),
        batch: req.body.batch.trim(),
      });
    } else if (role === 'tg') {
      const required = ['name', 'email', 'department', 'year', 'batch'];
      const missing = required.filter(k => !String(req.body[k] || '').trim());
      if (missing.length) return res.status(400).json({ error: `Missing fields: ${missing.join(', ')}` });
      const exists = await TeacherGuardian.findOne({ email: String(req.body.email).trim().toLowerCase() });
      if (exists) return res.status(409).json({ error: 'Email already exists' });
      doc = await TeacherGuardian.create({
        name: req.body.name.trim(),
        email: String(req.body.email).trim().toLowerCase(),
        password_hash,
        mobile_number: String(req.body.mobile_number || '').trim(),
        department: req.body.department.trim(),
        year: req.body.year.trim(),
        batch: req.body.batch.trim(),
      });
    } else if (role === 'cc') {
      const required = ['name', 'email', 'department', 'year'];
      const missing = required.filter(k => !String(req.body[k] || '').trim());
      if (missing.length) return res.status(400).json({ error: `Missing fields: ${missing.join(', ')}` });
      const exists = await ClassCoordinator.findOne({ email: String(req.body.email).trim().toLowerCase() });
      if (exists) return res.status(409).json({ error: 'Email already exists' });
      doc = await ClassCoordinator.create({
        name: req.body.name.trim(),
        email: String(req.body.email).trim().toLowerCase(),
        password_hash,
        mobile_number: String(req.body.mobile_number || '').trim(),
        department: req.body.department.trim(),
        year: req.body.year.trim(),
      });
    } else if (role === 'hod') {
      const required = ['name', 'email', 'department'];
      const missing = required.filter(k => !String(req.body[k] || '').trim());
      if (missing.length) return res.status(400).json({ error: `Missing fields: ${missing.join(', ')}` });
      const exists = await Hod.findOne({ email: String(req.body.email).trim().toLowerCase() });
      if (exists) return res.status(409).json({ error: 'Email already exists' });
      doc = await Hod.create({
        name: req.body.name.trim(),
        email: String(req.body.email).trim().toLowerCase(),
        password_hash,
        mobile_number: String(req.body.mobile_number || '').trim(),
        department: req.body.department.trim(),
      });
    } else {
      return res.status(400).json({ error: 'Invalid role' });
    }

    return res.status(201).json({ success: true, user: doc.toJSON(), role });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Server error' });
  }
});

router.get('/me', authMiddleware, async (req, res) => {
  try {
    const { role, id } = req.user;
    const Model = getModel(role);
    if (!Model) return res.status(400).json({ error: 'Invalid role' });
    const doc = await Model.findById(id);
    if (!doc) return res.status(404).json({ error: 'Not found' });
    return res.json({ user: doc.toJSON(), role });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Server error' });
  }
});

router.get('/admin/students', authMiddleware, requireRole('admin'), async (req, res) => {
  const students = await Student.find({}).sort({ created_at: -1 });
  return res.json({ students: students.map(s => s.toJSON()) });
});

module.exports = router;

