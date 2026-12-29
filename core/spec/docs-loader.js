const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');
const swaggerUi = require('swagger-ui-express');
const OpenApiValidator = require('express-openapi-validator');
const { requireAdminApi, requireRole } = require('../auth/auth.middleware');

const ROOT_DIR = path.resolve(__dirname, '../..');
const CORE_SPEC_DIR = __dirname;
const DEFAULT_MODULES_DIR = path.join(ROOT_DIR, 'modules');

function collectSpecFiles(modulesDir = DEFAULT_MODULES_DIR, activeModules = null) {
  const files = [];

  const coreRoot = path.join(ROOT_DIR, 'core');
  if (fs.existsSync(coreRoot)) {
    for (const d of fs.readdirSync(coreRoot, { withFileTypes: true })) {
      if (!d.isDirectory() || d.name === 'spec') continue;
      const sDir = path.join(coreRoot, d.name, 'spec');
      if (!fs.existsSync(sDir)) continue;
      for (const f of fs.readdirSync(sDir).sort()) {
        if (f.endsWith('.openapi.yaml') || f.endsWith('.yaml')) files.push(path.join(sDir, f));
      }
    }
  }

  if (fs.existsSync(CORE_SPEC_DIR)) {
    for (const f of fs.readdirSync(CORE_SPEC_DIR).sort()) {
      if (f !== 'base.openapi.yaml' && (f.endsWith('.openapi.yaml') || f.endsWith('.yaml'))) {
        files.push(path.join(CORE_SPEC_DIR, f));
      }
    }
  }

  const modDirs = Array.isArray(activeModules)
    ? activeModules.map((m) => path.join(m.path, 'spec'))
    : (fs.existsSync(modulesDir)
        ? fs.readdirSync(modulesDir, { withFileTypes: true })
            .filter((d) => d.isDirectory())
            .sort((a, b) => a.name.localeCompare(b.name))
            .map((d) => path.join(modulesDir, d.name, 'spec'))
        : []);

  for (const specDir of modDirs) {
    if (!fs.existsSync(specDir)) continue;
    for (const f of fs.readdirSync(specDir).sort()) {
      if (f.endsWith('.openapi.yaml') || f.endsWith('.yaml')) {
        files.push(path.join(specDir, f));
      }
    }
  }

  return files;
}

function buildMergedOpenApiSpec({ modulesDir = DEFAULT_MODULES_DIR, activeModules = null } = {}) {
  const baseFile = path.join(CORE_SPEC_DIR, 'base.openapi.yaml');
  const merged = yaml.load(fs.readFileSync(baseFile, 'utf8'));
  merged.paths = merged.paths || {};
  merged.components = merged.components || {};
  merged.components.schemas = merged.components.schemas || {};

  const files = collectSpecFiles(modulesDir, activeModules);
  for (const file of files) {
    const doc = yaml.load(fs.readFileSync(file, 'utf8'));
    if (!doc || typeof doc !== 'object') continue;
    const rel = path.relative(ROOT_DIR, file).replace(/\\/g, '/');

    for (const [routePath, pathItem] of Object.entries(doc.paths || {})) {
      if (merged.paths[routePath]) {
        throw new Error(`[OpenAPI] Duplicate path "${routePath}" found in ${rel}`);
      }
      merged.paths[routePath] = pathItem;
    }

    const schemas = doc.components?.schemas || {};
    for (const [schemaName, schemaDef] of Object.entries(schemas)) {
      if (merged.components.schemas[schemaName]) {
        throw new Error(`[OpenAPI] Duplicate schema "${schemaName}" found in ${rel}`);
      }
      merged.components.schemas[schemaName] = schemaDef;
    }
  }

  return merged;
}

function createOperationResolver(context) {
  const cache = {};

  return (handlersPath, route, apiDoc) => {
    const { basePath, expressRoute, openApiRoute, method } = route;
    const pathKey = openApiRoute.substring(basePath.length);
    const schema = apiDoc.paths?.[pathKey]?.[method.toLowerCase()];
    if (!schema) {
      throw new Error(`OpenAPI schema not found for [${method} ${openApiRoute}]`);
    }

    const oId = schema['x-eov-operation-id'] || schema.operationId;
    const baseName = schema['x-eov-operation-handler'];
    const allowedRoles = schema['x-roles'];
    const isPublic = Boolean(schema['x-public']);
    const cacheKey = `${expressRoute}-${method}-${oId}-${baseName}`;

    if (cache[cacheKey]) return cache[cacheKey];
    if (!oId || !baseName) {
      throw new Error(`OpenAPI route [${method} ${expressRoute}] must define operationId and x-eov-operation-handler.`);
    }

    const controller = context.apiControllers?.get(baseName);
    if (!controller) {
      throw new Error(`API controller "${baseName}" is not registered in context.apiControllers.`);
    }

    const handler = controller[oId] || (controller.default && controller.default[oId]);
    if (typeof handler !== 'function') {
      throw new Error(`Could not find operationId "${oId}" in controller "${baseName}".`);
    }

    const wrappedHandler = (req, res, next) => {
      if (isPublic) {
        return handler(req, res, next);
      }
      if (Array.isArray(allowedRoles) && allowedRoles.length > 0) {
        return requireRole(...allowedRoles)(req, res, () => handler(req, res, next));
      }
      return requireAdminApi(req, res, () => handler(req, res, next));
    };

    cache[cacheKey] = wrappedHandler;
    return wrappedHandler;
  };
}

function setupSwaggerAndValidator(app, context, options = {}) {
  const bundledSpec = buildMergedOpenApiSpec({
    modulesDir: options.modulesDir,
    activeModules: context.loadedModules || null
  });

  context.openApiSpec = bundledSpec;

  if (process.env.NODE_ENV !== 'production') {
    app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(bundledSpec, {
      customSiteTitle: 'Taarifa CMS API Docs'
    }));
    app.get('/api/docs', (req, res) => res.redirect(301, '/api-docs'));
    app.get('/api/openapi.json', (req, res) => res.json(bundledSpec));
  }

  if (Object.keys(bundledSpec.paths || {}).length > 0) {
    app.use('/api/v1', OpenApiValidator.middleware({
      apiSpec: bundledSpec,
      validateRequests: true,
      validateResponses: false,
      operationHandlers: {
        basePath: ROOT_DIR,
        resolver: createOperationResolver(context)
      }
    }));
  }

  return bundledSpec;
}

module.exports = {
  buildMergedOpenApiSpec,
  setupSwaggerAndValidator
};
