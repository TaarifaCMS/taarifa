const bcrypt = require('bcryptjs');
const userRepo = require('../user.repository');
const { checkActiveBan } = require('./banCheck');
const {
  BadRequestError,
  ConflictError,
  TooManyRequestsError,
  UnauthorizedError
} = require('../../server/AppError');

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

async function registerLocal({ name, email = '', phone = '', password }) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanPhone = userRepo.normalizePhone(phone);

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

  const passwordHash = await bcrypt.hash(password, 10);
  const cleanName = String(name || '').trim() || cleanEmail.split('@')[0] || cleanPhone;
  return userRepo.createLocalUser({
    name: cleanName,
    email: cleanEmail,
    phone: cleanPhone,
    passwordHash
  });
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

  return {
    id: user.id,
    name: user.name,
    username: user.username,
    email: user.email || '',
    phone: user.phone || '',
    role: user.role || 'reader',
    auth_provider: user.auth_provider || 'local',
    avatar_url: user.avatar_url || ''
  };
}

module.exports = { registerLocal, loginLocal };
