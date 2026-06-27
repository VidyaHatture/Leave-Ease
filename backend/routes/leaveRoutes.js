const express = require('express');
const path = require('path');
const twilio = require('twilio');

const Student = require('../models/studentModel');
const LeaveRequest = require('../models/leaveRequestModel');

const authMiddleware = require('../middleware/authMiddleware');
const requireRole = require('../middleware/requireRole');
const upload = require('../middleware/uploadMiddleware');

const router = express.Router();

function finalStatusForState(state) {
  switch (state) {
    case 'pending_tg':
      return { final_status: 'Pending - Teacher Guardian Approval', approval_level: 'Teacher Guardian' };
    case 'pending_cc':
      return { final_status: 'Pending - Class Coordinator Approval', approval_level: 'Class Coordinator' };
    case 'pending_hod':
      return { final_status: 'Pending - HOD Approval', approval_level: 'HOD' };
    case 'approved':
      return { final_status: 'Approved', approval_level: 'Completed' };
    case 'rejected_tg':
      return { final_status: 'Rejected by Teacher Guardian', approval_level: 'Teacher Guardian' };
    case 'rejected_cc':
      return { final_status: 'Rejected by Class Coordinator', approval_level: 'Class Coordinator' };
    case 'rejected_hod':
      return { final_status: 'Rejected by HOD', approval_level: 'HOD' };
    default:
      return { final_status: 'Pending - Teacher Guardian Approval', approval_level: 'Teacher Guardian' };
  }
}

function workflowStateFromDoc(doc) {
  if (doc.teacher_guardian_status === 'rejected') return 'rejected_tg';
  if (doc.coordinator_status === 'rejected') return 'rejected_cc';
  if (doc.hod_status === 'rejected') return 'rejected_hod';
  if (doc.hod_status === 'approved') return 'approved';
  if (doc.coordinator_status === 'approved') return 'pending_hod';
  if (doc.teacher_guardian_status === 'approved') return 'pending_cc';
  return 'pending_tg';
}

function scopeFilterForApprover(user) {
  const f = {};
  if (user.role === 'tg') {
    f.student_year = user.year;
    f.student_batch = user.batch;
    f.student_department = user.department;
  } else if (user.role === 'cc') {
    f.student_year = user.year;
    f.student_department = user.department;
  } else if (user.role === 'hod') {
    f.student_department = user.department;
  }
  return f;
}

function buildWhatsAppMessage(leave, student) {
  const from = new Date(leave.from_date).toISOString().split('T')[0];
  const to = new Date(leave.to_date).toISOString().split('T')[0];
  return `Dear Parent, your son/daughter ${student.name} has taken leave from ${from} to ${to} for ${leave.number_of_days} days. Reason: ${leave.reason}. This leave has been approved by the college authority.`;
}

async function sendWhatsAppOnHodApproval(leave) {
  const student = await Student.findById(leave.student_id);
  if (!student) return { simulated: true, to: '', message: '' };

  const message = buildWhatsAppMessage(leave, student);
  const toNumber = student.parent_whatsapp_number ? `whatsapp:+${student.parent_whatsapp_number}` : '';

  const sid = process.env.TWILIO_ACCOUNT_SID;
  const token = process.env.TWILIO_AUTH_TOKEN;
  const from = process.env.TWILIO_WHATSAPP_FROM;

  if (!sid || !token || !from || !toNumber) {
    // Simulate sending (placeholder integration)
    // eslint-disable-next-line no-console
    console.log('[WhatsApp Simulated]', { to: toNumber || student.parent_whatsapp_number, message });
    return { simulated: true, to: toNumber || student.parent_whatsapp_number, message };
  }

  const client = twilio(sid, token);
  const resp = await client.messages.create({ from, to: toNumber, body: message });
  return { simulated: false, sid: resp.sid, to: toNumber, message };
}

// Student applies for leave with proof upload
router.post(
  '/',
  authMiddleware,
  requireRole('student'),
  upload.single('proof_file'),
  async (req, res) => {
    try {
      const student = await Student.findById(req.user.id);
      if (!student) return res.status(404).json({ error: 'Student not found' });

      const {
        reason,
        from_date,
        to_date,
        reporting_date,
        number_of_days,
        leave_type,
      } = req.body || {};

      if (!reason || !from_date || !to_date || !reporting_date || !number_of_days || !leave_type) {
        return res.status(400).json({ error: 'Missing required fields' });
      }

      if (!req.file) return res.status(400).json({ error: 'Leave proof file is required (PDF/JPG/PNG)' });

      const initial = finalStatusForState('pending_tg');

      const relativeProofPath = path
        .join('uploads', 'leave-proofs', req.file.filename)
        .replace(/\\/g, '/');

      const doc = await LeaveRequest.create({
        student_id: student._id,
        en_no: student.en_no,
        reason: String(reason).trim(),
        from_date: new Date(from_date),
        to_date: new Date(to_date),
        reporting_date: new Date(reporting_date),
        number_of_days: Number(number_of_days),
        leave_type: leave_type === 'post' ? 'Post Leave' : leave_type === 'pre' ? 'Pre Leave' : String(leave_type),
        proof_file: relativeProofPath,
        teacher_guardian_status: 'pending',
        coordinator_status: 'pending',
        hod_status: 'pending',
        final_status: initial.final_status,
        approval_level: initial.approval_level,
        approval_timeline: [],
        student_name: student.name,
        roll_no: student.roll_no,
        student_year: student.year,
        student_batch: student.batch,
        student_department: student.department,
      });

      return res.status(201).json({ success: true, leave: doc });
    } catch (err) {
      return res.status(500).json({ error: err.message || 'Server error' });
    }
  }
);

// Student previous requests
router.get('/my', authMiddleware, requireRole('student'), async (req, res) => {
  const leaves = await LeaveRequest.find({ student_id: req.user.id }).sort({ created_at: -1 });
  return res.json({ leaves });
});

// Pending approvals for TG/CC/HOD
router.get('/pending', authMiddleware, requireRole('tg', 'cc', 'hod'), async (req, res) => {
  const scope = scopeFilterForApprover(req.user);
  let criteria = {};
  if (req.user.role === 'tg') criteria = { teacher_guardian_status: 'pending' };
  if (req.user.role === 'cc') criteria = { teacher_guardian_status: 'approved', coordinator_status: 'pending' };
  if (req.user.role === 'hod') criteria = { teacher_guardian_status: 'approved', coordinator_status: 'approved', hod_status: 'pending' };
  const leaves = await LeaveRequest.find({ ...scope, ...criteria }).sort({ created_at: -1 });
  return res.json({ leaves });
});

// All requests in scope for TG/CC/HOD
router.get('/all', authMiddleware, requireRole('tg', 'cc', 'hod'), async (req, res) => {
  const scope = scopeFilterForApprover(req.user);
  const leaves = await LeaveRequest.find(scope).sort({ created_at: -1 });
  return res.json({ leaves });
});

// Admin dashboard: fully approved leaves
router.get('/approved', authMiddleware, requireRole('admin'), async (req, res) => {
  const leaves = await LeaveRequest.find({ hod_status: 'approved' }).sort({ created_at: -1 });
  return res.json({ leaves });
});

// Approve/Reject by TG/CC/HOD
router.patch('/:id/action', authMiddleware, requireRole('tg', 'cc', 'hod'), async (req, res) => {
  try {
    const { action, rejection_reason } = req.body || {};
    if (!['approve', 'reject'].includes(action)) return res.status(400).json({ error: 'action must be approve or reject' });

    const leave = await LeaveRequest.findById(req.params.id);
    if (!leave) return res.status(404).json({ error: 'Leave request not found' });

    // Scope check
    const scope = scopeFilterForApprover(req.user);
    for (const [k, v] of Object.entries(scope)) {
      if (leave[k] !== v) return res.status(403).json({ error: 'Forbidden' });
    }

    // State + role check
    const currentState = workflowStateFromDoc(leave);
    if (req.user.role === 'tg' && currentState !== 'pending_tg') return res.status(400).json({ error: 'Not pending TG approval' });
    if (req.user.role === 'cc' && currentState !== 'pending_cc') return res.status(400).json({ error: 'Not pending CC approval' });
    if (req.user.role === 'hod' && currentState !== 'pending_hod') return res.status(400).json({ error: 'Not pending HOD approval' });

    const by = req.user.name || req.user.email || 'Approver';
    const rejReason = String(rejection_reason || '').trim();

    if (req.user.role === 'tg') {
      leave.teacher_guardian_status = action === 'approve' ? 'approved' : 'rejected';
      if (action === 'reject') {
        leave.rejection_reason = rejReason;
        leave.rejected_by = 'Teacher Guardian';
      }
      leave.approval_timeline.push({ role: 'tg', action: action === 'approve' ? 'approved' : 'rejected', by, rejection_reason: action === 'reject' ? rejReason : '' });
    }

    if (req.user.role === 'cc') {
      leave.coordinator_status = action === 'approve' ? 'approved' : 'rejected';
      if (action === 'reject') {
        leave.rejection_reason = rejReason;
        leave.rejected_by = 'Class Coordinator';
      }
      leave.approval_timeline.push({ role: 'cc', action: action === 'approve' ? 'approved' : 'rejected', by, rejection_reason: action === 'reject' ? rejReason : '' });
    }

    if (req.user.role === 'hod') {
      leave.hod_status = action === 'approve' ? 'approved' : 'rejected';
      if (action === 'reject') {
        leave.rejection_reason = rejReason;
        leave.rejected_by = 'HOD';
      }
      leave.approval_timeline.push({ role: 'hod', action: action === 'approve' ? 'approved' : 'rejected', by, rejection_reason: action === 'reject' ? rejReason : '' });
    }

    const nextState = workflowStateFromDoc(leave);
    const computed = finalStatusForState(nextState);
    leave.final_status = computed.final_status;
    leave.approval_level = computed.approval_level;
    await leave.save();

    let whatsapp = null;
    if (req.user.role === 'hod' && action === 'approve' && nextState === 'approved') {
      whatsapp = await sendWhatsAppOnHodApproval(leave);
    }

    return res.json({ success: true, leave, whatsapp });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Server error' });
  }
});

// Secure proof view/download
router.get('/:id/proof', authMiddleware, async (req, res) => {
  try {
    const leave = await LeaveRequest.findById(req.params.id);
    if (!leave) return res.status(404).json({ error: 'Leave request not found' });

    if (req.user.role === 'student') {
      if (String(leave.student_id) !== String(req.user.id)) return res.status(403).json({ error: 'Forbidden' });
    } else if (['tg', 'cc', 'hod'].includes(req.user.role)) {
      const scope = scopeFilterForApprover(req.user);
      for (const [k, v] of Object.entries(scope)) {
        if (leave[k] !== v) return res.status(403).json({ error: 'Forbidden' });
      }
    } else if (req.user.role === 'admin') {
      // admin can view all proofs
    } else {
      return res.status(403).json({ error: 'Forbidden' });
    }

    const abs = path.join(__dirname, '..', leave.proof_file);
    return res.sendFile(abs);
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Server error' });
  }
});

module.exports = router;

