const settingsService = require('./index');
const { wrapController } = require('../server/asyncHandler');

const SettingsApiController = wrapController({
  async getSiteSettings(req, res) {
    res.json(settingsService.maskSecretSettings(await settingsService.getSettings()));
  },

  async updateSiteSettings(req, res) {
    res.json(settingsService.maskSecretSettings(await settingsService.updateSettings(req.body)));
  }
});

module.exports = SettingsApiController;
