// 18 张价值牌（初始牌库）
export interface ValueCard {
  id: string
  name: string
  /** 用于海报/卡片的简短意象，仅装饰，不评价 */
  glyph: string
}

export const VALUE_CARDS: ValueCard[] = [
  { id: 'trust', name: '信任', glyph: '信' },
  { id: 'companionship', name: '陪伴', glyph: '伴' },
  { id: 'freedom', name: '自由', glyph: '由' },
  { id: 'independence', name: '独立', glyph: '立' },
  { id: 'financial_security', name: '经济安全', glyph: '安' },
  { id: 'emotional_stability', name: '情绪稳定', glyph: '稳' },
  { id: 'honesty', name: '坦诚', glyph: '诚' },
  { id: 'responsibility', name: '责任', glyph: '责' },
  { id: 'fairness', name: '公平', glyph: '平' },
  { id: 'respect', name: '尊重', glyph: '敬' },
  { id: 'health', name: '健康', glyph: '康' },
  { id: 'self_growth', name: '自我成长', glyph: '长' },
  { id: 'belonging', name: '归属感', glyph: '属' },
  { id: 'boundaries', name: '个人边界', glyph: '界' },
  { id: 'creativity', name: '创造力', glyph: '创' },
  { id: 'stability', name: '稳定', glyph: '恒' },
  { id: 'shared_goal', name: '共同目标', glyph: '共' },
  { id: 'inclusion', name: '包容', glyph: '容' },
]

export const VALUE_BY_ID: Record<string, ValueCard> = Object.fromEntries(
  VALUE_CARDS.map((c) => [c.id, c]),
)

export function getCard(id: string): ValueCard {
  const c = VALUE_BY_ID[id]
  if (!c) throw new Error(`未知价值牌: ${id}`)
  return c
}

export function getCardName(id: string): string {
  return VALUE_BY_ID[id]?.name ?? id
}
