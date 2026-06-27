require('dotenv').config();

const express = require('express');
const path = require('path');
const cors = require('cors');
const morgan = require('morgan');

const connectDB = require('./config/db');
const authRoutes = require('./routes/authRoutes');
const leaveRoutes = require('./routes/leaveRoutes');

const app = express();

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(morgan('dev'));

// Block access to backend source when serving frontend
app.use((req, res, next) => {
  if (req.path.startsWith('/backend')) return res.status(404).end();
  return next();
});

// Serve the existing frontend (HTML/CSS/JS) without modifying it
app.use(express.static(path.join(__dirname, '..')));

// Serve uploaded proofs
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'index.html'));
});

app.use('/api/auth', authRoutes);
app.use('/api/leaves', leaveRoutes);

// Basic error handler (incl. multer fileFilter errors)
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  const msg = err && err.message ? err.message : 'Server error';
  const isMulter = msg.toLowerCase().includes('only pdf') || msg.toLowerCase().includes('file too large');
  return res.status(isMulter ? 400 : 500).json({ error: msg });
});

const port = Number(process.env.PORT || 5000);

connectDB()
  .then(() => {
    app.listen(port, () => {
      // eslint-disable-next-line no-console
      console.log(`Server running at http://localhost:${port}`);
    });
  })
  .catch((err) => {
    // eslint-disable-next-line no-console
    console.error('Mongo connection failed:', err.message || err);
    process.exit(1);
  });

