const userRepo = require('./user.repository');
const crypto = require('crypto');
const adminAuthService = require('./admin-auth.service');
const readerAuthService = require('./reader-auth.service');
const { renderThemePage } = require('../theme-engine/viewRenderer');
const { getSiteOrigin } = require('../theme-engine/siteUrl');
const { wrapController } = require('../server/asyncHandler');

const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_MAX_ATTEMPTS = 5;
const LOGIN_MAX_MAP_SIZE = 5000;
const loginAttempts = new Map();

function pruneExpiredAttempts(map, now = Date.now()) {
  for (const [k, entry] of map) {
    if (now - entry.firstAt > LOGIN_WINDOW_MS) {
      map.delete(k);
    }
  }
  if (map.size >= LOGIN_MAX_MAP_SIZE) {
    const firstKey = map.keys().next().value;
    if (firstKey !== undefined) map.delete(firstKey);
  }
}

function getLoginAttemptKey(req, username) {
  const ip = req.ip || req.headers['x-forwarded-for'] || 'unknown';
  return `${String(username || '').trim().toLowerCase()}|${ip}`;
}

function checkLoginRateLimit(key) {
  const entry = loginAttempts.get(key);
  if (!entry) return { blocked: false };
  if (Date.now() - entry.firstAt > LOGIN_WINDOW_MS) {
    loginAttempts.delete(key);
    return { blocked: false };
  }
  return { blocked: entry.count >= LOGIN_MAX_ATTEMPTS };
}

function recordFailedLogin(key) {
  const now = Date.now();
  if (loginAttempts.size >= LOGIN_MAX_MAP_SIZE) {
    pruneExpiredAttempts(loginAttempts, now);
  }
  const entry = loginAttempts.get(key);
  if (!entry || now - entry.firstAt > LOGIN_WINDOW_MS) {
    loginAttempts.set(key, { count: 1, firstAt: now });
  } else {
    entry.count += 1;
  }
}

function getBaseUrl(req, res) {
  return String(process.env.SITE_URL || getSiteOrigin(req, res)).replace(/\/+$/, '');
}

function saveSession(req) {
  return new Promise((resolve, reject) => {
    req.session.save((err) => (err ? reject(err) : resolve()));
  });
}

function isRegistrationDisabled(res) {
  return String(res.locals.siteConfig?.registration_enabled ?? '1') === '0';
}

function formatOAuthError(res, err) {
  if (err && err.code) {
    const params = { ...(err.params || {}) };
    if (params.until && typeof res.locals.formatDateTime === 'function') {
      params.until = res.locals.formatDateTime(params.until);
    }
    const key = `errors.${err.code}`;
    const translated = res.locals.t(key, params);
    if (translated !== key) return translated;
  }
  return err?.message || res.locals.t('errors.internal_error');
}

function regenerateSessionWithUser(req, sessionKey, userData) {
  return new Promise((resolve, reject) => {
    const preserved = {
      adminUser: req.session.adminUser,
      user: req.session.user,
      lang: userData?.ui_lang || req.session.lang
    };
    req.session.regenerate((err) => {
      if (err) return reject(err);
      if (preserved.adminUser) req.session.adminUser = preserved.adminUser;
      if (preserved.user) req.session.user = preserved.user;
      if (preserved.lang) req.session.lang = preserved.lang;
      req.session[sessionKey] = userData;
      req.session.save((saveErr) => (saveErr ? reject(saveErr) : resolve()));
    });
  });
}

module.exports = wrapController({
  loginForm(req, res) {
    if (req.session?.adminUser) return res.redirect('/admin');
    res.render('admin/layouts/auth', { ...res.locals, error: null });
  },

  async loginSubmit(req, res) {
    const { username, password } = req.body;
    const attemptKey = getLoginAttemptKey(req, username);
    if (checkLoginRateLimit(attemptKey).blocked) {
      return res.status(429).render('admin/layouts/auth', {
        ...res.locals,
        error: res.locals.t('errors.too_many_login_attempts')
      });
    }

    const user = await adminAuthService.authenticate(username, password);
    if (!user) {
      recordFailedLogin(attemptKey);
      return res.status(401).render('admin/layouts/auth', {
        ...res.locals,
        error: res.locals.t('errors.invalid_credentials')
      });
    }

    loginAttempts.delete(attemptKey);
    await regenerateSessionWithUser(req, 'adminUser', user);
    res.redirect('/admin');
  },

  logout(req, res) {
    req.session.destroy(() => res.redirect('/admin/login'));
  },

  authPage(req, res) {
    if (isRegistrationDisabled(res) || req.session?.user) {
      return res.redirect('/');
    }
    renderThemePage(req, res, 'auth', {
      pageTitle: res.locals.buildPageTitle(res.locals.t('public.auth_title')),
      oauthError: req.query.error || null,
      authNotice: req.query.notice || null,
      resetToken: req.query.reset_token || '',
      siteOrigin: getBaseUrl(req, res),
      hideSidebars: true
    });
  },

  async activateAccount(req, res) {
    const token = String(req.query.token || '').trim();
    if (!token) {
      return res.redirect('/auth?error=' + encodeURIComponent(res.locals.t('errors.invalid_activation_token')));
    }
    try {
      const mode = res.locals.siteConfig?.user_activation_mode || 'self';
      const user = await readerAuthService.activateAccountByToken(token, mode);
      const noticeKey = user.is_activated
        ? 'public.auth_activated_success'
        : 'public.auth_verified_await_admin';
      if (req.session?.user && req.session.user.id === user.id) {
        req.session.user = { ...req.session.user, ...user };
        return res.redirect('/profile?verified=1');
      }
      return res.redirect('/auth?notice=' + encodeURIComponent(res.locals.t(noticeKey)));
    } catch (err) {
      return res.redirect('/auth?error=' + encodeURIComponent(formatOAuthError(res, err)));
    }
  },

  async uploadAvatar(req, res) {
    if (!req.session?.user || !req.session.user.id) {
      return res.status(401).json({ code: 'unauthorized', message: 'Unauthorized' });
    }
    if (!req.file) {
      return res.status(400).json({ code: 'media_file_required', message: 'File required' });
    }
    const avatarUrl = `/media/images/${req.file.filename}`;
    await userRepo.updateUserProfile(req.session.user.id, { avatarUrl });
    req.session.user = { ...req.session.user, avatar_url: avatarUrl };
    return res.json({ ok: true, avatar_url: avatarUrl });
  },

  async profilePage(req, res) {
    if (!req.session?.user || !req.session.user.id) {
      return res.redirect('/auth');
    }
    const profile = await userRepo.findById(req.session.user.id);
    if (!profile) {
      req.session.user = null;
      return res.redirect('/auth');
    }
    renderThemePage(req, res, 'profile', {
      pageTitle: res.locals.buildPageTitle(res.locals.t('public.profile_title')),
      profile,
      verifiedBanner: req.query.verified === '1',
      hideSidebars: true
    });
  },

  async googleStart(req, res) {
    if (isRegistrationDisabled(res)) return res.redirect('/');
    const cfg = res.locals.siteConfig;
    if (cfg.auth_google_enabled !== '1' || !cfg.auth_google_client_id) {
      return res.redirect('/auth?error=' + encodeURIComponent(res.locals.t('errors.oauth_disabled', { provider: 'Google' })));
    }
    const state = crypto.randomBytes(16).toString('hex');
    req.session.oauthState = state;
    await saveSession(req);
    const redirectUri = `${getBaseUrl(req, res)}/auth/google/callback`;
    const authUrl = new URL(readerAuthService.buildGoogleAuthorizeUrl(cfg, redirectUri));
    authUrl.searchParams.set('state', state);
    res.redirect(authUrl.toString());
  },

  async googleCallback(req, res) {
    if (isRegistrationDisabled(res)) return res.redirect('/');
    try {
      const expectedState = req.session.oauthState;
      delete req.session.oauthState;
      if (!expectedState || req.query.state !== expectedState) {
        return res.redirect('/auth?error=' + encodeURIComponent(res.locals.t('errors.oauth_invalid_state')));
      }
      if (req.query.error || !req.query.code) {
        const providerMsg = req.query.error_description || res.locals.t('errors.oauth_token_failed', { provider: 'Google' });
        return res.redirect('/auth?error=' + encodeURIComponent(String(providerMsg)));
      }
      const redirectUri = `${getBaseUrl(req, res)}/auth/google/callback`;
      const readerUser = await readerAuthService.handleGoogleCallback(req.query.code, redirectUri);
      await regenerateSessionWithUser(req, 'user', readerUser);
      res.redirect('/');
    } catch (err) {
      res.redirect('/auth?error=' + encodeURIComponent(formatOAuthError(res, err)));
    }
  },

  async facebookStart(req, res) {
    if (isRegistrationDisabled(res)) return res.redirect('/');
    const cfg = res.locals.siteConfig;
    if (cfg.auth_facebook_enabled !== '1' || !cfg.auth_facebook_app_id) {
      return res.redirect('/auth?error=' + encodeURIComponent(res.locals.t('errors.oauth_disabled', { provider: 'Facebook' })));
    }
    const state = crypto.randomBytes(16).toString('hex');
    req.session.oauthState = state;
    await saveSession(req);
    const redirectUri = `${getBaseUrl(req, res)}/auth/facebook/callback`;
    const authUrl = new URL(readerAuthService.buildFacebookAuthorizeUrl(cfg, redirectUri));
    authUrl.searchParams.set('state', state);
    res.redirect(authUrl.toString());
  },

  async facebookCallback(req, res) {
    if (isRegistrationDisabled(res)) return res.redirect('/');
    try {
      const expectedState = req.session.oauthState;
      delete req.session.oauthState;
      if (!expectedState || req.query.state !== expectedState) {
        return res.redirect('/auth?error=' + encodeURIComponent(res.locals.t('errors.oauth_invalid_state')));
      }
      if (req.query.error || !req.query.code) {
        const providerMsg = req.query.error_description || res.locals.t('errors.oauth_token_failed', { provider: 'Facebook' });
        return res.redirect('/auth?error=' + encodeURIComponent(String(providerMsg)));
      }
      const redirectUri = `${getBaseUrl(req, res)}/auth/facebook/callback`;
      const readerUser = await readerAuthService.handleFacebookCallback(req.query.code, redirectUri);
      await regenerateSessionWithUser(req, 'user', readerUser);
      res.redirect('/');
    } catch (err) {
      res.redirect('/auth?error=' + encodeURIComponent(formatOAuthError(res, err)));
    }
  },

  async telegramCallback(req, res) {
    if (isRegistrationDisabled(res)) return res.redirect('/');
    try {
      const readerUser = await readerAuthService.handleTelegramAuth(req.query);
      await regenerateSessionWithUser(req, 'user', readerUser);
      res.redirect('/');
    } catch (err) {
      res.redirect('/auth?error=' + encodeURIComponent(formatOAuthError(res, err)));
    }
  }
});
