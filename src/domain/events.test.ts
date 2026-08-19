import { describe, it, expect } from 'vitest'
import { pickFirstEvent, localSacrificeMeaning, buildFollowUp, mulberry32, type NextContext } from './events'
import type { EventScenario } from './types'

describe('事件库', () => {
  it('第一轮事件按关系类型确定性选取', () => {
    const a = pickFirstEvent('friends', mulberry32(42))
    const b = pickFirstEvent('friends', mulberry32(42))
    expect(a.id).toBe(b.id)
    expect(a.relation).toBe('friends')
  })

  it('放弃说明：事件覆盖优先，否则回退通用模板', () => {
    const ev: EventScenario = { id: 'fa_money', title: '家庭经济出现问题', description: 'x' }
    expect(localSacrificeMeaning(ev, 'companionship')).toContain('减少共同相处')
    // 不存在覆盖的牌使用通用模板
    const generic = localSacrificeMeaning(ev, 'creativity')
    expect(generic.length).toBeGreaterThan(0)
  })

  it('因果后续事件引用上一轮主导价值', () => {
    const ctx: NextContext = {
      relation: 'family',
      prevEvent: { id: 'fa_care', title: '照护', description: 'x' },
      dominantCard: 'financial_security',
      uniqueCards: ['freedom'],
      roundNumber: 2,
      playerCount: 3,
    }
    const next = buildFollowUp('family', ctx)
    expect(next.description).toContain('经济安全')
  })
})
