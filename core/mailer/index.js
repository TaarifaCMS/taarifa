const nodemailer = require('nodemailer');

class MailerManager {
  constructor({ db, settings, logger, crypto }) {
    this.db = db;
    this.settings = settings;
    this.logger = logger ? logger.child('mailer') : console;
    this.crypto = crypto;
    this.transports = new Map();
  }

  registerTransport(name, adapter) {
    if (!name || !adapter || typeof adapter.send !== 'function') {
      throw new Error(`Invalid mail transport adapter "${name}": must implement send(message)`);
    }
    this.transports.set(String(name), adapter);
  }

  async getSmtpConfig() {
    const cfg = await this.settings.getAll();
    const enabled = String(cfg.smtp_enabled ?? '0') === '1';
    const host = String(cfg.smtp_host || '').trim();
    const port = Number(cfg.smtp_port || 587);
    const secure = String(cfg.smtp_secure ?? (port === 465 ? '1' : '0')) === '1';
    const user = String(cfg.smtp_user || '').trim();
    const rawPass = String(cfg.smtp_pass || '');
    const pass = rawPass && this.crypto && typeof this.crypto.decryptSecret === 'function'
      ? this.crypto.decryptSecret(rawPass)
      : rawPass;
    const fromName = String(cfg.smtp_from_name || cfg.sitename || 'Taarifa CMS').trim();
    const fromEmail = String(cfg.smtp_from_email || user || 'noreply@localhost').trim();

    return { enabled, host, port, secure, user, pass, fromName, fromEmail };
  }

  async isConfigured() {
    if (this.transports.size > 0) return true;
    const smtp = await this.getSmtpConfig();
    return smtp.enabled && Boolean(smtp.host);
  }

  async send({ to, subject, html, text }) {
    const recipient = String(to || '').trim();
    if (!recipient) {
      throw new Error('Recipient email is required');
    }

    for (const [name, adapter] of this.transports.entries()) {
      try {
        return await adapter.send({ to: recipient, subject, html, text });
      } catch (err) {
        if (this.logger && this.logger.warn) {
          this.logger.warn(`Custom mail transport "${name}" failed, falling back to SMTP`, { err: err.message });
        }
      }
    }

    const smtp = await this.getSmtpConfig();
    if (!smtp.enabled || !smtp.host) {
      throw new Error('SMTP mail transport is disabled or not configured');
    }

    const transporter = nodemailer.createTransport({
      host: smtp.host,
      port: smtp.port,
      secure: smtp.secure,
      auth: smtp.user ? { user: smtp.user, pass: smtp.pass } : undefined,
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
    });

    const fromHeader = smtp.fromName
      ? `"${smtp.fromName.replace(/"/g, '')}" <${smtp.fromEmail}>`
      : smtp.fromEmail;

    const info = await transporter.sendMail({
      from: fromHeader,
      to: recipient,
      subject: String(subject || ''),
      text: String(text || ''),
      html: String(html || ''),
    });

    if (this.logger && this.logger.info) {
      this.logger.info(`Email sent to ${recipient}`, { messageId: info.messageId });
    }
    return { ok: true, messageId: info.messageId };
  }
}

module.exports = { MailerManager };
