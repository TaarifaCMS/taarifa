const readerAuthService = require('./reader-auth.service');
const settingsService = require('../settings');
const usersService = require('./users.service');
const { wrapController } = require('../server/asyncHandler');
const { ForbiddenError } = require('../server/AppError');

async function ensureRegistrationEnabled() {
  const cfg = await settingsService.getSettings();
  if (String(cfg.registration_enabled ?? '1') === '0') {
    throw new ForbiddenError({ code: 'reader_registration_disabled' });
  }
}

const AuthApiController = wrapController({
  async registerReader(req, res) {
    await ensureRegistrationEnabled();
    const user = await readerAuthService.registerLocal(req.body);
    req.session.user = user;
    res.status(201).json(user);
  },

  async loginReader(req, res) {
    await ensureRegistrationEnabled();
    const user = await readerAuthService.loginLocal(req.body);
    req.session.user = user;
    res.json(user);
  },

  async logoutReader(req, res) {
    req.session.user = null;
    res.json({ ok: true });
  },

  async listUsers(req, res) {
    res.json(await usersService.listUsers(req.session?.adminUser, 200));
  },

  async updateUserRole(req, res) {
    res.json(await usersService.updateUserModeration(req.session?.adminUser, req.params.id, req.body));
  },

  async patchUserRole(req, res) {
    res.json(await usersService.updateUserModeration(req.session?.adminUser, req.params.id, req.body));
  },

  async deleteUser(req, res) {
    await usersService.deleteUser(req.session?.adminUser, req.params.id);
    res.json({ ok: true });
  }
});

module.exports = AuthApiController;
