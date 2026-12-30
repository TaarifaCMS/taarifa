#!/usr/bin/env node
const { createApp } = require('../core/server/app');
const env = require('../core/server/env');
const db = require('../core/database/pool');

createApp()
  .then(({ app, context }) => {
    const server = app.listen(env.port, () => {
      console.log(`[Taarifa] Server running at http://localhost:${env.port} (DB prefix: "${env.db.prefix}")`);
      if (context && context.registry && typeof context.registry.startJobs === 'function') {
        context.registry.startJobs();
      }
      if (context && context.ai && typeof context.ai.startQueueWorker === 'function') {
        context.ai.startQueueWorker();
      }
    });

    let shuttingDown = false;
    async function shutdown(signal) {
      if (shuttingDown) return;
      shuttingDown = true;
      console.log(`[Taarifa] Received ${signal}, shutting down...`);

      const forceExitTimer = setTimeout(() => {
        console.error('[Taarifa] Forced shutdown due to timeout');
        process.exit(1);
      }, 10_000);
      forceExitTimer.unref();

      try {
        if (context && context.registry && typeof context.registry.stopJobs === 'function') {
          await context.registry.stopJobs();
        }
        if (context && context.ai && typeof context.ai.stopQueueWorker === 'function') {
          context.ai.stopQueueWorker();
        }
        await new Promise((resolve) => server.close(() => resolve()));
        if (typeof db.end === 'function') await db.end();
        console.log('[Taarifa] Connections closed, exiting.');
        process.exit(0);
      } catch (err) {
        console.error('[Taarifa] Error during shutdown:', err);
        process.exit(1);
      }
    }

    process.on('SIGINT', () => shutdown('SIGINT'));
    process.on('SIGTERM', () => shutdown('SIGTERM'));
  })
  .catch((err) => {
    console.error('[Taarifa] Critical startup error:', err);
    process.exit(1);
  });
