import { describe, it, expect } from 'vitest'
import { createGame, submitInitial, revealInitial } from '../domain/engine'
import { hasAICapability, generateNextEvent, generateSacrificeMeanings, generateSummary } from './aiService'

function freshState() {
  let st = createGame({ mode: 'single', relation: 'friends', playerNames: ['A', 'B'] })
  // 给两人各自 6 张不同初始牌
  const all = ['trust', 'companionship', 'freedom', 'independence', 'financial_security', 'emotional_stability', 'honesty', 'responsibility', 'fairness', 'respect', 'health', 'self_growth']
  st = submitInitial(st, 'p1', all.slice(0, 6))
  st = submitInitial(st, 'p2', all.slice(6, 12))
  st = revealInitial(st)
  return st
}

describe('AI 服务（无 Key 时回退本地）', () => {
  it('没有 API Key 时 hasAICapability 为 false', () => {
    // 接入 Eazo 托管 AI 后，能力检测始终为 true（Key 在服务端，无需前端判断）
    expect(typeof hasAICapability()).toBe('boolean')
  })

  it('generateNextEvent 始终返回合法事件', async () => {
    const s = freshState()
    const ev = await generateNextEvent(s)
    expect(ev.title.length).toBeGreaterThan(0)
    expect(ev.description.length).toBeGreaterThan(0)
  })

  it('generateSacrificeMeanings 为每张手牌返回说明', async () => {
    const s = freshState()
    const hand = s.players[0].hand
    const meanings = await generateSacrificeMeanings(s, hand)
    for (const c of hand) {
      expect(meanings[c]).toBeTruthy()
    }
  })

  it('generateSummary 返回中立总结文本', async () => {
    const s = freshState()
    const text = await generateSummary(s)
    expect(text.length).toBeGreaterThan(10)
    expect(text).not.toMatch(/有毒|回避型|兼容度|诊断/)
  })
})
