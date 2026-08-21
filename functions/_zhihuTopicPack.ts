import { z } from 'zod'
import { CACHED_TOPIC_PACKS, topicPackSchema, type TopicPack } from '../src/domain/topicPacks.ts'
import { VALUE_BY_ID } from '../src/domain/values.ts'

const SEARCH_ENDPOINT = 'https://developer.zhihu.com/api/v1/content/zhihu_search'
const ANSWER_ENDPOINT = 'https://developer.zhihu.com/v1/chat/completions'

interface SearchItem {
  Title?: string
  ContentType?: string
  ContentID?: string
  ContentText?: string
  Url?: string
  CommentCount?: number
  VoteUpCount?: number
  AuthorName?: string
  AuthorAvatar?: string
  AuthorBadgeText?: string
  AuthorityLevel?: string
  RankingScore?: number
  CommentInfoList?: Array<{ Content?: string }>
}

interface SearchResponse {
  Code?: number
  Message?: string
  Data?: { Items?: SearchItem[] }
}

const generatedAnalysisSchema = z.object({
  stanceClusters: z.array(z.object({
    label: z.string().min(1),
    summary: z.string().min(1),
    sourceContentIds: z.array(z.string()).optional(),
  })).min(2),
  valueConflicts: z.array(z.object({
    leftValueId: z.string(),
    rightValueId: z.string(),
    explanation: z.string().min(1),
    sourceContentIds: z.array(z.string()).optional(),
  })).min(1),
  eventSeeds: z.array(z.object({
    title: z.string().min(1),
    description: z.string().min(1),
    conflictIndex: z.number().int().nonnegative().optional(),
  })).min(1),
})

export interface BuildTopicPackOptions {
  seedId: string
  secret: string
  model?: string
  fetcher?: typeof fetch
}

function stripMarkup(value: string): string {
  return value.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim()
}

function validUrl(value?: string): value is string {
  if (!value) return false
  try {
    new URL(value)
    return true
  } catch {
    return false
  }
}

function jsonFromModel(content: string): unknown {
  const trimmed = content.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')
  const start = trimmed.indexOf('{')
  const end = trimmed.lastIndexOf('}')
  return JSON.parse(start >= 0 && end > start ? trimmed.slice(start, end + 1) : trimmed)
}

function sourceIdsFrom(requested: string[] | undefined, available: string[]): string[] {
  const filtered = (requested ?? []).filter((id) => available.includes(id))
  return filtered.length ? [...new Set(filtered)] : available.slice(0, 3)
}

async function searchZhihu(query: string, secret: string, fetcher: typeof fetch): Promise<SearchItem[]> {
  const url = new URL(SEARCH_ENDPOINT)
  url.searchParams.set('Query', query)
  url.searchParams.set('Count', '8')
  const now = Math.floor(Date.now() / 1000)
  const response = await fetcher(url, {
    headers: {
      Authorization: `Bearer ${secret}`,
      'X-Request-Timestamp': String(now),
      'Content-Type': 'application/json',
    },
  })
  if (!response.ok) throw new Error(response.status === 429 ? 'zhihu_rate_limited' : 'zhihu_search_failed')
  const data = await response.json() as SearchResponse
  if (data.Code !== 0 || !Array.isArray(data.Data?.Items)) throw new Error('zhihu_search_invalid_response')
  return data.Data.Items
}

async function analyzeWithZhida(
  seed: TopicPack,
  sources: TopicPack['sources'],
  secret: string,
  model: string,
  fetcher: typeof fetch,
) {
  const sourceText = sources.slice(0, 6).map((source, index) => [
    `[${index + 1}] contentId=${source.contentId}`,
    `标题：${source.title}`,
    `作者：${source.authorName || '未提供'}`,
    `摘要：${source.summary}`,
  ].join('\n')).join('\n\n')
  const values = Object.values(VALUE_BY_ID).map((value) => `${value.id}=${value.name}`).join('、')
  const prompt = `你在为多人价值取舍游戏整理知乎真实搜索结果。题目是“${seed.questionTitle}”。\n\n${sourceText}\n\n请仅基于上面的来源提炼不同立场，不得虚构作者、数据或原文事实。事件应是关系中会发生的现实两难，不复述具体作者经历，不判断对错。价值 ID 只能取：${values}。只返回严格 JSON，结构为：{"stanceClusters":[{"label":"","summary":"","sourceContentIds":[""]}],"valueConflicts":[{"leftValueId":"","rightValueId":"","explanation":"","sourceContentIds":[""]}],"eventSeeds":[{"title":"","description":"","conflictIndex":0}]}。至少 2 个立场、1 个冲突、1 个事件。`
  const now = Math.floor(Date.now() / 1000)
  const response = await fetcher(ANSWER_ENDPOINT, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${secret}`,
      'X-Request-Timestamp': String(now),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ model, messages: [{ role: 'user', content: prompt }], stream: false }),
  })
  if (!response.ok) throw new Error(response.status === 429 ? 'zhihu_rate_limited' : 'zhida_failed')
  const data = await response.json() as { choices?: Array<{ message?: { content?: string } }> }
  const content = data.choices?.[0]?.message?.content
  if (!content) throw new Error('zhida_empty_response')
  return generatedAnalysisSchema.parse(jsonFromModel(content))
}

export async function buildZhihuTopicPack(options: BuildTopicPackOptions): Promise<TopicPack> {
  const seed = CACHED_TOPIC_PACKS.find((pack) => pack.id === options.seedId)
  if (!seed) throw new Error('unknown_seed')
  const secret = options.secret.trim()
  if (!secret) throw new Error('zhihu_not_configured')
  const fetcher = options.fetcher ?? fetch
  const rawItems = await searchZhihu(seed.query, secret, fetcher)
  const sources: TopicPack['sources'] = rawItems.flatMap((item) => {
    if (!item.ContentID || !item.Title || !item.Url || !validUrl(item.Url)) return []
    const avatar = validUrl(item.AuthorAvatar) ? item.AuthorAvatar : undefined
    return [{
      contentId: item.ContentID,
      contentType: item.ContentType || 'Unknown',
      title: stripMarkup(item.Title).slice(0, 160),
      summary: stripMarkup(item.ContentText || '').slice(0, 800),
      url: item.Url,
      authorName: stripMarkup(item.AuthorName || '知乎用户').slice(0, 60),
      authorAvatar: avatar,
      authorBadgeText: stripMarkup(item.AuthorBadgeText || '').slice(0, 80) || undefined,
      voteUpCount: Math.max(0, Math.trunc(item.VoteUpCount || 0)),
      commentCount: Math.max(0, Math.trunc(item.CommentCount || 0)),
      authorityLevel: item.AuthorityLevel || '',
      rankingScore: Number(item.RankingScore || 0),
      selectedComments: (item.CommentInfoList || []).flatMap((comment) => comment.Content ? [stripMarkup(comment.Content).slice(0, 240)] : []).slice(0, 3),
    }]
  })
  if (!sources.length) throw new Error('zhihu_no_results')

  let analysisMode: 'zhida' | 'template' = 'zhida'
  let analysis: z.infer<typeof generatedAnalysisSchema>
  try {
    analysis = await analyzeWithZhida(seed, sources, secret, options.model || 'zhida-fast-1p5', fetcher)
  } catch (error) {
    console.warn('[topic-pack] 知乎直答整理失败，改用安全模板：', error instanceof Error ? error.message : 'unknown_error')
    analysisMode = 'template'
    analysis = {
      stanceClusters: seed.stanceClusters.map(({ label, summary }) => ({ label, summary })),
      valueConflicts: seed.valueConflicts.map(({ leftValueId, rightValueId, explanation }) => ({ leftValueId, rightValueId, explanation })),
      eventSeeds: seed.eventSeeds.map(({ title, description }) => ({ title, description, conflictIndex: 0 })),
    }
  }

  const availableIds = sources.map((source) => source.contentId)
  const conflicts = analysis.valueConflicts.slice(0, 3).flatMap((conflict, index) => {
    if (!VALUE_BY_ID[conflict.leftValueId] || !VALUE_BY_ID[conflict.rightValueId]) return []
    return [{
      id: `conflict-${index + 1}`,
      leftValueId: conflict.leftValueId,
      rightValueId: conflict.rightValueId,
      explanation: conflict.explanation.slice(0, 80),
      sourceContentIds: sourceIdsFrom(conflict.sourceContentIds, availableIds),
    }]
  })
  const safeConflicts = conflicts.length ? conflicts : seed.valueConflicts
  const pack = {
    id: seed.id,
    questionTitle: seed.questionTitle,
    questionUrl: sources[0].url,
    query: seed.query,
    sourceMode: 'zhihu_search' as const,
    analysisMode,
    fetchedAt: Date.now(),
    sources,
    stanceClusters: analysis.stanceClusters.slice(0, 4).map((stance, index) => ({
      id: `stance-${index + 1}`,
      label: stance.label.slice(0, 32),
      summary: stance.summary.slice(0, 180),
      sourceContentIds: sourceIdsFrom(stance.sourceContentIds, availableIds),
    })),
    valueConflicts: safeConflicts,
    eventSeeds: analysis.eventSeeds.slice(0, 4).map((event) => ({
      title: event.title.slice(0, 40),
      description: event.description.slice(0, 200),
      conflictId: safeConflicts[Math.min(event.conflictIndex || 0, safeConflicts.length - 1)].id,
    })),
  }
  return topicPackSchema.parse(pack)
}
