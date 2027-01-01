const fsSync = require('fs');
const { sanitizeSvgContent } = require('./svgSanitizer');
const path = require('path');
const express = require('express');
const { createDiskUpload } = require('../server/multerFactory');
const { BadRequestError } = require('../server/AppError');
const { detectCategoryByExt, isAllowedMimeForExt } = require('./local.adapter');
const { renderAdminPage } = require('../theme-engine/viewRenderer');
const { wrapController } = require('../server/asyncHandler');

const IMAGE_UPLOAD_EXTS = ['.jpg', '.jpeg', '.png', '.gif', '.webp', '.avif', '.svg'];

const uploadImageMiddleware = createDiskUpload({
  resolveDestination: path.join(process.cwd(), 'public/images/uploads'),
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!IMAGE_UPLOAD_EXTS.includes(ext) || !isAllowedMimeForExt(ext, file.mimetype)) {
      return cb(new BadRequestError({ code: 'media_unsupported_format', params: { ext } }));
    }
    cb(null, true);
  },
  limits: { fileSize: 15 * 1024 * 1024 }
});

const uploadMediaMiddleware = createDiskUpload({
  resolveDestination: (req, file) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const cat = detectCategoryByExt(ext);
    if (!cat) {
      throw new BadRequestError({ code: 'media_unsupported_format', params: { ext } });
    }
    return path.join(process.cwd(), 'public/media', cat);
  },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const cat = detectCategoryByExt(ext);
    if (!cat || !isAllowedMimeForExt(ext, file.mimetype)) {
      return cb(new BadRequestError({ code: 'media_unsupported_format', params: { ext } }));
    }
    cb(null, true);
  },
  limits: { fileSize: 200 * 1024 * 1024 }
});

const ctrl = wrapController({
  async mediaPage(req, res) {
    const files = await req.app.locals.context.media.listFiles();
    renderAdminPage(req, res, 'pages/media/index', {
      activeTab: 'media',
      files
    });
  },
  uploadImage(req, res) {
    if (!req.file) throw new BadRequestError({ code: 'media_file_required' });
    if (path.extname(req.file.filename).toLowerCase() === '.svg' && req.file.path) {
      fsSync.writeFileSync(req.file.path, sanitizeSvgContent(fsSync.readFileSync(req.file.path, 'utf8')), 'utf8');
    }
    res.json({ url: `/images/uploads/${req.file.filename}` });
  },
  uploadMedia(req, res) {
    if (!req.file) throw new BadRequestError({ code: 'media_file_required' });
    if (path.extname(req.file.filename).toLowerCase() === '.svg' && req.file.path) {
      fsSync.writeFileSync(req.file.path, sanitizeSvgContent(fsSync.readFileSync(req.file.path, 'utf8')), 'utf8');
    }
    const ext = path.extname(req.file.originalname).toLowerCase();
    const cat = detectCategoryByExt(ext) || 'images';
    res.json({
      url: `/media/${cat}/${req.file.filename}`,
      category: cat,
      filename: req.file.filename
    });
  }
});

const adminRouter = express.Router();
adminRouter.get('/media', ctrl.mediaPage);
adminRouter.post('/upload-image', uploadImageMiddleware.single('image'), ctrl.uploadImage);
adminRouter.post('/upload-media', uploadMediaMiddleware.single('file'), ctrl.uploadMedia);

module.exports = { adminRouter };
