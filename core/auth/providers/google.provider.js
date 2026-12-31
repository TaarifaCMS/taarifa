const userRepo = require('../user.repository');
const settingsService = require('../../settings');
const { BadRequestError } = require('../../server/AppError');
const { checkActiveBan } = require('./banCheck');

function buildGoogleAuthorizeUrl(cfg, redirectUri) {
  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  url.searchParams.set('client_id', cfg.auth_google_client_id);
  url.searchParams.set('redirect_uri', redirectUri);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('scope', 'openid email profile');
  return url.toString();
}

async function handleGoogleCallback(code, redirectUri) {
  const cfg = await settingsService.getSettings();
  if (cfg.auth_google_enabled !== '1' || !cfg.auth_google_client_id || !cfg.auth_google_client_secret) {
    throw new BadRequestError({ code: 'oauth_disabled', params: { provider: 'Google' } });
  }

  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: cfg.auth_google_client_id,
      client_secret: cfg.auth_google_client_secret,
      redirect_uri: redirectUri,
      grant_type: 'authorization_code'
    })
  });
  const tokenData = await tokenRes.json();
  if (!tokenRes.ok || !tokenData.access_token) {
    throw new BadRequestError({ code: 'oauth_token_failed', params: { provider: 'Google' } });
  }

  const profileRes = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
    headers: { Authorization: `Bearer ${tokenData.access_token}` }
  });
  const profile = await profileRes.json();
  if (!profileRes.ok || !profile.id) {
    throw new BadRequestError({ code: 'oauth_token_failed', params: { provider: 'Google' } });
  }

  const user = await userRepo.upsertOAuthUser({
    provider: 'google',
    providerId: profile.id,
    name: profile.name || profile.email,
    email: profile.email || '',
    avatarUrl: profile.picture || ''
  });
  checkActiveBan(user);
  return user;
}

module.exports = { buildGoogleAuthorizeUrl, handleGoogleCallback };
