const mongoose = require('mongoose');

async function connectDB() {
  const uri =
    process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/leave_management_system';

  mongoose.set('strictQuery', true);
  await mongoose.connect(uri, { dbName: 'leave_management_system' });
  // eslint-disable-next-line no-console
  console.log('MongoDB connected');
}

module.exports = connectDB;

