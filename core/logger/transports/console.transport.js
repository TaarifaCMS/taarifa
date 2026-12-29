const LEVEL_COLORS = {
  debug: '\x1b[36m',
  info: '\x1b[32m',
  warn: '\x1b[33m',
  error: '\x1b[31m'
};
const RESET = '\x1b[0m';

class ConsoleTransport {
  constructor({ isProd = process.env.NODE_ENV === 'production' } = {}) {
    this.name = 'console';
    this.isProd = isProd;
  }

  write(entry) {
    if (process.env.NODE_ENV === 'test' && entry.level !== 'error') {
      return;
    }
    if (this.isProd) {
      const line = JSON.stringify(entry);
      if (entry.level === 'error') process.stderr.write(line + '\n');
      else process.stdout.write(line + '\n');
      return;
    }

    const color = LEVEL_COLORS[entry.level] || '';
    const time = entry.timestamp.slice(11, 23);
    const scopeStr = entry.scope ? `[${entry.scope}] ` : '';
    const reqStr = entry.requestId ? ` (req:${entry.requestId})` : '';
    const metaStr = entry.meta && Object.keys(entry.meta).length > 0
      ? ' ' + JSON.stringify(entry.meta)
      : '';
    const formatted = `${time} ${color}${entry.level.toUpperCase()}${RESET} ${scopeStr}${entry.message}${reqStr}${metaStr}`;

    if (entry.level === 'error') console.error(formatted);
    else if (entry.level === 'warn') console.warn(formatted);
    else console.log(formatted);
  }
}

module.exports = ConsoleTransport;
