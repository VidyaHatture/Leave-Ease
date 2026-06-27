const mongoose = require('mongoose');

const adminSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    username: { type: String, required: true, trim: true, unique: true },
    password_hash: { type: String, required: true },
    email: { type: String, trim: true, lowercase: true },
    mobile_number: { type: String, trim: true },
    department: { type: String, trim: true },
    role: { type: String, default: 'admin' },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

adminSchema.set('toJSON', {
  transform: (_doc, ret) => {
    delete ret.password_hash;
    return ret;
  },
});

module.exports = mongoose.model('Admin', adminSchema, 'admins');

