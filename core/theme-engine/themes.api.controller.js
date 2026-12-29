const themesService = require('./themes.service');
const { wrapController } = require('../server/asyncHandler');
const { BadRequestError } = require('../server/AppError');

const ThemesApiController = wrapController({
  async activateTheme(req, res) {
    await themesService.activateTheme(req.params.theme);
    res.json({ ok: true, active_theme: req.params.theme });
  },

  async getThemeFile(req, res) {
    const filePath = String(req.query.filePath || req.query.file || '');
    res.json(await themesService.getThemeFile(req.params.theme, filePath));
  },

  async saveThemeFile(req, res) {
    const { filePath, content } = req.body || {};
    res.json(await themesService.saveThemeFile(req.params.theme, String(filePath || ''), String(content ?? '')));
  },

  async cloneTheme(req, res) {
    const { sourceTheme, targetTheme } = req.body || {};
    await themesService.cloneTheme(String(sourceTheme || ''), String(targetTheme || ''));
    res.json({ ok: true, theme: targetTheme });
  },

  async exportThemeZip(req, res) {
    const buf = await themesService.exportThemeZip(req.params.theme);
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="taarifa-theme-${req.params.theme}.zip"`);
    res.send(buf);
  },

  async importThemeZip(req, res) {
    const uploaded = Array.isArray(req.files) ? req.files[0] : req.file;
    if (!uploaded || !uploaded.buffer) {
      throw new BadRequestError({ code: 'theme_zip_missing' });
    }
    const rawName = String(req.body?.themeName || uploaded.originalname?.replace(/\.zip$/i, '') || '').trim();
    await themesService.importThemeZip(uploaded.buffer, rawName);
    res.json({ ok: true, theme: rawName });
  }
});

module.exports = ThemesApiController;
