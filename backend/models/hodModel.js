const mongoose = require('mongoose');

const hodSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, trim: true, lowercase: true, unique: true },
    password_hash: { type: String, required: true },
    mobile_number: { type: String, trim: true, default: '' },
    department: { type: String, required: true, trim: true },
    role: { type: String, default: 'hod' },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

hodSchema.set('toJSON', {
  transform: (_doc, ret) => {
    delete ret.password_hash;
    return ret;
  },
});

module.exports = mongoose.model('Hod', hodSchema, 'hods');

