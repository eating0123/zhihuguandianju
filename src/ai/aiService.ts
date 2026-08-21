import type { GameState, EventScenario } from '../domain/types'
import { nextEventFor, groupStats } from '../domain/engine'
import { localSacrificeMeaning, buildSource } from '../domain/events'
import { getCardName } from '../domain/values'
import { safeParseEvent, safeParseSacrifices, safeParseSummary, type AISacrifice } from '../domain/schema'
import { relationLabel } from '../domain/relations'
import { primaryConflict, topicPackById } from '../domain/topicPacks'

/**
 * AI 能力检测：只要能走 /api/ai 代理就认为有 AI。
 * Eazo 托管 key 写在服务端 .env，前端无法直接判断；这里调用时若代理返回
 * ai_not_configured / 网络失败则自动回退，不需要前端做能力判断。
 */
export function hasAICapability(): boolean {
  return true
}

async function chatJSON(system: string, user: string): Promise<unknown | null> {
  try {
    const res = await fetch('/api/ai', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ system, user }),
    })
    if (!res.ok) return null
    const data = (await res.json()) as { result?: unknown; error?: string }
    if (data.error || !data.result) return null
    return data.result
  } catch {
    return null
  }
}

const SENSITIVE = ['家暴', '自杀', '暴力', '犯罪', '重病', '确诊', '死亡', '违法', '赌博', '药物成瘾']

function sanitize(text: string): string {
  let t = text
  for (const s of SENSITIVE) t = t.split(s).join('')
  return t.trim()
}

/** 生成下一轮事件（有因果、引用上一轮真实选择）；AI 失败时回退本地 */
export async function generateNextEvent(state: GameState): Promise<EventScenario> {
  const topicPack = topicPackById(state.topicPackId)
  const last = state.rounds[state.rounds.length - 1]
  const lastStats = last
    ? last.sacrifices.reduce<Record<string, number>>((acc, s) => {
        acc[s.cardId] = (acc[s.cardId] ?? 0) + 1
        return acc
      }, {})
    : {}
  const dominant = Object.entries(lastStats).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null
  const unique = Object.entries(lastStats).filter(([, n]) => n === 1).map(([c]) => c)
  const source = last
    ? buildSource({ relation: state.relation, prevEvent: last.event, dominantCard: dominant, uniqueCards: unique, roundNumber: state.rounds.length + 1, playerCount: state.players.length })
    : ''

  const playerInfo = state.players
    .map((p) => `玩家「${p.name}」当前手牌：${p.hand.map(getCardName).join('、') || '（无）'}`)
    .join('\n')

  const system = `你是一个为多人观点游戏《摊牌·知乎观点局》编写剧情的助手。关系类型：${relationLabel(state.relation)}。本局议题：${state.topicTitle ?? '未指定'}。核心价值冲突：${primaryConflict(topicPack)}。
要求：
- 只输出一个 JSON 对象，字段为 title（不超过 24 字）、description（不超过 120 字）、source（不超过 80 字，承接上一轮，说明"因为上一轮……这一轮发生了"）。
- 事件必须基于上一轮真实选择产生因果，不能随机抽题。
- 严禁包含家暴、自杀、严重疾病诊断、违法行为等可能造成强烈心理伤害的内容。
- 不评判、不诊断、不给出道德结论。`
  const user = `本局议题：${state.topicTitle ?? '未指定'}\n上一轮事件：${last?.event.title ?? '（第一轮）'}\n上一轮实际退让分布：${last ? Object.entries(lastStats).map(([c, n]) => `${getCardName(c)}×${n}`).join('，') : '（无）'}\n${playerInfo}\n请生成下一轮共同事件。`

  const raw = await chatJSON(system, user)
  const parsed = safeParseEvent(raw)
  if (parsed) {
    return {
      id: `ai_${Date.now()}`,
      title: sanitize(parsed.title),
      description: sanitize(parsed.description),
      source: sanitize(parsed.source ?? source),
    }
  }
  return nextEventFor(state)
}

/** 为当前手牌生成"让该价值退让意味着什么"；失败时回退本地 */
export async function generateSacrificeMeanings(
  state: GameState,
  hand: string[],
): Promise<Record<string, string>> {
  const round = state.rounds[state.rounds.length - 1]
  const event = round?.event
  if (!event) return {}

  const system = `你是《摊牌》游戏的文案助手。请用 JSON 输出一个对象，键为价值牌 id，值为一句"让该价值暂时退让意味着什么"的说明（不超过 40 字，不评判、不诊断）。`
  const user = `当前共同事件：${event.title}。${event.description}\n需要说明的价值牌：${hand.join('、')}。`

  const raw = await chatJSON(system, user)
  const parsed = safeParseSacrifices(raw)
  if (parsed) {
    const out: Record<string, string> = {}
    for (const s of parsed as AISacrifice[]) {
      if (hand.includes(s.cardId)) out[s.cardId] = sanitize(s.meaning)
    }
    for (const c of hand) if (!out[c]) out[c] = localSacrificeMeaning(event, c)
    return out
  }
  const out: Record<string, string> = {}
  for (const c of hand) out[c] = localSacrificeMeaning(event, c)
  return out
}

/** 中立、不诊断的总结；失败时回退本地 */
export async function generateSummary(state: GameState): Promise<string> {
  const stats = groupStats(state)
  const playerLines = state.players
    .map((p) => `「${p.name}」最后保留了：${p.hand.map(getCardName).join('、') || '（无）'}`)
    .join('\n')
  const common = stats.mostRetained.map(getCardName).join('、') || '各自不同的价值'
  const diff = stats.mostDifferentiated ? getCardName(stats.mostDifferentiated) : null

  const system = `你是《摊牌》游戏的总结助手。只输出 JSON：{ "text": 一段不超过 200 字的中立总结 }。不评判、不诊断、不计算兼容度、不给出人格或关系标签。`
  const user = `本局议题：${state.topicTitle ?? '未指定'}。关系类型：${relationLabel(state.relation)}。\n${playerLines}\n群体最常共同保留：${common}。差异最大的价值：${diff ?? '无明显差异'}。请写一段中立总结。`

  const raw = await chatJSON(system, user)
  const parsed = safeParseSummary(raw)
  if (parsed) return sanitize(parsed.text)

  const intro = `这一局里，每位玩家都从六张牌出发，最后各自留下了两张。`
  const note = diff
    ? `关于「${diff}」，你们的选择出现了明显的分叉——有人愿意先让它退让，有人选择留住它，这本身没有对错。`
    : `你们的选择整体比较接近，取舍的方向有不少重合。`
  const close = `摊牌不是要评出谁对谁错，只是把"舍什么、留什么"这件事摊开来，让彼此看得见。`
  return `${intro}${note}${close}`
}
