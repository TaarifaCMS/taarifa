const { EventEmitter } = require('node:events');

class ExtensionRegistry {
  constructor() {
    this._collections = new Map();
    this._maps = new Map();
    this._jobs = [];
  }

  add(namespace, key, handler) {
    if (!this._collections.has(namespace)) {
      this._collections.set(namespace, new Map());
    }
    this._collections.get(namespace).set(key, handler);
  }

  getAll(namespace) {
    return this._collections.get(namespace) || new Map();
  }

  registerJob(name, { start, stop }) {
    this._jobs.push({ name, start, stop });
  }

  startJobs() {
    for (const job of this._jobs) {
      if (typeof job.start === 'function') job.start();
    }
  }

  async stopJobs() {
    for (const job of this._jobs) {
      if (typeof job.stop === 'function') await job.stop();
    }
  }
}

class ServiceContainer {
  constructor() {
    this._services = new Map();
  }

  register(name, contract) {
    if (!name || !contract || typeof contract !== 'object') {
      throw new Error(`Invalid service contract for "${name}"`);
    }
    this._services.set(name, Object.freeze({ ...contract }));
  }

  get(name) {
    return this._services.get(name) || null;
  }

  has(name) {
    return this._services.has(name);
  }
}

function createCoreContext({ db, env, brand }) {
  const events = new EventEmitter();
  events.setMaxListeners(50);

  return {
    db,
    env,
    brand,
    events,
    registry: new ExtensionRegistry(),
    services: new ServiceContainer(),
    apiControllers: new ServiceContainer(),
    categories: null,
    media: null,
    settings: null,
    languages: null,
    mailer: null,
    sms: null
  };
}

module.exports = {
  ExtensionRegistry,
  ServiceContainer,
  createCoreContext
};
