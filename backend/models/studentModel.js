const mongoose = require('mongoose');

const studentSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    username: { type: String, required: true, trim: true, unique: true },
    password_hash: { type: String, required: true },

    en_no: { type: String, required: true, trim: true, unique: true },
    roll_no: { type: String, required: true, trim: true },

    email: { type: String, required: true, trim: true, lowercase: true },
    mobile_no: { type: String, required: true, trim: true },
    parent_whatsapp_number: { type: String, required: true, trim: true },

    year: { type: String, required: true, trim: true },
    department: { type: String, required: true, trim: true },
    batch: { type: String, required: true, trim: true },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

studentSchema.set('toJSON', {
  transform: (_doc, ret) => {
    delete ret.password_hash;
    return ret;
  },
});

module.exports = mongoose.model('Student', studentSchema, 'students');

