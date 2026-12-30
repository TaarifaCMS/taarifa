const fs = require('fs');
const path = require('path');

const REGISTRY_PATH = path.resolve(__dirname, './ai-providers.json');

const FALLBACK_REGISTRY = {
  version: 'fallback',
  protocols: {
    'openai-chat': {
      label: 'OpenAI-Compatible (Chat Completions)',
      authType: 'bearer',
      chatPath: '/chat/completions',
      modelsPath: '/models'
    },
    'anthropic-messages': {
      label: 'Anthropic Messages',
      authType: 'x-api-key',
      extraHeaders: { 'anthropic-version': '2023-06-01' },
      chatPath: '/messages',
      modelsPath: '/models'
    },
    'gemini-generate': {
      label: 'Google Gemini / Vertex AI',
      authType: 'goog-key',
      chatPath: '/models/{model}:generateContent',
      modelsPath: '/models'
    }
  },
  providers: {
    openai: { label: 'OpenAI', protocol: 'openai-chat', baseUrl: 'https://api.openai.com/v1' },
    openrouter: { label: 'OpenRouter', protocol: 'openai-chat', baseUrl: 'https://openrouter.ai/api/v1' },
    anthropic: { label: 'Anthropic (Claude)', protocol: 'anthropic-messages', baseUrl: 'https://api.anthropic.com/v1' },
    gemini: { label: 'Google Gemini (AI Studio)', protocol: 'gemini-generate', baseUrl: 'https://generativelanguage.googleapis.com/v1beta' },
    vertex: {"label":"Google Vertex AI Express","protocol":"gemini-generate","baseUrl":"https://aiplatform.googleapis.com/v1/publishers/google","models":["gemini-2.5-pro","gemini-2.5-flash","gemini-2.5-flash-lite","gemini-2.0-flash"]},
    custom: { label: 'Custom / Local LLM', protocol: 'openai-chat', baseUrl: '' }
  }
};

let cached = null;

function getProvidersRegistry(forceReload = false) {
  if (cached && !forceReload) return cached;
  try {
    if (fs.existsSync(REGISTRY_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(REGISTRY_PATH, 'utf8'));
      if (parsed && parsed.providers && typeof parsed.providers === 'object') {
        cached = {
          ...FALLBACK_REGISTRY,
          ...parsed,
          protocols: { ...FALLBACK_REGISTRY.protocols, ...(parsed.protocols || {}) }
        };
        return cached;
      }
    }
  } catch (err) {
    console.warn('[core/ai] Failed to read core/ai/ai-providers.json:', err.message);
  }
  cached = FALLBACK_REGISTRY;
  return cached;
}

function getProvidersMap(forceReload = false) {
  return getProvidersRegistry(forceReload).providers;
}

function getProtocolsMap(forceReload = false) {
  return getProvidersRegistry(forceReload).protocols || {};
}

module.exports = {
  REGISTRY_PATH,
  getProvidersRegistry,
  getProvidersMap,
  getProtocolsMap
};
