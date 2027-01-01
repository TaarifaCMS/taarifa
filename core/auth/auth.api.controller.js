const bcrypt = require('bcryptjs');
const readerAuthService = require('./reader-auth.service');
const usersService = require('./users.service');
const userRepo = require('./user.repository');
const { getSiteOrigin } = require('../theme-engine/siteUrl');
const { BadRequestError, ConflictError, UnauthorizedError } = require('../server/AppError');
const { wrapController } = require('../server/asyncHandler');

function getOrigin(req, res) {
  const explicitEnv = String(process.env.SITE_URL || '').trim();
  const explicitDb = String(res.locals?.siteConfig?.site_url || '').trim();
  if (explicitEnv) return explicitEnv.replace(/\/+$/, '');
  if (explicitDb) return explicitDb.replace(/\/+$/, '');
  if (process.env.NODE_ENV === 'production') {
    return '';
  }
  return String(getSiteOrigin(req, res)).replace(/\/+$/, '');
}

const ALLOWED_AVATAR_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);

function regenerateSession(req) {
  return new Promise((resolve, reject) => {
    if (!req.session || typeof req.session.regenerate !== 'function') return resolve();
    req.session.regenerate((err) => (err ? reject(err) : resolve()));
  });
}

const AuthApiController = wrapController({
  async registerReader(req, res) {
    const cfg = res.locals.siteConfig || {};
    if (String(cfg.registration_enabled ?? '1') === '0') {
      throw new BadRequestError({ code: 'reader_registration_disabled' });
    }
    const ctx = req.app?.locals?.context || {};
    const user = await readerAuthService.registerLocal(req.body, {
      activationMode: cfg.user_activation_mode || 'none',
      siteUrl: getOrigin(req, res),
      siteName: cfg.sitename || 'Taarifa CMS',
      mailer: ctx.mailer,
      sms: ctx.sms,
      lang: res.locals.lang || 'en'
    });

    if (user.is_activated) {
      await regenerateSession(req);
      req.session.user = user;
    }
    res.status(201).json(user);
  },

  async loginReader(req, res) {
    if (String(res.locals.siteConfig?.registration_enabled ?? '1') === '0') {
      throw new BadRequestError({ code: 'reader_registration_disabled' });
    }
    const user = await readerAuthService.loginLocal(req.body);
    const fullUser = await userRepo.findById(user.id);
    if (fullUser && fullUser.preferred_lang) {
      user.preferred_lang = fullUser.preferred_lang;
      req.session.lang = fullUser.preferred_lang;
    }
    await regenerateSession(req);
    req.session.user = user;
    res.json(user);
  },

  async logoutReader(req, res) {
    req.session.user = null;
    res.json({ ok: true });
  },

  async forgotPassword(req, res) {
    const cfg = res.locals.siteConfig || {};
    const ctx = req.app?.locals?.context || {};
    const result = await readerAuthService.requestPasswordReset(req.body, {
      siteUrl: getOrigin(req, res),
      siteName: cfg.sitename || 'Taarifa CMS',
      mailer: ctx.mailer,
      sms: ctx.sms,
      lang: res.locals.lang || 'en'
    });
    res.json(result);
  },

  async resetPassword(req, res) {
    const result = await readerAuthService.resetPasswordWithToken(req.body);
    res.json(result);
  },

  async uploadProfileAvatar(req, res) {
    const sessionUser = req.session?.user;
    if (!sessionUser || !sessionUser.id) {
      throw new UnauthorizedError({ code: 'unauthorized' });
    }
    const file = req.file;
    if (!file || !ALLOWED_AVATAR_MIMES.has(file.mimetype)) {
      throw new BadRequestError({ code: 'bad_request' });
    }
    const mediaManager = req.app?.locals?.context?.media;
    if (!mediaManager) {
      throw new BadRequestError({ code: 'bad_request' });
    }
    const uploaded = await mediaManager.upload(file, {
      category: 'images',
      uploadedBy: sessionUser.id
    });
    const updated = await userRepo.updateUserProfile(sessionUser.id, {
      avatarUrl: uploaded.url
    });
    req.session.user = {
      ...sessionUser,
      avatar_url: updated.avatar_url || uploaded.url
    };
    res.json({ ok: true, avatar_url: updated.avatar_url || uploaded.url });
  },

  async updateProfile(req, res) {
    const sessionUser = req.session?.user;
    if (!sessionUser || !sessionUser.id) {
      throw new UnauthorizedError({ code: 'unauthorized' });
    }
    const {
      name, email, phone, avatar_url, bio, current_password, new_password,
      country, city, street, house, website_url, occupation, birth_date, preferred_lang
    } = req.body || {};

    const dbUser = await userRepo.findById(sessionUser.id);
    if (!dbUser) throw new UnauthorizedError({ code: 'unauthorized' });

    const wantsPasswordChange = Boolean(new_password !== undefined && String(new_password).trim());
    const wantsEmailChange = Boolean(
      email !== undefined &&
      String(email).trim().toLowerCase() !== String(dbUser.email || '').trim().toLowerCase()
    );

    if ((wantsPasswordChange || wantsEmailChange) && dbUser.password) {
      const validCurr = Boolean(current_password) && await bcrypt.compare(String(current_password), dbUser.password);
      if (!validCurr) {
        throw new BadRequestError({ code: 'current_password_required' });
      }
    }

    if (email !== undefined && String(email).trim()) {
      const cleanEmail = String(email).trim().toLowerCase();
      if (!cleanEmail.includes('@')) throw new BadRequestError({ code: 'auth_invalid_email' });
      const existing = await userRepo.findByEmailOrPhone(cleanEmail);
      if (existing && existing.id !== sessionUser.id) {
        throw new ConflictError({ code: 'auth_email_exists' });
      }
    }

    if (phone !== undefined && String(phone).trim()) {
      const cleanPhone = userRepo.normalizePhone(phone);
      if (!cleanPhone) throw new BadRequestError({ code: 'auth_invalid_phone' });
      const existing = await userRepo.findByEmailOrPhone(cleanPhone);
      if (existing && existing.id !== sessionUser.id) {
        throw new ConflictError({ code: 'auth_phone_exists' });
      }
    }

    if (website_url !== undefined && String(website_url).trim()) {
      const rawSite = String(website_url).trim();
      if (!/^https?:\/\//i.test(rawSite)) {
        throw new BadRequestError({ code: 'bad_request' });
      }
    }

    let passwordHash = null;
    if (new_password !== undefined && String(new_password).trim()) {
      if (String(new_password).length < 8) {
        throw new BadRequestError({ code: 'password_too_short' });
      }
      passwordHash = await bcrypt.hash(String(new_password), 10);
    }

    const updated = await userRepo.updateUserProfile(sessionUser.id, {
      name,
      email,
      phone,
      avatarUrl: avatar_url,
      bio,
      passwordHash,
      country,
      city,
      street,
      house,
      websiteUrl: website_url,
      occupation,
      birthDate: birth_date,
      preferredLang: preferred_lang
    });

    if (passwordHash) {
      if (req.session && typeof req.session.destroy === 'function') {
        await new Promise((resolve) => req.session.destroy(() => resolve()));
      }
      return res.json(updated);
    }

    if (updated.preferred_lang) {
      req.session.lang = updated.preferred_lang;
    }
    req.session.user = {
      ...sessionUser,
      name: updated.name,
      email: updated.email || '',
      phone: updated.phone || '',
      avatar_url: updated.avatar_url || '',
      bio: updated.bio || '',
      preferred_lang: updated.preferred_lang || ''
    };
    res.json(updated);
  },

  async verifyProfileContact(req, res) {
    const sessionUser = req.session?.user;
    if (!sessionUser || !sessionUser.id) {
      throw new UnauthorizedError({ code: 'unauthorized' });
    }
    const user = await userRepo.findById(sessionUser.id);
    if (!user) throw new UnauthorizedError({ code: 'unauthorized' });

    const cfg = res.locals.siteConfig || {};
    const ctx = req.app?.locals?.context || {};
    const isSmsOnly = !user.email && Boolean(user.phone);
    const token = readerAuthService.generateVerificationToken(isSmsOnly);
    await userRepo.setActivationToken(user.id, token, new Date(Date.now() + 24 * 60 * 60 * 1000));

    const sent = await readerAuthService.dispatchVerification({
      user,
      token,
      siteUrl: getOrigin(req, res),
      siteName: cfg.sitename || 'Taarifa CMS',
      mailer: ctx.mailer,
      sms: ctx.sms,
      lang: res.locals.lang || 'en'
    });
    res.json({ ok: true, channel: sent.channel });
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
