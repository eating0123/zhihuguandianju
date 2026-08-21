import type { PagesContext } from '../../_types'
import { json } from '../../_types'

interface Env {
  ZHIHU_ACCESS_SECRET?: string
  ZHIHU_ZHIDA_MODEL?: string
}

interface Message {
  role: 'system' | 'user' | 'assistant'
  content: string
}

interface AnswerBody {
  model?: string
  messages?: Message[]
}

interface ZhidaResponse {
  choices?: Array<{ message?: { content?: string } }>
  [key: string]: unknown
}

const ANSWER_ENDPOINT = 'https://developer.zhihu.com/v1/chat/completions'
const MAX_BODY_BYTES = 200_000
const ALLOWED_MODELS = new Set(['zhida-thinking-1p5', 'zhida-fast-1p5', 'zhida-agent'])

function validMessages(value: unknown): value is Message[] {
  return Array.isArray(value) && value.length > 0 && value.length <= 20 && value.every((item) => {
    if (!item || typeof item !== 'object') return false
    const message = item as Partial<Message>
    return (message.role === 'system' || message.role === 'user' || message.role === 'assistant')
      && typeof message.content === 'string'
      && message.content.trim().length > 0
      && message.content.length <= 20_000
  })
}

export const onRequestPost = async (context: PagesContext<Env>): Promise<Response> => {
  const contentLength = Number(context.request.headers.get('content-length') ?? 0)
  if (contentLength > MAX_BODY_BYTES) return json({ error: 'request_too_large' }, 413)

  let body: AnswerBody
  try {
    body = (await context.request.json()) as AnswerBody
  } catch {
    return json({ error: 'invalid_json' }, 400)
  }

  if (!validMessages(body.messages)) return json({ error: 'invalid_messages' }, 400)

  const secret = context.env.ZHIHU_ACCESS_SECRET?.trim()
  if (!secret) return json({ error: 'zhihu_not_configured' }, 503)

  const requestedModel = body.model ?? context.env.ZHIHU_ZHIDA_MODEL ?? 'zhida-fast-1p5'
  const model = ALLOWED_MODELS.has(requestedModel) ? requestedModel : 'zhida-fast-1p5'
  const now = Math.floor(Date.now() / 1000)

  let upstream: Response
  try {
    upstream = await fetch(ANSWER_ENDPOINT, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${secret}`,
        'X-Request-Timestamp': String(now),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ model, messages: body.messages, stream: false }),
    })
  } catch {
    return json({ error: 'zhihu_unavailable' }, 502)
  }

  if (!upstream.ok) {
    if (upstream.status === 429) return json({ error: 'zhihu_rate_limited' }, 429)
    return json({ error: 'zhihu_upstream_error' }, 502)
  }

  let data: ZhidaResponse
  try {
    data = (await upstream.json()) as ZhidaResponse
  } catch {
    return json({ error: 'zhihu_invalid_response' }, 502)
  }

  const content = data.choices?.[0]?.message?.content
  if (!content) return json({ error: 'zhihu_empty_response' }, 502)
  return json({ model, content, data })
}
