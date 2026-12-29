const configuratorService = require('./configurator.service');
const presetsService = require('./presets.service');
const { wrapController } = require('../../core/server/asyncHandler');
const { BadRequestError } = require('../../core/server/AppError');

const ConfiguratorApiController = wrapController({
  async listPositionModules(req, res) {
    res.json(await configuratorService.listPositionModules(res.locals.currentLang || 'en'));
  },

  async updatePositionModule(req, res) {
    res.json(await configuratorService.updatePositionModule(req.params.id, req.body));
  },

  async listPresets(req, res) {
    const lang = res.locals?.currentLang || 'en';
    const activeCode = res.locals?.siteConfig?.active_config_preset || '';
    res.json(presetsService.listPresets(lang, activeCode));
  },

  async updatePresetJson(req, res) {
    res.json(await presetsService.updateCustomPresetJson(req.params.code, req.body?.json));
  },

  async savePreset(req, res) {
    res.json(await presetsService.saveCurrentAsPreset(req.body || {}));
  },

  async applyPreset(req, res) {
    res.json(await presetsService.applyPreset(req.params.code));
  },

  async installPreset(req, res) {
    res.json(await presetsService.downloadAndInstallPreset(req.params.code));
  },

  async exportConfigZip(req, res) {
    const { filename, buffer } = await presetsService.exportCurrentToZip();
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(buffer);
  },

  async importConfigZip(req, res) {
    const uploaded = Array.isArray(req.files) ? req.files[0] : req.file;
    if (!uploaded || !uploaded.buffer) {
      throw new BadRequestError({ code: 'invalid_zip_archive' });
    }
    res.json(await presetsService.importPresetFromZip(uploaded.buffer, true));
  }
});

module.exports = ConfiguratorApiController;
