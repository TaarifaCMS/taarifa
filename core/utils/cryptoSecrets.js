const crypto = require('crypto');
const env = require('../server/env');

const PREFIX = 'enc:v1:';

function getDerivedKey() {
  const rawSecret = process.env.AI_SECRET_KEY || env.sessionSecret;
  if (!rawSecret) {
    throw new Error('[cryptoSecrets] AI_SECRET_KEY or SESSION_SECRET is not set');
  }
  return crypto.createHash('sha256').update(String(rawSecret), 'utf8').digest();
}

function encryptSecret(plainText) {
  const clean = String(plainText || '').trim();
  if (!clean) return '';
  if (clean.startsWith(PREFIX)) return clean;

  const key = getDerivedKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(clean, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return `${PREFIX}${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`;
}

function decryptSecret(cipherText) {
  const raw = String(cipherText || '').trim();
  if (!raw) return '';
  if (!raw.startsWith(PREFIX)) return raw;

  try {
    const parts = raw.slice(PREFIX.length).split(':');
    if (parts.length !== 3) return '';
    const [ivHex, tagHex, dataHex] = parts;
    const key = getDerivedKey();
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(ivHex, 'hex'));
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
    const decrypted = Buffer.concat([decipher.update(Buffer.from(dataHex, 'hex')), decipher.final()]);
    return decrypted.toString('utf8');
  } catch (err) {
    console.warn('[cryptoSecrets] Failed to decrypt secret:', err.message);
    return '';
  }
}

module.exports = { encryptSecret, decryptSecret };
