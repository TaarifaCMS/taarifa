const { BadRequestError } = require('../server/AppError');
const { wrapController } = require('../server/asyncHandler');
const settingsService = require('./index');

const SettingsApiController = wrapController({
  async getSiteSettings(req, res) {
    const data = await settingsService.getSettings();
    res.json(settingsService.maskSecretSettings(data));
  },

  async updateSiteSettings(req, res) {
    const updated = await settingsService.updateSettings(req.body || {});
    res.json(settingsService.maskSecretSettings(updated));
  },

  async sendTestEmail(req, res) {
    const to = String(req.body?.to || req.session?.adminUser?.email || '').trim();
    if (!to || !to.includes('@')) {
      throw new BadRequestError({ code: 'auth_invalid_email' });
    }
    const mailer = req.app?.locals?.context?.mailer;
    if (!mailer) {
      throw new BadRequestError({ code: 'smtp_not_configured' });
    }
    const cfg = await settingsService.getSettings();
    try {
      await mailer.send({
        to,
        subject: `${cfg.sitename || 'Taarifa CMS'} — SMTP Test`,
        text: `SMTP connection test succeeded for ${cfg.sitename || 'Taarifa CMS'}.`,
        html: `<p><strong>${cfg.sitename || 'Taarifa CMS'}</strong> — SMTP connection test succeeded.</p>`
      });
    } catch (err) {
      throw new BadRequestError({
        code: 'smtp_send_failed',
        message: err && err.message ? err.message : 'SMTP send failed'
      });
    }
    res.json({ ok: true, to });
  }
});

module.exports = SettingsApiController;
