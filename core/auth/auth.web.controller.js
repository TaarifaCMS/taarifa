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
      siteOrigin: getBaseUrl(req, res),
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
