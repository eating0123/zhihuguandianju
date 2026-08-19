import type { ServerResponse } from 'node:http'
import type { Connect } from 'vite'

type JsonBody = Record<string, unknown>

function readBody(req: Connect.IncomingMessage): Promise<JsonBody> {
  return new Promise((resolve, reject) => {
    let raw = ''
    req.on('data', (chunk) => {
      raw += chunk
      if (raw.length > 200_000) reject(new Error('请求体过大'))
    })
    req.on('end', () => {
      try {
        resolve(raw ? JSON.parse(raw) : {})
      } catch (err) {
        reject(err)
      }
    })
    req.on('error', reject)
  })
}

function send(res: ServerResponse, status: number, data: unknown) {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.end(JSON.stringify(data))
}

export function aiApiPlugin() {
  return {
    name: 'tandao-ai-api',
    configureServer(server: { middlewares: Connect.Server }) {
      server.middlewares.use('/api/ai', async (req, res) => {
        if (req.method !== 'POST') return send(res, 405, { error: 'method_not_allowed' })

        try {
          const body = await readBody(req)
          const { system, user } = body as { system?: string; user?: string }
          if (!system || !user) return send(res, 400, { error: 'missing_fields' })

          const apiBase = process.env.EAZO_APP_AI_API_BASE?.replace(/\/$/, '') ?? 'https://eazo.ai'
          const appId = process.env.EAZO_APP_ID ?? ''
          const privateKey = process.env.EAZO_PRIVATE_KEY ?? ''
          const modelKey = process.env.EAZO_AI_MODEL_KEY ?? 'deepseek.v3.1'

          if (!appId || !privateKey) return send(res, 503, { error: 'ai_not_configured' })

          const upstream = await fetch(`${apiBase}/api/app-ai/chat`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-eazo-app-id': appId,
              Authorization: `Bearer ${privateKey}`,
            },
            body: JSON.stringify({
              app_id: appId,
              model_key: modelKey,
              messages: [
                { role: 'system', content: system },
                { role: 'user', content: user },
              ],
              stream: false,
              params: { response_format: { type: 'json_object' }, temperature: 0.7 },
            }),
          })

          if (!upstream.ok) {
            const errText = await upstream.text().catch(() => '')
            return send(res, upstream.status, { error: errText.slice(0, 300) })
          }

          const data = (await upstream.json()) as { choices?: { message?: { content?: string } }[] }
          const content = data?.choices?.[0]?.message?.content
          if (!content) return send(res, 500, { error: 'empty_response' })

          let parsed: unknown = null
          try {
            parsed = JSON.parse(content)
          } catch {
            return send(res, 500, { error: 'invalid_json_response' })
          }

          return send(res, 200, { result: parsed })
        } catch (err) {
          const message = err instanceof Error ? err.message : 'unknown_error'
          return send(res, 500, { error: message })
        }
      })
    },
  }
}
