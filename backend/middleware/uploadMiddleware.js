const fs = require('fs');
const path = require('path');
const multer = require('multer');

const uploadRoot = path.join(__dirname, '..', 'uploads', 'leave-proofs');

function ensureUploadDir() {
  if (!fs.existsSync(uploadRoot)) fs.mkdirSync(uploadRoot, { recursive: true });
}

const storage = multer.diskStorage({
  destination: function destination(req, file, cb) {
    ensureUploadDir();
    cb(null, uploadRoot);
  },
  filename: function filename(req, file, cb) {
    const safeOriginal = (file.originalname || 'proof').replace(/[^\w.\-]+/g, '_');
    const ext = path.extname(safeOriginal) || '';
    const base = path.basename(safeOriginal, ext);
    cb(null, `${Date.now()}_${base}${ext}`);
  },
});

function fileFilter(req, file, cb) {
  const allowed = new Set([
    'application/pdf',
    'image/jpeg',
    'image/png',
  ]);
  if (!allowed.has(file.mimetype)) {
    return cb(new Error('Only PDF, JPG, PNG files are allowed.'));
  }
  cb(null, true);
}

const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: 2 * 1024 * 1024 },
});

module.exports = upload;

