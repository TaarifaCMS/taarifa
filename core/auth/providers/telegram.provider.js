const crypto = require('crypto');
const userRepo = require('../user.repository');
const settingsService = require('../../settings');
const { BadRequestError, UnauthorizedError } = require('../../server/AppError');
const { checkActiveBan } = require('./banCheck');

async function handleTelegramAuth(tgData) {
  const cfg = await settingsService.getSettings();
  if (cfg.auth_telegram_enabled !== '1' || !cfg.auth_telegram_bot_token) {
    throw new BadRequestError({ code: 'oauth_disabled', params: { provider: 'Telegram' } });
  }

  const { hash, ...fields } = tgData;
  const checkString = Object.keys(fields)
    .sort()
    .map((k) => `${k}=${fields[k]}`)
    .join('\n');

  const secretKey = crypto.createHash('sha256').update(cfg.auth_telegram_bot_token).digest();
  const computedHash = crypto.createHmac('sha256', secretKey).update(checkString).digest('hex');

  if (computedHash !== hash) {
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
