const express = require('express');
const { requireRole } = require('./auth.middleware');
const usersService = require('./users.service');
const { renderAdminPage } = require('../theme-engine/viewRenderer');
const { wrapController } = require('../server/asyncHandler');

const ctrl = wrapController({
  async usersPage(req, res) {
    const users = await usersService.listUsers(req.session?.adminUser, 200);
    renderAdminPage(req, res, 'pages/users/index', {
      activeTab: 'users',
      users
    });
  }
});

const adminRouter = express.Router();
adminRouter.get('/users', requireRole('admin', 'moderator'), ctrl.usersPage);

module.exports = { adminRouter };
