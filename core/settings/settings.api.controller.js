const settingsService = require('./index');
const { wrapController } = require('../server/asyncHandler');

const SettingsApiController = wrapController({
  async getSiteSettings(req, res) {
    res.json(await settingsService.getSettings());
  },

  async updateSiteSettings(req, res) {
    res.json(await settingsService.updateSettings(req.body));
  }
});

module.exports = SettingsApiController;
