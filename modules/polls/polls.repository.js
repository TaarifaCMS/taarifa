const db = require('../../core/database/pool');
const trRepo = require('../../core/i18n/translations.repository');
const { resolveAlias } = require('../../core/utils/slugify');

async function runTx(fn) {
  if (typeof db.withTransaction === 'function') return db.withTransaction(fn);
  const client = typeof db.getClient === 'function'
    ? await db.getClient()
    : (typeof db.connect === 'function' ? await db.connect() : await db.pool.connect());
  try {
    await client.query('BEGIN');
    const res = await fn(client);
    await client.query('COMMIT');
    return res;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    if (typeof client.release === 'function') client.release();
  }
}

async function resolveLangRow(langInput) {
  const row = await trRepo.resolveLanguage(langInput || 'en');
  return row || null;
}

async function hydratePollsBatch(pollRows, langId) {
  if (!Array.isArray(pollRows) || pollRows.length === 0) return [];
  const pollIds = pollRows.map((p) => Number(p.id));
  const origLangByPollId = new Map(pollRows.map((p) => [Number(p.id), Number(p.original_language_id)]));

  const [allTrRes, optsRes, votersRes] = await Promise.all([
    db.query(
      `SELECT pt.id, pt.poll_id, pt.language_id, pt.title, pt.slug, pt.description,
              pt.meta_title, pt.meta_description, pt.meta_keywords, pt.status,
              l.sef AS lang_sef, l.lang_code AS language, l.title_native AS lang_name
       FROM ${db.t('poll_translations')} pt
       JOIN ${db.t('languages')} l ON l.lang_id = pt.language_id
       WHERE pt.poll_id = ANY($1::int[])
       ORDER BY l.ordering ASC, l.lang_id ASC`,
      [pollIds]
    ),
    db.query(
      `SELECT o.id, o.poll_id, o.ordering, o.votes_count,
              COALESCE(
                (SELECT label FROM ${db.t('poll_option_translations')} WHERE option_id = o.id AND language_id = $2 LIMIT 1),
                (SELECT label FROM ${db.t('poll_option_translations')} WHERE option_id = o.id AND language_id = p.original_language_id LIMIT 1),
                (SELECT label FROM ${db.t('poll_option_translations')} WHERE option_id = o.id ORDER BY id ASC LIMIT 1),
                ''
              ) AS label
       FROM ${db.t('poll_options')} o
       JOIN ${db.t('polls')} p ON p.id = o.poll_id
       WHERE o.poll_id = ANY($1::int[])
       ORDER BY o.ordering ASC, o.id ASC`,
      [pollIds, langId]
    ),
    db.query(
      `SELECT poll_id, COUNT(DISTINCT COALESCE('u:' || user_id::TEXT, 'h:' || voter_hash))::INT AS voters
       FROM ${db.t('poll_votes')}
       WHERE poll_id = ANY($1::int[])
       GROUP BY poll_id`,
      [pollIds]
    )
  ]);

  const trsByPoll = new Map();
  for (const row of allTrRes.rows) {
    const pid = Number(row.poll_id);
    if (!trsByPoll.has(pid)) trsByPoll.set(pid, []);
    trsByPoll.get(pid).push(row);
  }

  const optsByPoll = new Map();
  for (const row of optsRes.rows) {
    const pid = Number(row.poll_id);
    if (!optsByPoll.has(pid)) optsByPoll.set(pid, []);
    optsByPoll.get(pid).push(row);
  }

  const votersByPoll = new Map(votersRes.rows.map((r) => [Number(r.poll_id), Number(r.voters) || 0]));
  const nowMs = Date.now();

  return pollRows.map((pollRow) => {
    const pid = Number(pollRow.id);
    const origLangId = origLangByPollId.get(pid);
    const allTr = trsByPoll.get(pid) || [];
    const tr = allTr.find((t) => Number(t.language_id) === Number(langId))
      || allTr.find((t) => Number(t.language_id) === origLangId)
      || allTr[0]
      || {};

    const options = optsByPoll.get(pid) || [];
    const totalVotes = options.reduce((sum, o) => sum + (Number(o.votes_count) || 0), 0);
    const totalVoters = votersByPoll.get(pid) || 0;
    const isExpired = Boolean(pollRow.closes_at && new Date(pollRow.closes_at).getTime() <= nowMs);
    const effectivelyClosed = Number(pollRow.is_closed) === 1 || isExpired;

    return {
      ...pollRow,
      title: tr.title || '',
      slug: tr.slug || '',
      description: tr.description || '',
      meta_title: tr.meta_title || '',
      meta_description: tr.meta_description || '',
      meta_keywords: tr.meta_keywords || '',
      tr_status: tr.status || 'published',
      lang_sef: tr.lang_sef || 'en',
      language: tr.language || 'en-GB',
      translations: allTr,
      options,
      total_votes: totalVotes,
      total_voters: totalVoters,
      effectively_closed: effectivelyClosed
    };
  });
}

async function hydratePoll(pollRow, langId) {
  if (!pollRow) return null;
  const [hydrated] = await hydratePollsBatch([pollRow], langId);
  return hydrated || null;
}

async function findById(id, langInput = 'en', { includeUnpublished = false } = {}) {
  const langObj = (await resolveLangRow(langInput)) || { lang_id: 1, sef: 'en' };
  const stateFilter = includeUnpublished ? '' : 'AND state = 1';
  const { rows } = await db.query(
    `SELECT * FROM ${db.t('polls')} WHERE id = $1 ${stateFilter} LIMIT 1`,
    [Number(id)]
  );
  if (!rows[0]) return null;
  return hydratePoll(rows[0], langObj.lang_id);
}

async function findByPosition(position, langInput = 'en') {
  const langObj = await resolveLangRow(langInput);
  if (!langObj) return [];
  const { rows } = await db.query(
    `SELECT p.*
     FROM ${db.t('polls')} p
     WHERE p.position = $1
       AND p.state = 1
       AND EXISTS (
         SELECT 1 FROM ${db.t('poll_translations')} pt
         WHERE pt.poll_id = p.id
           AND pt.language_id IN ($2, p.original_language_id)
           AND pt.status = 'published'
       )
     ORDER BY p.ordering ASC, p.id DESC`,
    [position, langObj.lang_id]
  );
  return hydratePollsBatch(rows, langObj.lang_id);
}

async function findAllForAdmin(langInput = 'en') {
  const langObj = (await resolveLangRow(langInput)) || { lang_id: 1, sef: 'en' };
  const { rows } = await db.query(
    `SELECT p.*,
            COALESCE(u.name, u.username, '—') AS author_name,
            NULL::text AS article_title
     FROM ${db.t('polls')} p
     LEFT JOIN ${db.t('users')} u ON u.id = p.created_by
     ORDER BY
       (CASE WHEN p.state = 1 AND p.is_closed = 0 AND (p.closes_at IS NULL OR p.closes_at > NOW()) THEN 0 ELSE 1 END) ASC,
       p.ordering ASC,
       p.id DESC`
  );
  return hydratePollsBatch(rows, langObj.lang_id);
}

async function ensureUniqueSlug(client, langId, baseSlug, pollId = 0) {
  const base = String(baseSlug || 'poll').slice(0, 390);
  let candidate = base;
  for (let n = 2; ; n++) {
    const { rows } = await client.query(
      `SELECT 1 FROM ${db.t('poll_translations')}
       WHERE language_id = $1 AND slug = $2 AND poll_id <> $3 LIMIT 1`,
      [langId, candidate, pollId]
    );
    if (rows.length === 0) return candidate;
    candidate = `${base}-${n}`;
  }
}

async function createPoll(payload) {
  const langObj = await resolveLangRow(payload.language || 'en');
  const title = String(payload.title || '').trim();
  const slug = resolveAlias(payload.slug || payload.alias, title);

  return runTx(async (client) => {
    const { rows } = await client.query(
      `INSERT INTO ${db.t('polls')}
       (original_language_id, scope, article_id, position, access_mode, allow_multiple, allow_revote, results_visibility, state, is_closed, closes_at, ordering, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
       RETURNING *`,
      [
        langObj.lang_id,
        payload.scope === 'article' ? 'article' : 'general',
        payload.article_id ? Number(payload.article_id) : null,
        (payload.scope === 'article' ? 'none' : (payload.position || 'none')),
        payload.access_mode || 'all',
        Number(payload.allow_multiple) === 1 ? 1 : 0,
        Number(payload.allow_revote) === 1 ? 1 : 0,
        payload.results_visibility || 'after_vote',
        Number(payload.state ?? 1) === 1 ? 1 : 0,
        Number(payload.is_closed) === 1 ? 1 : 0,
        payload.closes_at || null,
        Number(payload.ordering) || 0,
        Number(payload.created_by) || 0
      ]
    );
    const poll = rows[0];
    const uniqueSlug = await ensureUniqueSlug(client, langObj.lang_id, slug, poll.id);

    await client.query(
      `INSERT INTO ${db.t('poll_translations')}
       (poll_id, language_id, title, slug, description, meta_title, meta_description, meta_keywords, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'published')`,
      [
        poll.id,
        langObj.lang_id,
        title,
        uniqueSlug,
        String(payload.description || ''),
        String(payload.meta_title || ''),
        String(payload.meta_description || ''),
        String(payload.meta_keywords || '')
      ]
    );

    const options = Array.isArray(payload.options) ? payload.options : [];
    for (let i = 0; i < options.length; i++) {
      const label = String(typeof options[i] === 'string' ? options[i] : (options[i]?.label || '')).trim();
      if (!label) continue;
      const optRes = await client.query(
        `INSERT INTO ${db.t('poll_options')} (poll_id, ordering, votes_count)
         VALUES ($1, $2, 0) RETURNING id`,
        [poll.id, i]
      );
      await client.query(
        `INSERT INTO ${db.t('poll_option_translations')} (option_id, language_id, label)
         VALUES ($1, $2, $3)`,
        [optRes.rows[0].id, langObj.lang_id, label]
      );
    }

    return poll.id;
  }).then((id) => findById(id, langObj.sef, { includeUnpublished: true }));
}

async function updatePoll(id, payload) {
  const pollId = Number(id);
  const langObj = await resolveLangRow(payload.language || 'en');

  return runTx(async (client) => {
    const sets = ['updated_at = NOW()'];
    const params = [];
    const addField = (col, val) => {
      params.push(val);
      sets.push(`${col} = $${params.length}`);
    };

    if (payload.scope !== undefined) addField('scope', payload.scope === 'article' ? 'article' : 'general');
    if (payload.article_id !== undefined) addField('article_id', payload.article_id ? Number(payload.article_id) : null);
    if (payload.position !== undefined) addField('position', String(payload.position || 'none'));
    if (payload.access_mode !== undefined) addField('access_mode', payload.access_mode);
    if (payload.allow_multiple !== undefined) addField('allow_multiple', Number(payload.allow_multiple) === 1 ? 1 : 0);
    if (payload.allow_revote !== undefined) addField('allow_revote', Number(payload.allow_revote) === 1 ? 1 : 0);
    if (payload.results_visibility !== undefined) addField('results_visibility', payload.results_visibility);
    if (payload.state !== undefined) addField('state', Number(payload.state) === 1 ? 1 : 0);
    if (payload.is_closed !== undefined) addField('is_closed', Number(payload.is_closed) === 1 ? 1 : 0);
    if (payload.closes_at !== undefined) addField('closes_at', payload.closes_at || null);
    if (payload.ordering !== undefined) addField('ordering', Number(payload.ordering) || 0);

    params.push(pollId);
    await client.query(
      `UPDATE ${db.t('polls')} SET ${sets.join(', ')} WHERE id = $${params.length}`,
      params
    );

    if (payload.title !== undefined) {
      const title = String(payload.title || '').trim();
      const slug = await ensureUniqueSlug(
        client,
        langObj.lang_id,
        resolveAlias(payload.slug || payload.alias, title),
        pollId
      );
      await client.query(
        `INSERT INTO ${db.t('poll_translations')}
         (poll_id, language_id, title, slug, description, meta_title, meta_description, meta_keywords, status, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'published', NOW())
         ON CONFLICT (poll_id, language_id) DO UPDATE SET
           title = EXCLUDED.title,
           slug = EXCLUDED.slug,
           description = EXCLUDED.description,
           meta_title = EXCLUDED.meta_title,
           meta_description = EXCLUDED.meta_description,
           meta_keywords = EXCLUDED.meta_keywords,
           status = 'published',
           updated_at = NOW()`,
        [
          pollId,
          langObj.lang_id,
          title,
          slug,
          String(payload.description || ''),
          String(payload.meta_title || ''),
          String(payload.meta_description || ''),
          String(payload.meta_keywords || '')
        ]
      );
    }

    if (Array.isArray(payload.options)) {
      const keepIds = [];
      for (let i = 0; i < payload.options.length; i++) {
        const item = payload.options[i];
        const optId = typeof item === 'object' && item.id ? Number(item.id) : null;
        const label = String(typeof item === 'string' ? item : (item?.label || '')).trim();
        if (!label) continue;

        if (optId) {
          keepIds.push(optId);
          await client.query(
            `UPDATE ${db.t('poll_options')} SET ordering = $1 WHERE id = $2 AND poll_id = $3`,
            [i, optId, pollId]
          );
          await client.query(
            `INSERT INTO ${db.t('poll_option_translations')} (option_id, language_id, label)
             VALUES ($1, $2, $3)
             ON CONFLICT (option_id, language_id) DO UPDATE SET label = EXCLUDED.label`,
            [optId, langObj.lang_id, label]
          );
        } else {
          const ins = await client.query(
            `INSERT INTO ${db.t('poll_options')} (poll_id, ordering, votes_count)
             VALUES ($1, $2, 0) RETURNING id`,
            [pollId, i]
          );
          const newOptId = ins.rows[0].id;
          keepIds.push(newOptId);
          await client.query(
            `INSERT INTO ${db.t('poll_option_translations')} (option_id, language_id, label)
             VALUES ($1, $2, $3)`,
            [newOptId, langObj.lang_id, label]
          );
        }
      }

      if (keepIds.length > 0) {
        await client.query(
          `DELETE FROM ${db.t('poll_options')} WHERE poll_id = $1 AND NOT (id = ANY($2::int[]))`,
          [pollId, keepIds]
        );
      }
    }
  }).then(() => findById(pollId, langObj.sef, { includeUnpublished: true }));
}

async function removePoll(id) {
  await db.query(`DELETE FROM ${db.t('polls')} WHERE id = $1`, [Number(id)]);
}

async function getUserVoteOptionIds(pollId, { userId = null, voterHash = '' }) {
  if (userId) {
    const { rows } = await db.query(
      `SELECT option_id FROM ${db.t('poll_votes')} WHERE poll_id = $1 AND user_id = $2`,
      [Number(pollId), Number(userId)]
    );
    if (rows.length > 0) return rows.map((r) => Number(r.option_id));
  }
  if (voterHash) {
    const { rows } = await db.query(
      `SELECT option_id FROM ${db.t('poll_votes')} WHERE poll_id = $1 AND voter_hash = $2`,
      [Number(pollId), String(voterHash)]
    );
    return rows.map((r) => Number(r.option_id));
  }
  return [];
}

async function recordVote(pollId, optionIds, { userId = null, voterHash = '', allowRevote = false }) {
  const pid = Number(pollId);
  const uniqueOpts = [...new Set(optionIds.map(Number).filter((n) => n > 0))];

  return runTx(async (client) => {
    await client.query(`SELECT id FROM ${db.t('polls')} WHERE id = $1 FOR UPDATE`, [pid]);

    const existingRes = userId
      ? await client.query(`SELECT id, option_id FROM ${db.t('poll_votes')} WHERE poll_id = $1 AND user_id = $2`, [pid, Number(userId)])
      : await client.query(`SELECT id, option_id FROM ${db.t('poll_votes')} WHERE poll_id = $1 AND voter_hash = $2`, [pid, String(voterHash)]);

    if (existingRes.rows.length > 0) {
      if (!allowRevote) {
        return { alreadyVoted: true };
      }
      for (const oldRow of existingRes.rows) {
        await client.query(
          `UPDATE ${db.t('poll_options')} SET votes_count = GREATEST(0, votes_count - 1) WHERE id = $1`,
          [oldRow.option_id]
        );
      }
      if (userId) {
        await client.query(`DELETE FROM ${db.t('poll_votes')} WHERE poll_id = $1 AND user_id = $2`, [pid, Number(userId)]);
      } else {
        await client.query(`DELETE FROM ${db.t('poll_votes')} WHERE poll_id = $1 AND voter_hash = $2`, [pid, String(voterHash)]);
      }
    }

    for (const optId of uniqueOpts) {
      await client.query(
        `INSERT INTO ${db.t('poll_votes')} (poll_id, option_id, user_id, voter_hash) VALUES ($1, $2, $3, $4)`,
        [pid, optId, userId ? Number(userId) : null, String(voterHash || '')]
      );
      await client.query(
        `UPDATE ${db.t('poll_options')} SET votes_count = votes_count + 1 WHERE id = $1 AND poll_id = $2`,
        [optId, pid]
      );
    }

    return { alreadyVoted: false };
  });
}

module.exports = {
  findById,
  findByPosition,
  findAllForAdmin,
  createPoll,
  updatePoll,
  removePoll,
  getUserVoteOptionIds,
  recordVote
};

async function removePoll(id) {
  await db.query(`DELETE FROM ${db.t('polls')} WHERE id = $1`, [Number(id)]);
}

async function getUserVoteOptionIds(pollId, { userId = null, voterHash = '' }) {
  if (userId) {
    const { rows } = await db.query(
      `SELECT option_id FROM ${db.t('poll_votes')} WHERE poll_id = $1 AND user_id = $2`,
      [Number(pollId), Number(userId)]
    );
    if (rows.length > 0) return rows.map((r) => Number(r.option_id));
  }
  if (voterHash) {
    const { rows } = await db.query(
      `SELECT option_id FROM ${db.t('poll_votes')} WHERE poll_id = $1 AND voter_hash = $2`,
      [Number(pollId), String(voterHash)]
    );
    return rows.map((r) => Number(r.option_id));
  }
  return [];
}

async function recordVote(pollId, optionIds, { userId = null, voterHash = '', allowRevote = false }) {
  const pid = Number(pollId);
  const uniqueOpts = [...new Set(optionIds.map(Number).filter((n) => n > 0))];

  return runTx(async (client) => {
    await client.query(`SELECT id FROM ${db.t('polls')} WHERE id = $1 FOR UPDATE`, [pid]);

    const existingRes = userId
      ? await client.query(`SELECT id, option_id FROM ${db.t('poll_votes')} WHERE poll_id = $1 AND user_id = $2`, [pid, Number(userId)])
      : await client.query(`SELECT id, option_id FROM ${db.t('poll_votes')} WHERE poll_id = $1 AND voter_hash = $2`, [pid, String(voterHash)]);

    if (existingRes.rows.length > 0) {
      if (!allowRevote) {
        return { alreadyVoted: true };
      }
      for (const oldRow of existingRes.rows) {
        await client.query(
          `UPDATE ${db.t('poll_options')} SET votes_count = GREATEST(0, votes_count - 1) WHERE id = $1`,
          [oldRow.option_id]
        );
      }
      if (userId) {
        await client.query(`DELETE FROM ${db.t('poll_votes')} WHERE poll_id = $1 AND user_id = $2`, [pid, Number(userId)]);
      } else {
        await client.query(`DELETE FROM ${db.t('poll_votes')} WHERE poll_id = $1 AND voter_hash = $2`, [pid, String(voterHash)]);
      }
    }

    for (const optId of uniqueOpts) {
      await client.query(
        `INSERT INTO ${db.t('poll_votes')} (poll_id, option_id, user_id, voter_hash) VALUES ($1, $2, $3, $4)`,
        [pid, optId, userId ? Number(userId) : null, String(voterHash || '')]
      );
      await client.query(
        `UPDATE ${db.t('poll_options')} SET votes_count = votes_count + 1 WHERE id = $1 AND poll_id = $2`,
        [optId, pid]
      );
    }

    return { alreadyVoted: false };
  });
}

module.exports = {
  findById,
  findByPosition,
  findAllForAdmin,
  createPoll,
  updatePoll,
  removePoll,
  getUserVoteOptionIds,
  recordVote
};
