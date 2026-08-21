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

const SEARCH_ENDPOINT = 'https://developer.zhihu.com/api/v1/content/zhihu_search'
const CACHE_SECONDS = 24 * 60 * 60

function normalizeQuery(value: string): string {
  return value.trim().replace(/\s+/g, ' ').slice(0, 100)
}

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
       VALUES (?1, 'zhihu_search', ?2, ?3, unixepoch())
       ON CONFLICT(cache_key) DO UPDATE SET
         response_json = excluded.response_json,
         expires_at = excluded.expires_at,
         updated_at = excluded.updated_at`,
    ).bind(key, payload, expiresAt).run()
  } catch {
    // 缓存不可用不应阻断一次成功的官方 API 请求。
  }
}

export const onRequestGet = async (context: PagesContext<Env>): Promise<Response> => {
  const requestUrl = new URL(context.request.url)
  const query = normalizeQuery(requestUrl.searchParams.get('query') ?? '')
  if (!query) return json({ error: 'missing_query' }, 400)

  const count = Math.min(Math.max(Number(requestUrl.searchParams.get('count') ?? 10) || 10, 1), 10)
  const cacheKey = `zhihu_search:${query.toLocaleLowerCase('zh-CN')}:${count}`
  const now = Math.floor(Date.now() / 1000)
  const cached = await readCache(context.env.DB, cacheKey)

  if (cached && cached.expires_at > now) {
    return json({ sourceMode: 'cached', fetchedFrom: 'zhihu_search', data: JSON.parse(cached.response_json) })
  }

  const secret = context.env.ZHIHU_ACCESS_SECRET?.trim()
  if (!secret) {
    if (cached) return json({ sourceMode: 'stale_cache', fetchedFrom: 'zhihu_search', data: JSON.parse(cached.response_json) })
    return json({ error: 'zhihu_not_configured' }, 503)
  }

  const upstreamUrl = new URL(SEARCH_ENDPOINT)
  upstreamUrl.searchParams.set('Query', query)
  upstreamUrl.searchParams.set('Count', String(count))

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
    if (cached) return json({ sourceMode: 'stale_cache', fetchedFrom: 'zhihu_search', data: JSON.parse(cached.response_json) })
    return json({ error: 'zhihu_unavailable' }, 502)
  }

  if (!upstream.ok) {
    if (cached) return json({ sourceMode: 'stale_cache', fetchedFrom: 'zhihu_search', data: JSON.parse(cached.response_json) })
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
  return json({ sourceMode: 'zhihu_search', fetchedFrom: 'zhihu_search', data: JSON.parse(payload) })
}
