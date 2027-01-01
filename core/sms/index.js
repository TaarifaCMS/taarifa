class SmsManager {
  constructor({ logger } = {}) {
    this.logger = logger ? logger.child('sms') : console;
    this.providers = new Map();
  }

  registerProvider(name, adapter) {
    if (!name || !adapter || typeof adapter.sendCode !== 'function') {
      throw new Error(`Invalid SMS provider "${name}": must implement sendCode({ phone, code, lang })`);
    }
    this.providers.set(String(name), adapter);
  }

  isConfigured() {
    return this.providers.size > 0;
  }

  async sendCode({ phone, code, lang = 'en' }) {
    const cleanPhone = String(phone || '').trim();
    if (!cleanPhone) throw new Error('Phone number is required');

    for (const [name, adapter] of this.providers.entries()) {
      try {
        return await adapter.sendCode({ phone: cleanPhone, code, lang });
      } catch (err) {
        if (this.logger && this.logger.warn) {
          this.logger.warn(`SMS provider "${name}" failed`, { err: err.message });
        }
      }
    }
    throw new Error('No SMS provider configured');
  }
}

module.exports = { SmsManager };
