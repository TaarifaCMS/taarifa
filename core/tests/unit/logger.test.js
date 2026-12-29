const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { LoggerManager } = require('../../logger');

describe('Core Logger & Transport Contract', () => {
  it('filters by log level, redacts sensitive fields and writes structured entries', () => {
    const tmpLogs = fs.mkdtempSync(path.join(os.tmpdir(), 'taarifa-logs-'));
    try {
      const lm = new LoggerManager({ level: 'warn', logsDir: tmpLogs });
      const captured = [];
      lm.registerTransport('memory', {
        write(entry) {
          captured.push(entry);
        }
      });

      lm.info('Should be filtered out', { user: 'alice' });
      lm.child('auth').warn('Failed login attempt', {
        email: 'admin@example.com',
        password: 'SuperSecretPassword123',
        api_key: 'sk-live-999'
      });

      assert.equal(captured.length, 1);
      assert.equal(captured[0].level, 'warn');
      assert.equal(captured[0].scope, 'auth');
      assert.equal(captured[0].meta.password, '***REDACTED***');
      assert.equal(captured[0].meta.api_key, '***REDACTED***');
      assert.equal(captured[0].meta.email, 'admin@example.com');
    } finally {
      fs.rmSync(tmpLogs, { recursive: true, force: true });
    }
  });

  it('safely catches failing external transports without crashing and cleans up old logs', async () => {
    const tmpLogs = fs.mkdtempSync(path.join(os.tmpdir(), 'taarifa-logs-'));
    try {
      const lm = new LoggerManager({ level: 'info', retentionDays: 7, logsDir: tmpLogs });
      lm.registerTransport('broken-elastic', {
        write() {
          throw new Error('Elasticsearch cluster unreachable');
        }
      });

      assert.doesNotThrow(() => {
        lm.error('Critical event with broken external transport');
      });

      const oldFile = path.join(tmpLogs, 'taarifa-2020-01-01.log');
      fs.writeFileSync(oldFile, '{"level":"info"}\n', 'utf8');
      const oldDate = new Date(Date.now() - 20 * 24 * 60 * 60 * 1000);
      fs.utimesSync(oldFile, oldDate, oldDate);

      const res = await lm.cleanupLogs(7);
      assert.equal(res.summary.file.deletedFiles, 1);
      assert.equal(fs.existsSync(oldFile), false);
    } finally {
      fs.rmSync(tmpLogs, { recursive: true, force: true });
    }
  });
});
