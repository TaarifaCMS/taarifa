const express = require('express');
const { renderAdminPage } = require('../theme-engine/viewRenderer');
const { wrapController } = require('../server/asyncHandler');

const adminRouter = express.Router();

adminRouter.get('/categories', wrapController(async (req, res) => {
  const extension = String(req.query.extension || 'articles').trim().toLowerCase() || 'articles';
  const categories = await req.app.locals.context.categories.listAll(extension);
  renderAdminPage(req, res, 'pages/categories/index', {
    activeTab: 'categories',
    extension,
    categories
  });
}));

module.exports = { adminRouter };
