const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const userRepo = require('../user.repository');
const { checkActiveBan } = require('./banCheck');
const {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  TooManyRequestsError,
  UnauthorizedError
} = require('../../server/AppError');

const MIN_PASSWORD_LENGTH = 8;
const READER_LOGIN_WINDOW_MS = 15 * 60 * 1000;
const READER_LOGIN_MAX_ATTEMPTS = 5;
const READER_LOGIN_MAX_MAP_SIZE = 5000;
const readerLoginAttempts = new Map();

function pruneExpiredReaderAttempts(now = Date.now()) {
  for (const [k, entry] of readerLoginAttempts) {
    if (now - entry.firstAt > READER_LOGIN_WINDOW_MS) {
      readerLoginAttempts.delete(k);
    }
  }
  if (readerLoginAttempts.size >= READER_LOGIN_MAX_MAP_SIZE) {
    const firstKey = readerLoginAttempts.keys().next().value;
    if (firstKey !== undefined) readerLoginAttempts.delete(firstKey);
  }
}

function checkReaderRateLimit(normKey) {
  const entry = readerLoginAttempts.get(normKey);
  if (!entry) return;
  if (Date.now() - entry.firstAt > READER_LOGIN_WINDOW_MS) {
    readerLoginAttempts.delete(normKey);
    return;
  }
  if (entry.count >= READER_LOGIN_MAX_ATTEMPTS) {
    throw new TooManyRequestsError({ code: 'too_many_login_attempts' });
  }
}

function recordReaderFailure(normKey) {
  const now = Date.now();
  if (readerLoginAttempts.size >= READER_LOGIN_MAX_MAP_SIZE) {
    pruneExpiredReaderAttempts(now);
  }
  const entry = readerLoginAttempts.get(normKey);
  if (!entry || now - entry.firstAt > READER_LOGIN_WINDOW_MS) {
    readerLoginAttempts.set(normKey, { count: 1, firstAt: now });
  } else {
    entry.count += 1;
  }
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function generateVerificationToken() {
  return crypto.randomBytes(32).toString('hex');
}

async function dispatchVerification({ user, token, siteUrl, siteName, mailer, sms, lang = 'en' }) {
  const cleanUrl = String(siteUrl || '').replace(/\/+$/, '');
  if (user.email && mailer && (await mailer.isConfigured())) {
    if (process.env.NODE_ENV === 'production' && !cleanUrl) {
      throw new BadRequestError({ code: 'site_url_required_in_production' });
    }
    const verifyLink = `${cleanUrl}/auth/activate?token=${encodeURIComponent(token)}`;
    await mailer.send({
      to: user.email,
      subject: `${siteName} — Account Activation`,
      text: `Hello ${user.name}! Please activate your account by opening this link: ${verifyLink}`,
      html: `<p>Hello <strong>${escapeHtml(user.name)}</strong>!</p><p>Please activate your account on <strong>${escapeHtml(siteName)}</strong> by clicking the link below:</p><p><a href="${verifyLink}">${verifyLink}</a></p>`
    });
    return { channel: 'email' };
  }
  if (user.phone && sms && sms.isConfigured()) {
    await sms.sendCode({ phone: user.phone, code: token, lang });
    return { channel: 'sms' };
  }
  return { channel: 'admin' };
}

async function registerLocal(
  { name, email = '', phone = '', password },
  { activationMode = 'none', siteUrl = '', siteName = 'Taarifa CMS', mailer = null, sms = null, lang = 'en' } = {}
) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanPhone = userRepo.normalizePhone(phone);

  if (!password || String(password).length < MIN_PASSWORD_LENGTH) {
    throw new BadRequestError({ code: 'password_too_short' });
  }
  if (!cleanEmail && !cleanPhone) {
    throw new BadRequestError({ code: 'auth_contact_required' });
  }
  if (cleanEmail && !cleanEmail.includes('@')) {
    throw new BadRequestError({ code: 'auth_invalid_email' });
  }
  if (phone && String(phone).trim() && !cleanPhone) {
    throw new BadRequestError({ code: 'auth_invalid_phone' });
  }

  if (cleanEmail) {
    const byEmail = await userRepo.findByEmailOrPhone(cleanEmail);
    if (byEmail) throw new ConflictError({ code: 'auth_email_exists' });
  }
  if (cleanPhone) {
    const byPhone = await userRepo.findByEmailOrPhone(cleanPhone);
    if (byPhone) throw new ConflictError({ code: 'auth_phone_exists' });
  }

  const mode = ['none', 'self', 'admin'].includes(activationMode) ? activationMode : 'none';
  const requiresActivation = mode !== 'none';
  const isSmsOnly = !cleanEmail && Boolean(cleanPhone);
  const activationToken = requiresActivation ? generateVerificationToken(isSmsOnly) : null;
  const activationExpiresAt = requiresActivation ? new Date(Date.now() + 24 * 60 * 60 * 1000) : null;

  const passwordHash = await bcrypt.hash(password, 10);
  const cleanName = String(name || '').trim() || cleanEmail.split('@')[0] || cleanPhone;
  const user = await userRepo.createLocalUser({
    name: cleanName,
    email: cleanEmail,
    phone: cleanPhone,
    passwordHash,
    isActivated: !requiresActivation,
    activationToken,
    activationExpiresAt
  });

  let deliveryChannel = 'none';
  if (requiresActivation && activationToken) {
    try {
      const sent = await dispatchVerification({ user, token: activationToken, siteUrl, siteName, mailer, sms, lang });
      deliveryChannel = sent.channel;
    } catch (_) {
      deliveryChannel = 'admin';
    }
  }

  return {
    ...user,
    activation_mode: mode,
    verification_channel: deliveryChannel
  };
}

async function activateAccountByToken(token, activationMode = 'self') {
  const user = await userRepo.findByActivationToken(token);
  if (!user) {
    throw new BadRequestError({ code: 'invalid_activation_token' });
  }
  const activateNow = activationMode !== 'admin';
  return userRepo.confirmUserVerification(user.id, {
    activateNow,
    verifyEmail: Boolean(user.email),
    verifyPhone: Boolean(user.phone) && !user.email
  });
}

async function requestPasswordReset({ login }, { siteUrl = '', siteName = 'Taarifa CMS', mailer = null, sms = null, lang = 'en' } = {}) {
  const cleanLogin = String(login || '').trim();
  if (!cleanLogin) {
    throw new BadRequestError({ code: 'auth_contact_required' });
  }
  const user = await userRepo.findByEmailOrPhone(cleanLogin);
  if (!user) {
    return { sent: true };
  }

  const canSendEmail = Boolean(user.email && !user.email.endsWith('@oauth.local') && mailer && (await mailer.isConfigured()));
  const canSendSms = Boolean(user.phone && sms && sms.isConfigured());
  if (!canSendEmail && !canSendSms) {
    return { sent: true };
  }

  const token = generateVerificationToken();
  const expiresAt = new Date(Date.now() + 60 * 60 * 1000);
  await userRepo.setResetToken(user.id, token, expiresAt);

  const cleanUrl = String(siteUrl || '').replace(/\/+$/, '');
  if (canSendEmail) {
    if (process.env.NODE_ENV === 'production' && !cleanUrl) {
      throw new BadRequestError({ code: 'site_url_required_in_production' });
    }
    const resetLink = `${cleanUrl}/auth?reset_token=${encodeURIComponent(token)}`;
    await mailer.send({
      to: user.email,
      subject: `${siteName} — Password Recovery`,
      text: `Hello! Reset your password using this link (valid for 1 hour): ${resetLink}`,
      html: `<p>Hello <strong>${escapeHtml(user.name)}</strong>!</p><p>Click the link below to set a new password on <strong>${escapeHtml(siteName)}</strong> (valid for 1 hour):</p><p><a href="${resetLink}">${resetLink}</a></p>`
    });
  } else if (canSendSms) {
    await sms.sendCode({ phone: user.phone, code: token, lang });
  }

  return { sent: true };
}

async function resetPasswordWithToken({ token, password }) {
  if (!password || String(password).length < MIN_PASSWORD_LENGTH) {
    throw new BadRequestError({ code: 'password_too_short' });
  }
  const user = await userRepo.findByResetToken(token);
  if (!user) {
    throw new BadRequestError({ code: 'invalid_reset_token' });
  }
  const passwordHash = await bcrypt.hash(String(password), 10);
  await userRepo.completePasswordReset(user.id, passwordHash);
  return { ok: true };
}

async function loginLocal({ email = '', phone = '', password }) {
  const loginKey = String(email || '').trim() || String(phone || '').trim();
  if (!loginKey) {
    throw new BadRequestError({ code: 'auth_contact_required' });
  }

  const normKey = loginKey.toLowerCase();
  checkReaderRateLimit(normKey);

  const user = await userRepo.findByEmailOrPhone(loginKey);
  if (!user || !user.password) {
    recordReaderFailure(normKey);
    throw new UnauthorizedError({ code: 'auth_invalid_login' });
  }

  const isValid = await bcrypt.compare(password, user.password);
  if (!isValid) {
    recordReaderFailure(normKey);
    throw new UnauthorizedError({ code: 'auth_invalid_login' });
  }

  readerLoginAttempts.delete(normKey);
  checkActiveBan(user);

  if (user.is_activated === false) {
    throw new ForbiddenError({ code: 'account_not_activated' });
  }

  await userRepo.updateLastVisit(user.id);

  return {
    id: user.id,
    name: user.name,
    username: user.username,
    email: user.email || '',
    phone: user.phone || '',
    role: user.role || 'reader',
    auth_provider: user.auth_provider || 'local',
    avatar_url: user.avatar_url || '',
    bio: user.bio || ''
  };
}

module.exports = {
  registerLocal,
  loginLocal,
  activateAccountByToken,
  requestPasswordReset,
  resetPasswordWithToken,
  dispatchVerification,
  generateVerificationToken
};
