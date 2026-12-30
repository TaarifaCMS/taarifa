const db = require('../database/pool');
const settingsService = require('../settings');
const { getProvidersMap, getProtocolsMap } = require('./ai-providers.registry');
const { encryptSecret, decryptSecret } = require('../utils/cryptoSecrets');
const { resolveConnectionMeta, buildAuthRequest, parseHttpJson, callLlmJson } = require('./ai-llm.client');
const { BadRequestError } = require('../server/AppError');

function maskApiKey(storedValue) {
  const plain = decryptSecret(storedValue);
  if (!plain) return '';
  if (plain.length <= 8) return '••••••••';
  return `${plain.slice(0, 4)}••••••••${plain.slice(-4)}`;
}

async function getTodayTokenUsage() {
  const { rows } = await db.query(
    `SELECT COALESCE(SUM(total_tokens), 0)::BIGINT AS used
     FROM ${db.t('ai_usage')}
     WHERE created_at >= DATE_TRUNC('day', NOW())`
  );
  return Number(rows[0]?.used || 0);
}

async function recordTokenUsage({ jobId = null, userId = null, provider, model, usage }) {
  if (!usage || !usage.totalTokens) return;
  await db.query(
    `INSERT INTO ${db.t('ai_usage')} (job_id, user_id, provider, model, prompt_tokens, completion_tokens, total_tokens)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [jobId, userId, provider, model, usage.promptTokens || 0, usage.completionTokens || 0, usage.totalTokens || 0]
  );
}

async function getTokenUsageSummary() {
  const [periodsRes, modelsRes] = await Promise.all([
    db.query(
      `SELECT
         COALESCE(SUM(CASE WHEN created_at >= CURRENT_DATE THEN total_tokens ELSE 0 END), 0)::BIGINT AS today_tokens,
         COALESCE(SUM(CASE WHEN created_at >= CURRENT_DATE THEN 1 ELSE 0 END), 0)::INT AS today_requests,
         COALESCE(SUM(CASE WHEN created_at >= NOW() - INTERVAL '7 days' THEN total_tokens ELSE 0 END), 0)::BIGINT AS week_tokens,
         COALESCE(SUM(CASE WHEN created_at >= NOW() - INTERVAL '7 days' THEN 1 ELSE 0 END), 0)::INT AS week_requests,
         COALESCE(SUM(CASE WHEN created_at >= NOW() - INTERVAL '30 days' THEN total_tokens ELSE 0 END), 0)::BIGINT AS month_tokens,
         COALESCE(SUM(CASE WHEN created_at >= NOW() - INTERVAL '30 days' THEN 1 ELSE 0 END), 0)::INT AS month_requests
       FROM ${db.t('ai_usage')}`
    ),
    db.query(
      `SELECT provider, model,
              COUNT(*)::INT AS requests,
              COALESCE(SUM(prompt_tokens), 0)::BIGINT AS prompt_tokens,
              COALESCE(SUM(completion_tokens), 0)::BIGINT AS completion_tokens,
              COALESCE(SUM(total_tokens), 0)::BIGINT AS total_tokens
       FROM ${db.t('ai_usage')}
       WHERE created_at >= NOW() - INTERVAL '30 days'
       GROUP BY provider, model
       ORDER BY total_tokens DESC
       LIMIT 10`
    )
  ]);

  const row = periodsRes.rows[0] || {};
  return {
    today_tokens: Number(row.today_tokens || 0),
    today_requests: Number(row.today_requests || 0),
    week_tokens: Number(row.week_tokens || 0),
    week_requests: Number(row.week_requests || 0),
    month_tokens: Number(row.month_tokens || 0),
    month_requests: Number(row.month_requests || 0),
    by_model: modelsRes.rows.map((r) => ({
      provider: r.provider || '',
      model: r.model || '',
      requests: Number(r.requests || 0),
      prompt_tokens: Number(r.prompt_tokens || 0),
      completion_tokens: Number(r.completion_tokens || 0),
      total_tokens: Number(r.total_tokens || 0)
    }))
  };
}

async function getAiSettings() {
  const cfg = await settingsService.getSettings();
  const resolved = resolveConnectionMeta({}, cfg);
  const usageStats = await getTokenUsageSummary().catch(() => ({
    today_tokens: 0, today_requests: 0, week_tokens: 0, week_requests: 0, month_tokens: 0, month_requests: 0, by_model: []
  }));

  return {
    ai_provider: resolved.provider,
    ai_protocol: resolved.protocol,
    ai_model: resolved.model,
    ai_api_key_masked: maskApiKey(cfg.ai_api_key),
    has_api_key: Boolean(resolved.apiKey),
    ai_custom_endpoint: cfg.ai_custom_endpoint || '',
    ai_daily_token_limit: resolved.dailyTokenLimit,
    today_tokens_used: usageStats.today_tokens,
    usage_stats: usageStats,

    ai_translator_enabled: cfg.ai_translator_enabled === '1' ? '1' : '0',
    ai_translator_prompt: cfg.ai_translator_prompt || '',
    ai_translator_serbian_translit: cfg.ai_translator_serbian_translit === '0' ? '0' : '1',

    ai_seo_enabled: cfg.ai_seo_enabled === '1' ? '1' : '0',
    ai_seo_prompt: cfg.ai_seo_prompt || '',
    ai_seo_title_max: Math.max(30, Math.min(120, Number(cfg.ai_seo_title_max) || 60)),
    ai_seo_desc_max: Math.max(70, Math.min(320, Number(cfg.ai_seo_desc_max) || 160)),
    ai_seo_keywords_count: Math.max(3, Math.min(25, Number(cfg.ai_seo_keywords_count) || 8))
  };
}

async function updateAiSettings(payload = {}) {
  const providers = getProvidersMap();
  const protocols = getProtocolsMap();
  const updates = {};

  if (payload.ai_provider !== undefined) {
    if (!providers[payload.ai_provider]) throw new BadRequestError({ code: 'ai_invalid_provider' });
    updates.ai_provider = payload.ai_provider;
  }
  if (payload.ai_protocol !== undefined) {
    if (payload.ai_protocol && !protocols[payload.ai_protocol]) {
      throw new BadRequestError({ code: 'ai_invalid_provider' });
    }
    updates.ai_protocol = payload.ai_protocol || '';
  }
  if (payload.ai_model !== undefined) {
    updates.ai_model = String(payload.ai_model || '').trim();
  }
  if (payload.ai_custom_endpoint !== undefined) {
    updates.ai_custom_endpoint = String(payload.ai_custom_endpoint || '').trim();
  }
  if (payload.ai_daily_token_limit !== undefined) {
    updates.ai_daily_token_limit = String(Math.max(1000, Number(payload.ai_daily_token_limit) || 500000));
  }
  if (payload.clear_api_key) {
    updates.ai_api_key = '';
  } else if (payload.ai_api_key && String(payload.ai_api_key).trim() && !String(payload.ai_api_key).includes('••••')) {
    updates.ai_api_key = encryptSecret(String(payload.ai_api_key).trim());
  }

  if (payload.ai_translator_enabled !== undefined) {
    updates.ai_translator_enabled = String(payload.ai_translator_enabled) === '1' ? '1' : '0';
  }
  if (payload.ai_translator_prompt !== undefined) {
    updates.ai_translator_prompt = String(payload.ai_translator_prompt || '').trim();
  }
  if (payload.ai_translator_serbian_translit !== undefined) {
    updates.ai_translator_serbian_translit = String(payload.ai_translator_serbian_translit) === '0' ? '0' : '1';
  }

  if (payload.ai_seo_enabled !== undefined) {
    updates.ai_seo_enabled = String(payload.ai_seo_enabled) === '1' ? '1' : '0';
  }
  if (payload.ai_seo_prompt !== undefined) {
    updates.ai_seo_prompt = String(payload.ai_seo_prompt || '').trim();
  }
  if (payload.ai_seo_title_max !== undefined) {
    updates.ai_seo_title_max = String(Math.max(30, Math.min(120, Number(payload.ai_seo_title_max) || 60)));
  }
  if (payload.ai_seo_desc_max !== undefined) {
    updates.ai_seo_desc_max = String(Math.max(70, Math.min(320, Number(payload.ai_seo_desc_max) || 160)));
  }
  if (payload.ai_seo_keywords_count !== undefined) {
    updates.ai_seo_keywords_count = String(Math.max(3, Math.min(25, Number(payload.ai_seo_keywords_count) || 8)));
  }

  await settingsService.updateSettings(updates);
  return getAiSettings();
}

async function ensureAiFeatureReady(featureFlagKey, disabledErrorCode) {
  const savedCfg = await settingsService.getSettings();
  const conn = resolveConnectionMeta({}, savedCfg);
  if (savedCfg[featureFlagKey] !== '1') {
    throw new BadRequestError({ code: disabledErrorCode });
  }
  if (!conn.apiKey) throw new BadRequestError({ code: 'ai_api_key_missing' });
  if (!conn.model) throw new BadRequestError({ code: 'ai_model_missing' });

  const usedToday = await getTodayTokenUsage();
  if (usedToday >= conn.dailyTokenLimit) {
    throw new BadRequestError({
      code: 'ai_provider_error',
      params: { detail: `Daily token limit reached (${usedToday} / ${conn.dailyTokenLimit})` }
    });
  }
  return { savedCfg, conn };
}

async function fetchAvailableModels(overrides = {}) {
  const savedCfg = await settingsService.getSettings();
  const conn = resolveConnectionMeta(overrides, savedCfg);

  if (Array.isArray(conn.providerMeta?.models) && conn.providerMeta.models.length > 0 && !overrides.ai_custom_endpoint && !savedCfg.ai_custom_endpoint) {
    return { models: [...conn.providerMeta.models] };
  }

  if (!conn.apiKey) throw new BadRequestError({ code: 'ai_api_key_missing' });
  if (!conn.baseUrl) throw new BadRequestError({ code: 'ai_endpoint_missing' });

  const modelsPath = conn.protocolMeta.modelsPath || '/models';
  const collected = [];
  let pageToken = '';
  let afterId = '';

  for (let page = 0; page < 10; page++) {
    const urlObj = new URL(`${conn.baseUrl}${modelsPath}`);
    if (pageToken) urlObj.searchParams.set('pageToken', pageToken);
    if (afterId) urlObj.searchParams.set('after_id', afterId);

    const { url, headers } = buildAuthRequest(conn.protocolMeta, conn.apiKey, urlObj.toString());
    const fetchOpts = { method: 'GET', headers };
    if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
      fetchOpts.signal = AbortSignal.timeout(20_000);
    }

    const res = await fetch(url, fetchOpts);
    const data = await parseHttpJson(res);
    if (!res.ok) {
      throw new BadRequestError({
        code: 'ai_provider_error',
        params: { detail: data?.error?.message || `HTTP ${res.status}` }
      });
    }

    if (Array.isArray(data?.data)) {
      for (const m of data.data) {
        const id = m.id || m.name;
        if (id) collected.push(String(id).replace(/^models\//, ''));
      }
      if (data.has_more && data.last_id) {
        afterId = String(data.last_id);
        continue;
      }
    } else if (Array.isArray(data?.models)) {
      for (const m of data.models) {
        if (!Array.isArray(m.supportedGenerationMethods) || m.supportedGenerationMethods.includes('generateContent')) {
          const cleanName = String(m.name || '').replace(/^models\//, '');
          if (cleanName) collected.push(cleanName);
        }
      }
      if (data.nextPageToken) {
        pageToken = String(data.nextPageToken);
        continue;
      }
    }
    break;
  }

  return { models: [...new Set(collected)].sort() };
}

async function testConnection(body = {}) {
  const savedCfg = await settingsService.getSettings();
  const conn = resolveConnectionMeta(body, savedCfg);
  const reply = await callLlmJson({
    systemPrompt: 'You are a connectivity test assistant. Reply strictly with JSON: {"ok": true, "greeting": "OK"}.',
    userPayload: { ping: true },
    overrides: body
  });
  return { ok: true, model: conn.model, reply: reply?.data?.greeting || 'OK' };
}

module.exports = {
  getAiSettings,
  updateAiSettings,
  ensureAiFeatureReady,
  getTodayTokenUsage,
  recordTokenUsage,
  fetchAvailableModels,
  testConnection
};
