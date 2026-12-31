const crypto = require('crypto');
const userRepo = require('../user.repository');
const settingsService = require('../../settings');
const { BadRequestError, UnauthorizedError } = require('../../server/AppError');
const { checkActiveBan } = require('./banCheck');

const TELEGRAM_AUTH_MAX_AGE_SEC = 24 * 60 * 60;

async function handleTelegramAuth(tgData) {
  const cfg = await settingsService.getSettings();
  if (cfg.auth_telegram_enabled !== '1' || !cfg.auth_telegram_bot_token) {
    throw new BadRequestError({ code: 'oauth_disabled', params: { provider: 'Telegram' } });
  }

  const { hash, ...fields } = tgData || {};
  if (typeof hash !== 'string' || !/^[0-9a-f]{64}$/i.test(hash) || !fields.id) {
    throw new UnauthorizedError({ code: 'oauth_telegram_invalid_signature' });
  }

  const checkString = Object.keys(fields)
    .sort()
    .map((k) => `${k}=${fields[k]}`)
    .join('\n');

  const secretKey = crypto.createHash('sha256').update(cfg.auth_telegram_bot_token).digest();
  const computedHash = crypto.createHmac('sha256', secretKey).update(checkString).digest();
  const providedHash = Buffer.from(hash, 'hex');

  if (computedHash.length !== providedHash.length || !crypto.timingSafeEqual(computedHash, providedHash)) {
    throw new UnauthorizedError({ code: 'oauth_telegram_invalid_signature' });
  }

  const authDate = Number(fields.auth_date);
  const nowSec = Math.floor(Date.now() / 1000);
  if (!Number.isFinite(authDate) || Math.abs(nowSec - authDate) > TELEGRAM_AUTH_MAX_AGE_SEC) {
    throw new UnauthorizedError({ code: 'oauth_telegram_invalid_signature' });
  }

  const fullName = [tgData.first_name, tgData.last_name].filter(Boolean).join(' ') || tgData.username || 'Telegram User';
  const user = await userRepo.upsertOAuthUser({
    provider: 'telegram',
    providerId: tgData.id,
    name: fullName,
    avatarUrl: tgData.photo_url || ''
  });
  checkActiveBan(user);
  return user;
}

module.exports = { handleTelegramAuth };
