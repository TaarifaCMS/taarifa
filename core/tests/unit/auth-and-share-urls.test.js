const fs = require('fs');
const path = require('path');
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const yaml = require('js-yaml');
const { buildGoogleAuthorizeUrl } = require('../../auth/providers/google.provider');
const { buildFacebookAuthorizeUrl } = require('../../auth/providers/facebook.provider');
const { handleTelegramAuth } = require('../../auth/providers/telegram.provider');
const settingsService = require('../../settings');
const configRepo = require('../../settings/config.repository');
const userRepo = require('../../auth/user.repository');
const crypto = require('crypto');

const ROOT = path.resolve(__dirname, '../../..');
const THEMES_DIR = path.join(ROOT, 'themes');
const THEMES = fs.readdirSync(THEMES_DIR).filter((name) => {
  const dir = path.join(THEMES_DIR, name);
  return fs.statSync(dir).isDirectory() && fs.existsSync(path.join(dir, 'pages', 'article.ejs'));
});

describe('OAuth, Auth Spec & Share URLs', () => {
  it('builds valid full Google OAuth authorize URL', () => {
    const raw = buildGoogleAuthorizeUrl(
      { auth_google_client_id: 'gid-123' },
      'https://news.example.com/auth/google/callback'
    );
    const url = new URL(raw);
    assert.equal(url.origin, 'https://accounts.google.com');
    assert.equal(url.pathname, '/o/oauth2/v2/auth');
    assert.equal(url.searchParams.get('client_id'), 'gid-123');
    assert.equal(url.searchParams.get('redirect_uri'), 'https://news.example.com/auth/google/callback');
    assert.equal(url.searchParams.get('response_type'), 'code');
    assert.equal(url.searchParams.get('scope'), 'openid email profile');
  });

  it('builds valid full Facebook OAuth authorize URL', () => {
    const raw = buildFacebookAuthorizeUrl(
      { auth_facebook_app_id: 'fb-123' },
      'https://news.example.com/auth/facebook/callback'
    );
    const url = new URL(raw);
    assert.equal(url.origin, 'https://www.facebook.com');
    assert.match(url.pathname, /^\/v\d+\.\d+\/dialog\/oauth$/);
    assert.equal(url.searchParams.get('client_id'), 'fb-123');
    assert.equal(url.searchParams.get('redirect_uri'), 'https://news.example.com/auth/facebook/callback');
    assert.equal(url.searchParams.get('scope'), 'email,public_profile');
  });

  it('keeps full share URLs and Telegram widget URL across all themes', () => {
    for (const theme of THEMES) {
      const articleTpl = fs.readFileSync(path.join(ROOT, 'themes', theme, 'pages', 'article.ejs'), 'utf8');
      assert.match(articleTpl, /https:\/\/t\.me\/share\/url\?url=/, `${theme}: Telegram share URL`);
      assert.match(articleTpl, /https:\/\/api\.whatsapp\.com\/send\?text=/, `${theme}: WhatsApp share URL`);
      assert.match(articleTpl, /https:\/\/www\.facebook\.com\/sharer\/sharer\.php\?u=/, `${theme}: Facebook share URL`);
      assert.match(articleTpl, /https:\/\/twitter\.com\/intent\/tweet\?url=/, `${theme}: X/Twitter share URL`);

      const authTpl = fs.readFileSync(path.join(ROOT, 'themes', theme, 'pages', 'auth.ejs'), 'utf8');
      assert.match(authTpl, /https:\/\/telegram\.org\/js\/telegram-widget\.js\?22/, `${theme}: Telegram widget src`);
      assert.match(authTpl, /data-auth-url="<%= tgAuthUrl %>"/, `${theme}: Telegram absolute data-auth-url`);

      const logoTpl = fs.readFileSync(path.join(ROOT, 'themes', theme, 'partials', 'position-modules', 'site_logo.ejs'), 'utf8');
      assert.match(logoTpl, /xmlns="http:\/\/www\.w3\.org\/2000\/svg"/, `${theme}: SVG xmlns`);
    }

    const adminLogoTpl = fs.readFileSync(path.join(ROOT, 'admin/partials/ui/brand-logo.ejs'), 'utf8');
    assert.match(adminLogoTpl, /xmlns="http:\/\/www\.w3\.org\/2000\/svg"/, 'admin brand-logo SVG xmlns');
  });

  it('strips secrets from public siteConfig, masks them for admin, and preserves masked values on update', async () => {
    const raw = {
      sitename: 'Taarifa',
      auth_google_client_id: 'public-gid',
      auth_google_client_secret: 'secret-g',
      auth_facebook_app_secret: 'secret-f',
      auth_telegram_bot_token: '123:secret-t',
      ai_api_key: 'enc:secret-ai'
    };

    const stripped = settingsService.stripSecretSettings(raw);
    assert.equal(stripped.sitename, 'Taarifa');
    assert.equal(stripped.auth_google_client_id, 'public-gid');
    assert.equal('auth_google_client_secret' in stripped, false);
    assert.equal('auth_facebook_app_secret' in stripped, false);
    assert.equal('auth_telegram_bot_token' in stripped, false);
    assert.equal('ai_api_key' in stripped, false);

    const masked = settingsService.maskSecretSettings({ ...raw, ai_api_key: '' });
    assert.equal(masked.auth_google_client_secret, '••••••••');
    assert.equal(masked.auth_facebook_app_secret, '••••••••');
    assert.equal(masked.auth_telegram_bot_token, '••••••••');
    assert.equal(masked.ai_api_key, '');

    const origGetAll = configRepo.getAllAsMap;
    const origUpsert = configRepo.upsertMany;
    let savedPayload = null;
    configRepo.getAllAsMap = async () => ({ ...raw });
    configRepo.upsertMany = async (entries) => { savedPayload = entries; };

    try {
      await settingsService.updateSettings({
        sitename: 'Updated',
        auth_google_client_secret: '••••••••',
        auth_facebook_app_secret: 'new-secret-f',
        auth_telegram_bot_token: '••••••••',
        ai_api_key: ''
      });
      assert.equal(savedPayload.sitename, 'Updated');
      assert.equal('auth_google_client_secret' in savedPayload, false);
      assert.equal('auth_telegram_bot_token' in savedPayload, false);
      assert.equal(savedPayload.auth_facebook_app_secret, 'new-secret-f');
      assert.equal(savedPayload.ai_api_key, '');
    } finally {
      configRepo.getAllAsMap = origGetAll;
      configRepo.upsertMany = origUpsert;
    }
  });

  it('uses full token and userinfo endpoints in Google and Facebook providers', () => {
    const googleSrc = fs.readFileSync(path.join(ROOT, 'core/auth/providers/google.provider.js'), 'utf8');
    assert.match(googleSrc, /https:\/\/oauth2\.googleapis\.com\/token/);
    assert.match(googleSrc, /https:\/\/www\.googleapis\.com\/oauth2\/v2\/userinfo/);

    const fbSrc = fs.readFileSync(path.join(ROOT, 'core/auth/providers/facebook.provider.js'), 'utf8');
    assert.match(fbSrc, /https:\/\/graph\.facebook\.com\/\$\{FACEBOOK_GRAPH_VERSION\}\/oauth\/access_token/);
    assert.match(fbSrc, /https:\/\/graph\.facebook\.com\/\$\{FACEBOOK_GRAPH_VERSION\}\/me/);
  });

  it('allows phone-only login and registration in auth OpenAPI spec', () => {
    const spec = yaml.load(fs.readFileSync(path.join(ROOT, 'core/auth/spec/auth.openapi.yaml'), 'utf8'));
    const regSchema = spec.paths['/auth/register'].post.requestBody.content['application/json'].schema;
    const loginSchema = spec.paths['/auth/login'].post.requestBody.content['application/json'].schema;

    assert.ok(regSchema.properties.phone, 'register schema should define phone');
    assert.ok(!regSchema.required.includes('email'), 'register schema must not require email');
    assert.ok(regSchema.required.includes('password'), 'register schema should require password');

    assert.ok(loginSchema.properties.phone, 'login schema should define phone');
    assert.ok(!loginSchema.required.includes('email'), 'login schema must not require email');
    assert.ok(loginSchema.required.includes('password'), 'login schema should require password');
  });

  it('validates Telegram signature and auth_date freshness safely', async () => {
    const botToken = '123456:TEST-TOKEN';
    const origGetSettings = settingsService.getSettings;
    const origUpsert = userRepo.upsertOAuthUser;

    settingsService.getSettings = async () => ({
      auth_telegram_enabled: '1',
      auth_telegram_bot_token: botToken
    });
    userRepo.upsertOAuthUser = async (payload) => ({ id: 42, ...payload, block: 0 });

    const sign = (fields) => {
      const checkString = Object.keys(fields).sort().map((k) => `${k}=${fields[k]}`).join('\n');
      const secretKey = crypto.createHash('sha256').update(botToken).digest();
      return crypto.createHmac('sha256', secretKey).update(checkString).digest('hex');
    };

    try {
      await assert.rejects(
        () => handleTelegramAuth({ id: '99' }),
        /oauth_telegram_invalid_signature|Недействительная|Invalid/i
      );

      const staleFields = { id: '99', first_name: 'Old', auth_date: String(Math.floor(Date.now() / 1000) - 200000) };
      await assert.rejects(
        () => handleTelegramAuth({ ...staleFields, hash: sign(staleFields) }),
        /oauth_telegram_invalid_signature|Недействительная|Invalid/i
      );

      const freshFields = { id: '99', first_name: 'Ada', auth_date: String(Math.floor(Date.now() / 1000)) };
      const user = await handleTelegramAuth({ ...freshFields, hash: sign(freshFields) });
      assert.equal(user.provider, 'telegram');
      assert.equal(user.name, 'Ada');
    } finally {
      settingsService.getSettings = origGetSettings;
      userRepo.upsertOAuthUser = origUpsert;
    }
  });
});
