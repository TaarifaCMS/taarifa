const userRepo = require('../user.repository');
const settingsService = require('../../settings');
const { BadRequestError } = require('../../server/AppError');
const { checkActiveBan } = require('./banCheck');

const FACEBOOK_GRAPH_VERSION = 'v27.0';

function buildFacebookAuthorizeUrl(cfg, redirectUri) {
  const url = new URL(`https://www.facebook.com/${FACEBOOK_GRAPH_VERSION}/dialog/oauth`);
  url.searchParams.set('client_id', cfg.auth_facebook_app_id);
  url.searchParams.set('redirect_uri', redirectUri);
  url.searchParams.set('scope', 'email,public_profile');
  return url.toString();
}

async function handleFacebookCallback(code, redirectUri) {
  const cfg = await settingsService.getSettings();
  if (cfg.auth_facebook_enabled !== '1' || !cfg.auth_facebook_app_id || !cfg.auth_facebook_app_secret) {
    throw new BadRequestError({ code: 'oauth_disabled', params: { provider: 'Facebook' } });
  }

  const tokenUrl = new URL(`https://graph.facebook.com/${FACEBOOK_GRAPH_VERSION}/oauth/access_token`);
  tokenUrl.searchParams.set('client_id', cfg.auth_facebook_app_id);
  tokenUrl.searchParams.set('client_secret', cfg.auth_facebook_app_secret);
  tokenUrl.searchParams.set('redirect_uri', redirectUri);
  tokenUrl.searchParams.set('code', code);

  const tokenRes = await fetch(tokenUrl);
  const tokenData = await tokenRes.json();
  if (!tokenRes.ok || !tokenData.access_token) {
    throw new BadRequestError({ code: 'oauth_token_failed', params: { provider: 'Facebook' } });
  }

  const profileUrl = new URL(`https://graph.facebook.com/${FACEBOOK_GRAPH_VERSION}/me`);
  profileUrl.searchParams.set('fields', 'id,name,email,picture.type(large)');
  profileUrl.searchParams.set('access_token', tokenData.access_token);

  const profileRes = await fetch(profileUrl);
  const profile = await profileRes.json();
  if (!profileRes.ok || !profile.id) {
    throw new BadRequestError({ code: 'oauth_token_failed', params: { provider: 'Facebook' } });
  }

  const user = await userRepo.upsertOAuthUser({
    provider: 'facebook',
    providerId: profile.id,
    name: profile.name || 'Facebook User',
    email: profile.email || '',
    avatarUrl: profile.picture?.data?.url || ''
  });
  checkActiveBan(user);
  return user;
}

module.exports = { buildFacebookAuthorizeUrl, handleFacebookCallback };
