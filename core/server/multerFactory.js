const fs = require('fs');
const path = require('path');
const multer = require('multer');

function generateUniqueFilename(originalname) {
  const ext = path.extname(String(originalname || '')).toLowerCase();
  return `${Date.now()}-${Math.round(Math.random() * 1e6)}${ext}`;
}

function createDiskUpload({ resolveDestination, fileFilter, limits = {} }) {
  const storage = multer.diskStorage({
    destination: (req, file, cb) => {
      try {
        const targetDir = typeof resolveDestination === 'function'
          ? resolveDestination(req, file)
          : resolveDestination;
        fs.mkdirSync(targetDir, { recursive: true });
        cb(null, targetDir);
      } catch (err) {
        cb(err);
      }
    },
    filename: (req, file, cb) => {
      cb(null, generateUniqueFilename(file.originalname));
    }
  });

  return multer({
    storage,
    ...(typeof fileFilter === 'function' ? { fileFilter } : {}),
    limits
  });
}

module.exports = {
  generateUniqueFilename,
  createDiskUpload
};
