import type { D1DatabaseLike, PagesContext } from '../../_types'
import { json } from '../../_types'

interface Env {
  DB?: D1DatabaseLike
  ZHIHU_ACCESS_SECRET?: string
}

interface CacheRow {
  response_json: string
  expires_at: number
}

const HOT_ENDPOINT = 'https://developer.zhihu.com/api/v1/content/hot_list'
const CACHE_SECONDS = 60 * 60

async function readCache(db: D1DatabaseLike | undefined, key: string): Promise<CacheRow | null> {
  if (!db) return null
  try {
    return await db.prepare('SELECT response_json, expires_at FROM zhihu_api_cache WHERE cache_key = ?1')
      .bind(key)
      .first<CacheRow>()
  } catch {
    return null
  }
}

async function writeCache(db: D1DatabaseLike | undefined, key: string, payload: string, expiresAt: number) {
  if (!db) return
  try {
    await db.prepare(
      `INSERT INTO zhihu_api_cache (cache_key, endpoint, response_json, expires_at, updated_at)
       VALUES (?1, 'hot_list', ?2, ?3, unixepoch())
       ON CONFLICT(cache_key) DO UPDATE SET
         response_json = excluded.response_json,
         expires_at = excluded.expires_at,
         updated_at = excluded.updated_at`,
    ).bind(key, payload, expiresAt).run()
  } catch {
    // 热榜成功时，缓存写入失败不影响本次响应。
  }
}

export const onRequestGet = async (context: PagesContext<Env>): Promise<Response> => {
  const requestUrl = new URL(context.request.url)
  const limit = Math.min(Math.max(Number(requestUrl.searchParams.get('limit') ?? 10) || 10, 1), 30)
  const cacheKey = `hot_list:${limit}`
  const now = Math.floor(Date.now() / 1000)
  const cached = await readCache(context.env.DB, cacheKey)

  if (cached && cached.expires_at > now) {
    return json({ sourceMode: 'cached', fetchedFrom: 'hot_list', data: JSON.parse(cached.response_json) })
  }

  const secret = context.env.ZHIHU_ACCESS_SECRET?.trim()
  if (!secret) {
    if (cached) return json({ sourceMode: 'stale_cache', fetchedFrom: 'hot_list', data: JSON.parse(cached.response_json) })
    return json({ error: 'zhihu_not_configured' }, 503)
  }

  const upstreamUrl = new URL(HOT_ENDPOINT)
  upstreamUrl.searchParams.set('Limit', String(limit))

  let upstream: Response
  try {
    upstream = await fetch(upstreamUrl, {
      headers: {
        Authorization: `Bearer ${secret}`,
        'X-Request-Timestamp': String(now),
        'Content-Type': 'application/json',
      },
    })
  } catch {
    if (cached) return json({ sourceMode: 'stale_cache', fetchedFrom: 'hot_list', data: JSON.parse(cached.response_json) })
    return json({ error: 'zhihu_unavailable' }, 502)
  }

  if (!upstream.ok) {
    if (cached) return json({ sourceMode: 'stale_cache', fetchedFrom: 'hot_list', data: JSON.parse(cached.response_json) })
    if (upstream.status === 429) return json({ error: 'zhihu_rate_limited' }, 429)
    return json({ error: 'zhihu_upstream_error' }, 502)
  }

  const payload = await upstream.text()
  try {
    JSON.parse(payload)
  } catch {
    return json({ error: 'zhihu_invalid_response' }, 502)
  }

  await writeCache(context.env.DB, cacheKey, payload, now + CACHE_SECONDS)
  return json({ sourceMode: 'hot_list', fetchedFrom: 'hot_list', data: JSON.parse(payload) })
}
