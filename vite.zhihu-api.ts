import type { ServerResponse } from 'node:http'
import type { Connect } from 'vite'
import { buildZhihuTopicPack } from './functions/_zhihuTopicPack.ts'

type JsonBody = Record<string, unknown>
const localTopicPacks = new Map<string, unknown>()

function readBody(req: Connect.IncomingMessage): Promise<JsonBody> {
  return new Promise((resolve, reject) => {
    let raw = ''
    req.on('data', (chunk) => {
      raw += chunk
      if (raw.length > 250_000) reject(new Error('request_too_large'))
    })
    req.on('end', () => {
      try { resolve(raw ? JSON.parse(raw) : {}) } catch (error) { reject(error) }
    })
    req.on('error', reject)
  })
}

function send(res: ServerResponse, status: number, data: unknown) {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  res.end(JSON.stringify(data))
}

function authHeaders(secret: string) {
  return {
    Authorization: `Bearer ${secret}`,
    'X-Request-Timestamp': String(Math.floor(Date.now() / 1000)),
    'Content-Type': 'application/json',
  }
}

export function zhihuApiPlugin() {
  return {
    name: 'tanpai-zhihu-api',
    configureServer(server: { middlewares: Connect.Server }) {
      server.middlewares.use('/api/topic-packs', async (req, res) => {
        if (req.method === 'GET') return send(res, 200, { packs: [...localTopicPacks.values()] })
        if (req.method !== 'POST') return send(res, 405, { error: 'method_not_allowed' })
        const secret = process.env.ZHIHU_ACCESS_SECRET?.trim()
        if (!secret) return send(res, 503, { error: 'zhihu_not_configured' })
        try {
          const body = await readBody(req)
          const seedId = typeof body.seedId === 'string' ? body.seedId : ''
          if (!seedId) return send(res, 400, { error: 'missing_seed_id' })
          const pack = await buildZhihuTopicPack({
            seedId,
            secret,
            model: process.env.ZHIHU_ZHIDA_MODEL,
          })
          localTopicPacks.set(pack.id, pack)
          return send(res, 200, { pack })
        } catch (error) {
          const message = error instanceof Error ? error.message : 'unknown_error'
          return send(res, message === 'zhihu_rate_limited' ? 429 : 502, { error: message })
        }
      })

      server.middlewares.use('/api/zhihu', async (req, res) => {
        const secret = process.env.ZHIHU_ACCESS_SECRET?.trim()
        if (!secret) return send(res, 503, { error: 'zhihu_not_configured' })
        const url = new URL(req.url ?? '/', 'http://localhost')
        try {
          if (req.method === 'GET' && url.pathname === '/search') {
            const query = (url.searchParams.get('query') || '').trim()
            if (!query) return send(res, 400, { error: 'missing_query' })
            const upstream = new URL('https://developer.zhihu.com/api/v1/content/zhihu_search')
            upstream.searchParams.set('Query', query)
            upstream.searchParams.set('Count', url.searchParams.get('count') || '10')
            const response = await fetch(upstream, { headers: authHeaders(secret) })
            if (!response.ok) return send(res, response.status === 429 ? 429 : 502, { error: 'zhihu_upstream_error' })
            return send(res, 200, { sourceMode: 'zhihu_search', fetchedFrom: 'zhihu_search', data: await response.json() })
          }

          if (req.method === 'GET' && url.pathname === '/hot') {
            const upstream = new URL('https://developer.zhihu.com/api/v1/content/hot_list')
            upstream.searchParams.set('Limit', url.searchParams.get('limit') || '10')
            const response = await fetch(upstream, { headers: authHeaders(secret) })
            if (!response.ok) return send(res, response.status === 429 ? 429 : 502, { error: 'zhihu_upstream_error' })
            return send(res, 200, { sourceMode: 'hot_list', fetchedFrom: 'hot_list', data: await response.json() })
          }

          if (req.method === 'POST' && url.pathname === '/answer') {
            const body = await readBody(req)
            const model = typeof body.model === 'string' ? body.model : (process.env.ZHIHU_ZHIDA_MODEL || 'zhida-fast-1p5')
            const response = await fetch('https://developer.zhihu.com/v1/chat/completions', {
              method: 'POST',
              headers: authHeaders(secret),
              body: JSON.stringify({ model, messages: body.messages, stream: false }),
            })
            if (!response.ok) return send(res, response.status === 429 ? 429 : 502, { error: 'zhihu_upstream_error' })
            const data = await response.json() as { choices?: Array<{ message?: { content?: string } }> }
            return send(res, 200, { model, content: data.choices?.[0]?.message?.content || '', data })
          }
          return send(res, 404, { error: 'not_found' })
        } catch (error) {
          return send(res, 502, { error: error instanceof Error ? error.message : 'zhihu_unavailable' })
        }
      })
    },
  }
}
