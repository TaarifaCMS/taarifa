const express = require('express');
const { requireRole } = require('../auth/auth.middleware');
const { getLanguagesOverview } = require('./index');
const { renderAdminPage } = require('../theme-engine/viewRenderer');
const { wrapController } = require('../server/asyncHandler');

const DEFAULT_LAYOUT_SLOTS = [
  { value: 'header_top', label: 'Header Top' },
  { value: 'header_nav', label: 'Header Nav' },
  { value: 'left', label: 'Left Sidebar' },
  { value: 'right', label: 'Right Sidebar' },
  { value: 'center_top', label: 'Center Top' },
  { value: 'center_bottom', label: 'Center Bottom' },
  { value: 'footer', label: 'Footer' }
];

const ctrl = wrapController({
  async languagesPage(req, res) {
    const overview = await getLanguagesOverview();
    renderAdminPage(req, res, 'pages/languages/index', {
      activeTab: 'languages',
      ...overview,
      layoutSlots: DEFAULT_LAYOUT_SLOTS
    });
  }
});

const adminRouter = express.Router();
adminRouter.get('/languages', requireRole('admin'), ctrl.languagesPage);

module.exports = { adminRouter };
