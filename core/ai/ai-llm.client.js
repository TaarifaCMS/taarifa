const sanitizeHtml = require('sanitize-html');
const settingsService = require('../settings');
const { getProvidersRegistry, getProvidersMap } = require('./ai-providers.registry');
const { decryptSecret } = require('../utils/cryptoSecrets');
const { transliterateSerbianCyrillicToLatin, transliterateSerbianLatinToCyrillic } = require('../utils/slugify');
const { BadRequestError } = require('../server/AppError');

const LLM_TIMEOUT_MS = 45_000;
const CHUNK_CHAR_LIMIT = 5_500;

const SANITIZE_OPTIONS = {
  allowedTags: sanitizeHtml.defaults.allowedTags.concat([
    'img', 'figure', 'figcaption', 'video', 'audio', 'source',
    'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'hr', 'span', 'div', 'table', 'thead', 'tbody', 'tr', 'th', 'td'
  ]),
  allowedAttributes: {
    ...sanitizeHtml.defaults.allowedAttributes,
    '*': ['class', 'style', 'data-*'],
    a: ['href', 'name', 'target', 'rel', 'title', 'class'],
    img: ['src', 'alt', 'title', 'width', 'height', 'loading', 'class', 'style'],
    video: ['src', 'controls', 'poster', 'width', 'height', 'class', 'style'],
    audio: ['src', 'controls', 'class', 'style'],
    source: ['src', 'type']
  },
  allowedSchemes: ['http', 'https', 'mailto', 'tel', 'data']
};

function sanitizeTranslatedHtml(html) {
  const raw = String(html || '');
  if (!raw.trim()) return '';
  return sanitizeHtml(raw, SANITIZE_OPTIONS);
}

function transliterateHtmlSerbianToLatin(html) {
  const raw = String(html || '');
  if (!raw) return '';
  return raw.replace(/(<[^>]+>)|([^<]+)/g, (match, tag, textNode) => {
    if (tag) {
      return tag.replace(/\b(alt|title)=("([^"]*)"|'([^']*)')/gi, (attrMatch, attrName, quoted, dblVal, sglVal) => {
        const val = dblVal !== undefined ? dblVal : sglVal;
        const quoteChar = dblVal !== undefined ? '"' : "'";
        return `${attrName}=${quoteChar}${transliterateSerbianCyrillicToLatin(val)}${quoteChar}`;
      });
    }
    return transliterateSerbianCyrillicToLatin(textNode);
  });
}

function transliterateHtmlSerbianToCyrillic(html) {
  const raw = String(html || '');
  if (!raw) return '';
  return raw.replace(/(<[^>]+>)|([^<]+)/g, (match, tag, textNode) => {
    if (tag) {
      return tag.replace(/\b(alt|title)=("([^"]*)"|'([^']*)')/gi, (attrMatch, attrName, quoted, dblVal, sglVal) => {
        const val = dblVal !== undefined ? dblVal : sglVal;
        const quoteChar = dblVal !== undefined ? '"' : "'";
        return `${attrName}=${quoteChar}${transliterateSerbianLatinToCyrillic(val)}${quoteChar}`;
      });
    }
    return transliterateSerbianLatinToCyrillic(textNode);
  });
}

function splitHtmlIntoChunks(html, maxChars = CHUNK_CHAR_LIMIT) {
  const source = String(html || '');
  if (source.length <= maxChars) return [source];

  const blocks = source.split(/(?=<(?:p|div|h[1-6]|blockquote|figure|ul|ol|table|hr)\b)/i);
  const chunks = [];
  let current = '';

  for (const block of blocks) {
    if (!block) continue;
    if (current.length + block.length > maxChars && current.length > 0) {
      chunks.push(current);
      current = block;
    } else {
      current += block;
    }
  }
  if (current) chunks.push(current);

  return chunks.length > 0 ? chunks : [source];
}

function resolveConnectionMeta(overrides = {}, savedCfg = {}) {
  const providers = getProvidersMap();
  const protocols = getProvidersRegistry().protocols || {};

  const provider = overrides.ai_provider || savedCfg.ai_provider || 'openai';
  const providerMeta = providers[provider] || providers.custom || {};

  const protocol = overrides.ai_protocol || savedCfg.ai_protocol || providerMeta.protocol || 'openai-chat';
  const protocolMeta = protocols[protocol] || protocols['openai-chat'];

  const customOverride = overrides.ai_custom_endpoint !== undefined
    ? String(overrides.ai_custom_endpoint).trim()
    : String(savedCfg.ai_custom_endpoint || '').trim();

  const rawBase = customOverride || String(providerMeta.baseUrl || providerMeta.endpoint || '').trim();
  const baseUrl = rawBase.replace(/\/+$/, '');
  const model = String(overrides.ai_model ?? savedCfg.ai_model ?? providerMeta.defaultModel ?? '').trim().replace(/^models\//, '');

  const rawKey = String(overrides.ai_api_key || '').trim();
  const decryptedSaved = decryptSecret(savedCfg.ai_api_key || '');
  const apiKey = (rawKey && !rawKey.includes('••••')) ? rawKey : decryptedSaved;

  return {
    enabled: savedCfg.ai_translator_enabled === '1',
    seoEnabled: savedCfg.ai_seo_enabled === '1',
    provider,
    providerMeta,
    protocol,
    protocolMeta,
    baseUrl,
    model,
    apiKey,
    dailyTokenLimit: Number(savedCfg.ai_daily_token_limit) || 500_000
  };
}

function buildAuthRequest(protocolMeta, apiKey, rawUrl) {
  const headers = {
    'Content-Type': 'application/json',
    ...(protocolMeta.extraHeaders || {})
  };
  if (protocolMeta.authType === 'bearer') {
    headers.Authorization = `Bearer ${apiKey}`;
  } else if (protocolMeta.authType === 'x-api-key') {
    headers['x-api-key'] = apiKey;
  } else if (protocolMeta.authType === 'goog-key') {
    headers['x-goog-api-key'] = apiKey;
  }
  return { url: rawUrl, headers };
}

async function parseHttpJson(res) {
  if (typeof res.text === 'function') {
    const raw = await res.text();
    try {
      return JSON.parse(raw);
    } catch (_) {
      throw new BadRequestError({
        code: 'ai_provider_error',
        params: { detail: `HTTP ${res.status}: ${raw.slice(0, 140).replace(/\s+/g, ' ')}` }
      });
    }
  }
  return res.json();
}

function repairJsonControlChars(str) {
  let out = '';
  let inStr = false;
  let escaped = false;
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (escaped) {
      out += ch;
      escaped = false;
      continue;
    }
    if (ch === '\\' && inStr) {
      out += ch;
      escaped = true;
      continue;
    }
    if (ch === '"') {
      inStr = !inStr;
      out += ch;
      continue;
    }
    if (inStr) {
      if (ch === '\n') { out += '\\n'; continue; }
      if (ch === '\r') { out += '\\r'; continue; }
      if (ch === '\t') { out += '\\t'; continue; }
    }
    out += ch;
  }
  return out;
}

function extractJsonObject(rawText) {
  let cleaned = String(rawText || '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  const firstBrace = cleaned.indexOf('{');
  const lastBrace = cleaned.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    cleaned = cleaned.slice(firstBrace, lastBrace + 1);
  }

  try {
    return JSON.parse(cleaned);
  } catch (_) {
    const ctrlFixed = repairJsonControlChars(cleaned);
    try {
      return JSON.parse(ctrlFixed);
    } catch (e2) {
      const htmlAttrFixed = ctrlFixed.replace(/<([a-zA-Z0-9-]+)([^<>]*)>/g, (fullTag, tagName, attrs) => {
        const fixedAttrs = attrs.replace(/=(?<!\\)"([^"\\]*)"/g, '=\\"$1\\"');
        return `<${tagName}${fixedAttrs}>`;
      });
      return JSON.parse(htmlAttrFixed);
    }
  }
}

function extractTokenUsage(protocol, data) {
  if (protocol === 'anthropic-messages') {
    const promptTokens = Number(data?.usage?.input_tokens) || 0;
    const completionTokens = Number(data?.usage?.output_tokens) || 0;
    return { promptTokens, completionTokens, totalTokens: promptTokens + completionTokens };
  }
  if (protocol === 'gemini-generate') {
    const promptTokens = Number(data?.usageMetadata?.promptTokenCount) || 0;
    const completionTokens = Number(data?.usageMetadata?.candidatesTokenCount) || 0;
    const totalTokens = Number(data?.usageMetadata?.totalTokenCount) || (promptTokens + completionTokens);
    return { promptTokens, completionTokens, totalTokens };
  }
  const promptTokens = Number(data?.usage?.prompt_tokens) || 0;
  const completionTokens = Number(data?.usage?.completion_tokens) || 0;
  const totalTokens = Number(data?.usage?.total_tokens) || (promptTokens + completionTokens);
  return { promptTokens, completionTokens, totalTokens };
}

async function callLlmJson({ systemPrompt, userPayload, overrides = {} }) {
  const savedCfg = await settingsService.getSettings();
  const conn = resolveConnectionMeta(overrides, savedCfg);

  if (!conn.apiKey) throw new BadRequestError({ code: 'ai_api_key_missing' });
  if (!conn.model) throw new BadRequestError({ code: 'ai_model_missing' });
  if (!conn.baseUrl) throw new BadRequestError({ code: 'ai_endpoint_missing' });

  const chatPath = String(conn.protocolMeta.chatPath || '/chat/completions')
    .replace('{model}', encodeURIComponent(conn.model));
  const { url, headers } = buildAuthRequest(conn.protocolMeta, conn.apiKey, `${conn.baseUrl}${chatPath}`);
  const userContent = JSON.stringify(userPayload);

  let requestBody;
  if (conn.protocol === 'anthropic-messages') {
    requestBody = {
      model: conn.model,
      max_tokens: 8192,
      temperature: 0.2,
      system: systemPrompt,
      messages: [{ role: 'user', content: userContent }]
    };
  } else if (conn.protocol === 'gemini-generate') {
    requestBody = {
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents: [{ role: 'user', parts: [{ text: userContent }] }],
      generationConfig: { temperature: 0.2, responseMimeType: 'application/json' }
    };
  } else {
    requestBody = {
      model: conn.model,
      temperature: 0.2,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userContent }
      ]
    };
  }

  let res;
  let data;
  for (let attempt = 1; attempt <= 3; attempt++) {
    const fetchOpts = {
      method: 'POST',
      headers,
      body: JSON.stringify(requestBody)
    };
    if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
      fetchOpts.signal = AbortSignal.timeout(LLM_TIMEOUT_MS);
    }

    res = await fetch(url, fetchOpts);
    data = await parseHttpJson(res);
    if (res.ok || (res.status !== 429 && res.status !== 503) || attempt === 3) break;
    await new Promise((r) => setTimeout(r, attempt * 2000));
  }

  if (!res.ok) {
    throw new BadRequestError({
      code: 'ai_provider_error',
      params: { detail: data?.error?.message || `HTTP ${res.status}` }
    });
  }

  let text = '';
  if (conn.protocol === 'anthropic-messages') {
    text = data?.content?.[0]?.text || '';
  } else if (conn.protocol === 'gemini-generate') {
    text = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
  } else {
    text = data?.choices?.[0]?.message?.content || '';
  }

  const parsed = extractJsonObject(text);
  const usage = extractTokenUsage(conn.protocol, data);

  return {
    data: parsed,
    usage,
    provider: conn.provider,
    model: conn.model
  };
}

function buildHtmlPreservingSystemPrompt(targetLangObj, glossaryEntries = [], customPrompt = '') {
  const sefLower = String(targetLangObj?.sef || '').toLowerCase();
  const lines = [
    `You are a professional editorial translator for a digital newspaper.`,
    `Translate all string values in the input JSON into ${targetLangObj.title} (${targetLangObj.title_native}, locale code: ${targetLangObj.bcp47}).`,
    `CRITICAL RULES:`,
    `1. Return ONLY a valid RFC-8259 JSON object with the exact same keys as the input JSON. Properly escape all double quotes inside JSON string values as \\".`,
    `2. Preserve 100% of HTML tags, attributes, classes, inline styles, URLs, <figure>, <figcaption>, <img src="...">, <video>, <audio>, <hr class="readmore-divider">, <p class="newspaper-lead">, <div class="newspaper-cols-2">, <div class="newspaper-cols-3"> intact. Translate ONLY human-readable text inside tags and alt/caption text.`,
    `3. Keep journalistic tone, proper formatting, punctuation, and whitespace identical to the original.`,
    `4. If a field is empty string "", keep it as "".`
  ];

  if (sefLower === 'sr') {
    lines.push(`5. MANDATORY SCRIPT: Use strictly Serbian Cyrillic script (Српска ћирилица). Never output Latin letters for Serbian words.`);
  } else if (sefLower === 'sr-latn') {
    lines.push(`5. MANDATORY SCRIPT: Use strictly Serbian Latin script (Srpska latinica: č, ć, đ, š, ž).`);
  }

  if (Array.isArray(glossaryEntries) && glossaryEntries.length > 0) {
    lines.push(`6. Mandatory terminology glossary (always use these exact translations):`);
    for (const g of glossaryEntries) {
      lines.push(`   - "${g.source_term}" -> "${g.target_term}"`);
    }
  }

  if (customPrompt && String(customPrompt).trim()) {
    lines.push(`7. Additional editorial instructions:\n${String(customPrompt).trim()}`);
  }

  return lines.join('\n');
}

module.exports = {
  resolveConnectionMeta,
  buildAuthRequest,
  parseHttpJson,
  callLlmJson,
  buildHtmlPreservingSystemPrompt,
  sanitizeTranslatedHtml,
  transliterateHtmlSerbianToLatin,
  transliterateHtmlSerbianToCyrillic,
  splitHtmlIntoChunks
};
