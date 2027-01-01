const path = require('path');
const { createDiskUpload } = require('../server/multerFactory');
const { BadRequestError } = require('../server/AppError');
const { isAllowedMimeForExt } = require('../media/local.adapter');

const AVATAR_EXTS = ['.jpg', '.jpeg', '.png', '.webp', '.gif'];
const avatarUploadMiddleware = createDiskUpload({
  resolveDestination: path.join(process.cwd(), 'public/media/images'),
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (!AVATAR_EXTS.includes(ext) || !isAllowedMimeForExt(ext, file.mimetype)) {
      return cb(new BadRequestError({ code: 'media_unsupported_format', params: { ext } }));
    }
    cb(null, true);
  },
  limits: { fileSize: 3 * 1024 * 1024 }
});
const multer = require('multer');
const avatarUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 3 * 1024 * 1024 } });
const express = require('express');
const webCtrl = require('./auth.web.controller');

const adminPublicRouter = express.Router();
adminPublicRouter.get('/login', webCtrl.loginForm);
adminPublicRouter.post('/login', webCtrl.loginSubmit);
adminPublicRouter.get('/logout', webCtrl.logout);

const publicRouter = express.Router();
publicRouter.get('/auth', webCtrl.authPage);
publicRouter.get('/auth/activate', webCtrl.activateAccount);
publicRouter.get('/profile', webCtrl.profilePage);
function requireReaderForUpload(req, res, next) {
  if (!req.session?.user || !req.session.user.id) {
    return res.status(401).json({ code: 'unauthorized', message: 'Unauthorized' });
  }
  next();
}

publicRouter.post('/auth/profile/avatar', requireReaderForUpload, avatarUploadMiddleware.single('avatar'), webCtrl.uploadAvatar);
publicRouter.post('/api/v1/auth/profile/avatar', avatarUpload.single('avatar'));
publicRouter.get('/auth/google', webCtrl.googleStart);
publicRouter.get('/auth/google/callback', webCtrl.googleCallback);
publicRouter.get('/auth/facebook', webCtrl.facebookStart);
publicRouter.get('/auth/facebook/callback', webCtrl.facebookCallback);
publicRouter.get('/auth/telegram/callback', webCtrl.telegramCallback);

module.exports = {
  adminPublicRouter,
  publicRouter
};
