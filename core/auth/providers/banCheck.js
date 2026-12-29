const { ForbiddenError } = require('../../server/AppError');

function checkActiveBan(user) {
  if (!user) return;
  const customReason = String(user.ban_reason || '').trim();
  if (Number(user.block) === 1) {
    throw new ForbiddenError({
      code: customReason ? 'account_banned_forever_reason' : 'account_banned_forever',
      params: { reason: customReason }
    });
  }
  if (user.banned_until && new Date(user.banned_until) > new Date()) {
    throw new ForbiddenError({
      code: customReason ? 'account_banned_until_reason' : 'account_banned_until',
      params: {
        until: new Date(user.banned_until).toISOString(),
        reason: customReason
      }
    });
  }
}

module.exports = { checkActiveBan };
