const mongoose = require('mongoose');

const timelineSchema = new mongoose.Schema(
  {
    role: { type: String, enum: ['tg', 'cc', 'hod'], required: true },
    action: { type: String, enum: ['approved', 'rejected'], required: true },
    by: { type: String, required: true },
    at: { type: Date, default: Date.now },
    rejection_reason: { type: String, default: '' },
  },
  { _id: false }
);

const leaveRequestSchema = new mongoose.Schema(
  {
    student_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true },
    en_no: { type: String, required: true, trim: true },

    reason: { type: String, required: true, trim: true },
    from_date: { type: Date, required: true },
    to_date: { type: Date, required: true },
    reporting_date: { type: Date, required: true },
    number_of_days: { type: Number, required: true, min: 1 },
    leave_type: { type: String, enum: ['Pre Leave', 'Post Leave'], required: true },

    proof_file: { type: String, required: true },

    teacher_guardian_status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending' },
    coordinator_status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending' },
    hod_status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending' },

    final_status: { type: String, required: true },
    approval_level: { type: String, required: true },

    rejection_reason: { type: String, default: '' },
    rejected_by: { type: String, default: '' },

    approval_timeline: { type: [timelineSchema], default: [] },

    // Snapshot fields to support dashboard filtering without extra joins
    student_name: { type: String, trim: true },
    roll_no: { type: String, trim: true },
    student_year: { type: String, trim: true },
    student_batch: { type: String, trim: true },
    student_department: { type: String, trim: true },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

module.exports = mongoose.model('LeaveRequest', leaveRequestSchema, 'leave_requests');

