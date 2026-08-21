import type { D1DatabaseLike, PagesContext } from '../../_types'
import { json } from '../../_types'
import { buildZhihuTopicPack } from '../../_zhihuTopicPack'

interface Env {
  DB?: D1DatabaseLike
  ZHIHU_ACCESS_SECRET?: string
  ZHIHU_ZHIDA_MODEL?: string
}

interface TopicPackRow {
  pack_json: string
}

export const onRequestGet = async (context: PagesContext<Env>): Promise<Response> => {
  if (!context.env.DB) return json({ packs: [] })
  try {
    const result = await context.env.DB.prepare('SELECT pack_json FROM topic_packs ORDER BY updated_at DESC LIMIT 20').all<TopicPackRow>()
    const packs = (result.results || []).flatMap((row) => {
      try { return [JSON.parse(row.pack_json)] } catch { return [] }
    })
    return json({ packs })
  } catch {
    return json({ packs: [] })
  }
}

export const onRequestPost = async (context: PagesContext<Env>): Promise<Response> => {
  let body: { seedId?: string }
  try {
    body = await context.request.json() as { seedId?: string }
  } catch {
    return json({ error: 'invalid_json' }, 400)
  }
  if (!body.seedId) return json({ error: 'missing_seed_id' }, 400)
  const secret = context.env.ZHIHU_ACCESS_SECRET?.trim()
  if (!secret) return json({ error: 'zhihu_not_configured' }, 503)

  try {
    const pack = await buildZhihuTopicPack({
      seedId: body.seedId,
      secret,
      model: context.env.ZHIHU_ZHIDA_MODEL,
    })
    if (context.env.DB) {
      const payload = JSON.stringify(pack)
      await context.env.DB.prepare(
        `INSERT INTO topic_packs (id, question_title, question_url, query, pack_json, source_hash, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, unixepoch())
         ON CONFLICT(id) DO UPDATE SET
           question_title = excluded.question_title,
           question_url = excluded.question_url,
           query = excluded.query,
           pack_json = excluded.pack_json,
           source_hash = excluded.source_hash,
           updated_at = excluded.updated_at`,
      ).bind(pack.id, pack.questionTitle, pack.questionUrl, pack.query, payload, pack.sources.map((source) => source.contentId).join(':')).run()
    }
    return json({ pack })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'unknown_error'
    if (message === 'unknown_seed') return json({ error: message }, 404)
    if (message === 'zhihu_rate_limited') return json({ error: message }, 429)
    return json({ error: message }, 502)
  }
}
