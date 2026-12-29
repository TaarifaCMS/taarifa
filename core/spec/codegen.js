const fs = require('fs');
const path = require('path');
const { buildMergedOpenApiSpec } = require('./docs-loader');

const outDir = path.resolve(__dirname, '../../generated');

function mapOpenApiType(prop, schemas) {
  if (!prop) return 'any';
  if (prop.$ref) {
    return prop.$ref.split('/').pop();
  }
  if (prop.enum) {
    return prop.enum.map((v) => `'${v}'`).join(' | ');
  }
  switch (prop.type) {
    case 'integer':
    case 'number':
      return 'number';
    case 'boolean':
      return 'boolean';
    case 'string':
      return 'string';
    case 'array':
      return `${mapOpenApiType(prop.items, schemas)}[]`;
    case 'object': {
      if (!prop.properties) return 'Record<string, any>';
      const req = new Set(prop.required || []);
      const fields = Object.entries(prop.properties).map(([k, v]) => {
        const opt = req.has(k) ? '' : '?';
        return `  ${k}${opt}: ${mapOpenApiType(v, schemas)};`;
      });
      return `{\n${fields.join('\n')}\n}`;
    }
    default:
      return 'any';
  }
}

function generate() {
  if (!fs.existsSync(outDir)) {
    fs.mkdirSync(outDir, { recursive: true });
  }

  const spec = buildMergedOpenApiSpec();
  const schemas = (spec.components && spec.components.schemas) || {};
  let dtoOutput = `// AUTO-GENERATED FILE FROM MODULAR OPENAPI SPECS. DO NOT EDIT MANUALLY.\n\n`;

  for (const [schemaName, schemaDef] of Object.entries(schemas)) {
    dtoOutput += `export interface ${schemaName} ${mapOpenApiType(schemaDef, schemas)}\n\n`;
  }

  fs.writeFileSync(path.join(outDir, 'dto.types.d.ts'), dtoOutput, 'utf8');

  const groupedOperations = {};
  for (const [routePath, methods] of Object.entries(spec.paths || {})) {
    for (const [httpMethod, op] of Object.entries(methods)) {
      if (!op || !op.operationId) continue;
      const tag = (op.tags && op.tags[0]) || 'Default';
      if (!groupedOperations[tag]) groupedOperations[tag] = [];

      const jsonBody = op.requestBody?.content?.['application/json']?.schema;
      const reqBodyType = jsonBody ? mapOpenApiType(jsonBody, schemas) : 'any';

      const successRes = op.responses?.['200'] || op.responses?.['201'];
      const resSchema = successRes?.content?.['application/json']?.schema;
      const resBodyType = resSchema ? mapOpenApiType(resSchema, schemas) : 'any';

      groupedOperations[tag].push({
        operationId: op.operationId,
        summary: op.summary || '',
        httpMethod: httpMethod.toUpperCase(),
        routePath,
        reqBodyType,
        resBodyType
      });
    }
  }

  let ctrlOutput = `// AUTO-GENERATED FILE FROM MODULAR OPENAPI SPECS. DO NOT EDIT MANUALLY.\n`;
  ctrlOutput += `import { Request, Response, NextFunction } from 'express';\n\n`;

  for (const [tag, ops] of Object.entries(groupedOperations)) {
    ctrlOutput += `export interface ${tag}ControllerInterface {\n`;
    for (const op of ops) {
      ctrlOutput += `  ${op.operationId}(req: Request<any, ${op.resBodyType}, ${op.reqBodyType}>, res: Response<${op.resBodyType}>, next: NextFunction): Promise<any>;\n\n`;
    }
    ctrlOutput += `}\n\n`;
  }

  fs.writeFileSync(path.join(outDir, 'controllers.interface.d.ts'), ctrlOutput, 'utf8');
  console.log('[OpenAPI Codegen] Modular specs merged and types generated in generated/');
}

if (require.main === module) {
  generate();
}

module.exports = { generate };
