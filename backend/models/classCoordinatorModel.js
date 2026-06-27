const mongoose = require('mongoose');

const classCoordinatorSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, trim: true, lowercase: true, unique: true },
    password_hash: { type: String, required: true },
    mobile_number: { type: String, trim: true, default: '' },
    department: { type: String, required: true, trim: true },
    year: { type: String, required: true, trim: true },
    role: { type: String, default: 'cc' },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

classCoordinatorSchema.set('toJSON', {
  transform: (_doc, ret) => {
    delete ret.password_hash;
    return ret;
  },
});

module.exports = mongoose.model('ClassCoordinator', classCoordinatorSchema, 'class_coordinators');

