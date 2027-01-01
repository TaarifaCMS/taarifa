const { createAiManager } = require('../ai');
const aiSettingsService = require('../ai/ai-settings.service');
const { logger, createHttpLoggerMiddleware } = require('../logger');
const SettingsApiController = require('../settings/settings.api.controller');
const AuthApiController = require('../auth/auth.api.controller');
const path = require('path');
const express = require('express');
const session = require('express-session');
const pgSession = require('connect-pg-simple')(session);
const { rateLimit } = require('express-rate-limit');
const env = require('./env');
const brand = require('./brand');
const db = require('../database/pool');
const { createCoreContext } = require('../events');
const { initSettings } = require('../settings');
const { initLanguages } = require('../languages');
const { initCategories } = require('../categories');
const { initMedia } = require('../media');
const { initTrash } = require('../trash');
const { MailerManager } = require('../mailer');
const { SmsManager } = require('../sms');
const cryptoUtils = require('../utils/cryptoSecrets');
const { requireAdminWeb, verifySameOrigin } = require('../auth/auth.middleware');
const authRoutes = require('../auth/auth.routes');
const usersRoutes = require('../auth/users.routes');
const settingsRoutes = require('../settings/settings.routes');
const languagesRoutes = require('../languages/languages.routes');
const categoriesRoutes = require('../categories/categories.routes');
const mediaRoutes = require('../media/media.routes');
const themesRoutes = require('../theme-engine/themes.routes');
const ThemesApiController = require('../theme-engine/themes.api.controller');
const { loadAndMountModules } = require('../module-loader');
const { setupSwaggerAndValidator } = require('../spec/docs-loader');
const siteConfigMiddleware = require('./siteConfig.middleware');
const langPrefixMiddleware = require('./langPrefix.middleware');
const localeMiddleware = require('./locale.middleware');
const redirectMiddleware = require('./redirect.middleware');
const errorMiddleware = require('./error.middleware');
const securityHeadersMiddleware = require('./securityHeaders.middleware');
const { createShellMiddleware } = require('../theme-engine/shell');
const { detectLanguage } = require('../i18n/detectLang');
const { createTranslator } = require('../i18n/translate');

async function createApp(options = {}) {
  const app = express();

  if (process.env.NODE_ENV === 'production' && (!env.sessionSecret || env.sessionSecret === 'change_me_to_a_strong_random_secret')) {
    throw new Error('FATAL: SESSION_SECRET must be set to a strong secret in production.');
  }

  const context = createCoreContext({ db, env, brand });
  initSettings(context);
  initLanguages(context);
  initCategories(context);
  initMedia(context);
  initTrash(context);
  context.ai = createAiManager();
  context.mailer = new MailerManager({ db, settings: context.settings, logger, crypto: cryptoUtils });
  context.sms = new SmsManager({ logger });

  context.logger = logger;
  app.locals.context = context;

  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.set('view engine', 'ejs');
  app.set('views', [
    path.join(process.cwd(), 'themes'),
    process.cwd(),
    path.join(process.cwd(), 'modules'),
    path.join(process.cwd(), 'views')
  ]);

  app.use(securityHeadersMiddleware);
  app.get('/health', async (req, res) => {
    const payload = {
      status: 'ok',
      uptime: Math.floor(process.uptime()),
      db: 'skipped'
    };
    if (!options.skipDbMiddleware && db.pool) {
      try {
        await db.query('SELECT 1');
        payload.db = 'ok';
      } catch (err) {
        logger.child('health').error('Database healthcheck failed', { err });
        return res.status(503).json({
          status: 'error',
          uptime: payload.uptime,
          db: 'unreachable'
        });
      }
    }
    res.status(200).json(payload);
  });
  app.use(createHttpLoggerMiddleware(logger));
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));

  const sessionConfig = {
    secret: env.sessionSecret,
    resave: false,
    saveUninitialized: false,
    rolling: true,
    cookie: {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production' ? 'auto' : false,
      maxAge: 7 * 24 * 60 * 60 * 1000
    }
  };

  if (!options.memorySession && db.pool) {
    sessionConfig.store = new pgSession({
      pool: db.pool,
      tableName: `${env.db.prefix}session`,
      createTableIfMissing: false
    });
  }

  app.use(session(sessionConfig));
  app.use(verifySameOrigin);

  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 20,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (req, res) => {
      const { lang } = detectLanguage(req);
      const { t } = createTranslator(lang);
      const msg = t('errors.too_many_login_attempts');
      res.status(429).json({ code: 'too_many_login_attempts', message: msg, error: msg });
    }
  });
  app.use(['/admin/login', '/api/v1/auth/login', '/api/v1/auth/register', '/api/v1/auth/forgot-password', '/api/v1/auth/reset-password', '/auth/activate', '/auth/login'], authLimiter);

  const commentLimiter = rateLimit({
    windowMs: 10 * 60 * 1000,
    max: 10,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (req, res) => {
      const { lang } = detectLanguage(req);
      const { t } = createTranslator(lang);
      const msg = t('errors.too_many_comments');
      res.status(429).json({ code: 'too_many_comments', message: msg, error: msg });
    }
  });
  app.post('/api/v1/comments', commentLimiter);


  app.use(express.static(path.join(process.cwd(), 'public'), { redirect: false }));

  app.use('/themes/:theme/css', (req, res, next) => {
    if (!/^[a-zA-Z0-9_-]+$/.test(req.params.theme)) return res.status(400).end();
    express.static(path.join(process.cwd(), 'themes', req.params.theme, 'assets/css'))(req, res, next);
  });

  if (!options.skipDbMiddleware) {
    app.use(siteConfigMiddleware);
  }
  app.use(langPrefixMiddleware);
  app.use(localeMiddleware);
  if (!options.skipDbMiddleware) {
    app.use(redirectMiddleware);
  }

  const rootRouter = express.Router();
  const adminRouter = express.Router();
  const publicRouter = express.Router();

  adminRouter.use(authRoutes.adminPublicRouter);
  adminRouter.use(requireAdminWeb);
  adminRouter.use(async (req, res, next) => {
    try {
      const aiCfg = await aiSettingsService.getAiSettings();
      if (res.locals.siteConfig && aiCfg) {
        res.locals.siteConfig.ai_translator_enabled = String(aiCfg.ai_translator_enabled || '0');
        res.locals.siteConfig.ai_seo_enabled = String(aiCfg.ai_seo_enabled || '0');
      }
    } catch (_) {}
    res.locals.adminTopbarItems = [];
    for (const [, renderer] of context.registry.getAll("adminTopbarModules")) {
      if (typeof renderer === "function") {
        const html = renderer({ req, res, locals: res.locals });
        if (html) res.locals.adminTopbarItems.push(html);
      }
    }
    next();
  });

  adminRouter.use(categoriesRoutes.adminRouter);
  adminRouter.use(mediaRoutes.adminRouter);
  adminRouter.use(settingsRoutes.adminRouter);
  adminRouter.use(languagesRoutes.adminRouter);
  adminRouter.use(usersRoutes.adminRouter);
  themesRoutes.registerApi(context);
  context.apiControllers.register('settings.api.controller', SettingsApiController);
  context.apiControllers.register('auth.api.controller', AuthApiController);
  adminRouter.use(themesRoutes.adminRouter);

  publicRouter.use(createShellMiddleware(context));
  publicRouter.use(authRoutes.publicRouter);

  loadAndMountModules({
    app,
    adminRouter,
    publicRouter,
    context,
    modulesDir: options.modulesDir,
    excludeModules: options.excludeModules
  });

  adminRouter.get('/', (req, res) => {
    res.redirect('/admin/categories');
  });

  publicRouter.get('/', (req, res) => {
    res.status(200).send(`<h1>${brand.fullName}</h1><p>Core engine is running. <a href="/admin/login">Admin Panel →</a></p>`);
  });

  setupSwaggerAndValidator(app, context, { modulesDir: options.modulesDir });

  rootRouter.use('/admin', adminRouter);
  rootRouter.use('/', publicRouter);
  app.use('/', rootRouter);
  app.use(errorMiddleware);

  return { app, context };
}

module.exports = { createApp };
