const mongoose = require('mongoose');

const teacherGuardianSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, trim: true, lowercase: true, unique: true },
    password_hash: { type: String, required: true },
    mobile_number: { type: String, trim: true, default: '' },
    department: { type: String, required: true, trim: true },
    year: { type: String, required: true, trim: true },
    batch: { type: String, required: true, trim: true },
    role: { type: String, default: 'tg' },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

teacherGuardianSchema.set('toJSON', {
  transform: (_doc, ret) => {
    delete ret.password_hash;
    return ret;
  },
});

module.exports = mongoose.model('TeacherGuardian', teacherGuardianSchema, 'teacher_guardians');

