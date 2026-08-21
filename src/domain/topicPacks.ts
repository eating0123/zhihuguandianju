import { z } from 'zod'

export const topicSourceSchema = z.object({
  contentId: z.string(),
  contentType: z.string(),
  title: z.string(),
  summary: z.string(),
  url: z.string().url(),
  authorName: z.string(),
  authorAvatar: z.string().url().optional(),
  authorBadgeText: z.string().optional(),
  voteUpCount: z.number().int().nonnegative(),
  commentCount: z.number().int().nonnegative(),
  authorityLevel: z.string(),
  rankingScore: z.number(),
  selectedComments: z.array(z.string()),
})

export const topicPackSchema = z.object({
  id: z.string().min(1),
  questionTitle: z.string().min(1),
  questionUrl: z.union([z.string().url(), z.literal('')]),
  query: z.string().min(1),
  sourceMode: z.enum(['zhihu_search', 'hot_list', 'cached']),
  analysisMode: z.enum(['zhida', 'template']).optional(),
  fetchedAt: z.number().int().nonnegative(),
  sources: z.array(topicSourceSchema),
  stanceClusters: z.array(z.object({
    id: z.string(),
    label: z.string(),
    summary: z.string(),
    sourceContentIds: z.array(z.string()),
  })),
  valueConflicts: z.array(z.object({
    id: z.string(),
    leftValueId: z.string(),
    rightValueId: z.string(),
    explanation: z.string(),
    sourceContentIds: z.array(z.string()),
  })),
  eventSeeds: z.array(z.object({
    title: z.string(),
    description: z.string(),
    conflictId: z.string(),
  })),
})

export type TopicPack = z.infer<typeof topicPackSchema>

/**
 * 本地演示题包只用于 API 不可用时保证游戏可玩。
 * 它们刻意不填写作者、互动数和原文链接，避免把演示文案伪装成知乎真实内容。
 */
export const CACHED_TOPIC_PACKS: TopicPack[] = [
  {
    id: 'cached-city-companionship',
    questionTitle: '城市、高薪与陪伴',
    questionUrl: '',
    query: '大城市 高薪 陪伴 城市选择',
    sourceMode: 'cached',
    fetchedAt: 0,
    sources: [],
    stanceClusters: [
      { id: 'growth', label: '个人成长与机会', summary: '把稀缺机会和长期发展放在优先位置。', sourceContentIds: [] },
      { id: 'companionship', label: '陪伴与共同生活', summary: '关系中的在场与共同承担同样不可替代。', sourceContentIds: [] },
    ],
    valueConflicts: [
      { id: 'growth-vs-company', leftValueId: 'self_growth', rightValueId: 'companionship', explanation: '个人成长 vs 陪伴责任', sourceContentIds: [] },
      { id: 'freedom-vs-belonging', leftValueId: 'freedom', rightValueId: 'belonging', explanation: '个人选择 vs 关系归属', sourceContentIds: [] },
    ],
    eventSeeds: [
      { title: '两座城市，只能选一边', description: '一个难得的工作机会出现在远方，但接受它意味着很长一段时间无法陪在重要的人身边。决定期限只有三天。', conflictId: 'growth-vs-company' },
    ],
  },
  {
    id: 'cached-stability-passion',
    questionTitle: '稳定工作与高风险热爱',
    questionUrl: '',
    query: '稳定工作 热爱 风险 职业选择',
    sourceMode: 'cached',
    fetchedAt: 0,
    sources: [],
    stanceClusters: [
      { id: 'stability', label: '稳定与安全感', summary: '稳定收入让选择更可持续，也能保护共同生活。', sourceContentIds: [] },
      { id: 'passion', label: '热爱与自我实现', summary: '值得投入的机会可能不会等到一切准备就绪。', sourceContentIds: [] },
    ],
    valueConflicts: [
      { id: 'stability-vs-growth', leftValueId: 'stability', rightValueId: 'self_growth', explanation: '稳定保障 vs 自我成长', sourceContentIds: [] },
      { id: 'security-vs-creativity', leftValueId: 'financial_security', rightValueId: 'creativity', explanation: '经济安全 vs 创造热爱', sourceContentIds: [] },
    ],
    eventSeeds: [
      { title: '一个不会等你的机会', description: '你们中的一人收到邀请，可以用半年全力做真正热爱的项目，但没有固定收入，也无法保证结果。答复必须在今晚给出。', conflictId: 'stability-vs-growth' },
    ],
  },
  {
    id: 'cached-honesty-boundaries',
    questionTitle: '朋友之间的坦诚与边界',
    questionUrl: '',
    query: '朋友 坦诚 边界 隐私',
    sourceMode: 'cached',
    fetchedAt: 0,
    sources: [],
    stanceClusters: [
      { id: 'honesty', label: '坦诚才是真正负责', summary: '重要的事实不应因为怕尴尬而被长期隐瞒。', sourceContentIds: [] },
      { id: 'boundary', label: '边界也是一种尊重', summary: '不是所有知道的事都拥有介入或公开的权利。', sourceContentIds: [] },
    ],
    valueConflicts: [
      { id: 'honesty-vs-boundary', leftValueId: 'honesty', rightValueId: 'boundaries', explanation: '坦诚表达 vs 个人边界', sourceContentIds: [] },
      { id: 'trust-vs-respect', leftValueId: 'trust', rightValueId: 'respect', explanation: '关系信任 vs 对方自主', sourceContentIds: [] },
    ],
    eventSeeds: [
      { title: '一件该不该说的事', description: '你无意中知道朋友正在做一个可能影响大家的决定。对方没有主动提起，也明确希望暂时保密。', conflictId: 'honesty-vs-boundary' },
    ],
  },
]

export function topicPackById(id?: string): TopicPack | undefined {
  return CACHED_TOPIC_PACKS.find((pack) => pack.id === id)
}

export function primaryConflict(pack?: TopicPack): string {
  return pack?.valueConflicts[0]?.explanation ?? '多种价值之间的现实取舍'
}
