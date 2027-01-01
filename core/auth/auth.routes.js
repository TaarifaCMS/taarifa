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
publicRouter.get('/auth/google', webCtrl.googleStart);
publicRouter.get('/auth/google/callback', webCtrl.googleCallback);
publicRouter.get('/auth/facebook', webCtrl.facebookStart);
publicRouter.get('/auth/facebook/callback', webCtrl.facebookCallback);
publicRouter.get('/auth/telegram/callback', webCtrl.telegramCallback);

module.exports = {
  adminPublicRouter,
  publicRouter
};
