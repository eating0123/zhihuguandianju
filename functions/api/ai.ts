import type { PagesContext } from '../_types'
import { json } from '../_types'

interface Env {
  DEEPSEEK_API_KEY?: string
  DEEPSEEK_API_BASE?: string
  DEEPSEEK_MODEL?: string
  EAZO_APP_AI_API_BASE?: string
  EAZO_APP_ID?: string
  EAZO_PRIVATE_KEY?: string
  EAZO_AI_MODEL_KEY?: string
}

interface AIRequestBody {
  system?: string
  user?: string
}

interface AIUpstreamResponse {
  choices?: Array<{ message?: { content?: string } }>
}

const MAX_BODY_BYTES = 200_000

export const onRequestPost = async (context: PagesContext<Env>): Promise<Response> => {
  const contentLength = Number(context.request.headers.get('content-length') ?? 0)
  if (contentLength > MAX_BODY_BYTES) return json({ error: 'request_too_large' }, 413)

  let body: AIRequestBody
  try {
    body = (await context.request.json()) as AIRequestBody
  } catch {
    return json({ error: 'invalid_json' }, 400)
  }

  const { system, user } = body
  if (!system || !user) return json({ error: 'missing_fields' }, 400)

  const deepseekKey = context.env.DEEPSEEK_API_KEY ?? ''
  if (deepseekKey) {
    const apiBase = context.env.DEEPSEEK_API_BASE?.replace(/\/$/, '') ?? 'https://api.deepseek.com'
    const model = context.env.DEEPSEEK_MODEL ?? 'deepseek-chat'

    try {
      const upstream = await fetch(`${apiBase}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${deepseekKey}`,
        },
        body: JSON.stringify({
          model,
          messages: [
            { role: 'system', content: system },
            { role: 'user', content: user },
          ],
          stream: false,
          response_format: { type: 'json_object' },
          temperature: 0.7,
          max_tokens: 800,
        }),
      })

      if (!upstream.ok) return json({ error: 'upstream_error' }, upstream.status)

      const data = (await upstream.json()) as AIUpstreamResponse
      const content = data.choices?.[0]?.message?.content
      if (!content) return json({ error: 'empty_response' }, 502)

      try {
        return json({ result: JSON.parse(content) })
      } catch {
        return json({ error: 'invalid_json_response' }, 502)
      }
    } catch {
      return json({ error: 'upstream_unavailable' }, 502)
    }
  }

  const apiBase = context.env.EAZO_APP_AI_API_BASE?.replace(/\/$/, '') ?? 'https://eazo.ai'
  const appId = context.env.EAZO_APP_ID ?? ''
  const privateKey = context.env.EAZO_PRIVATE_KEY ?? ''
  const modelKey = context.env.EAZO_AI_MODEL_KEY ?? 'deepseek.v3.1'

  // 不配置任何模型密钥时，前端会自动使用本地确定性回退。
  if (!appId || !privateKey) return json({ error: 'ai_not_configured' }, 503)

  try {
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

    if (!upstream.ok) return json({ error: 'upstream_error' }, upstream.status)

    const data = (await upstream.json()) as AIUpstreamResponse
    const content = data.choices?.[0]?.message?.content
    if (!content) return json({ error: 'empty_response' }, 502)

    try {
      return json({ result: JSON.parse(content) })
    } catch {
      return json({ error: 'invalid_json_response' }, 502)
    }
  } catch {
    return json({ error: 'upstream_unavailable' }, 502)
  }
}
