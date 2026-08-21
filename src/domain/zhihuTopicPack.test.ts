import { describe, expect, it, vi } from 'vitest'
import { buildZhihuTopicPack } from '../../functions/_zhihuTopicPack.ts'

function searchResponse() {
  return new Response(JSON.stringify({
    Code: 0,
    Message: 'success',
    Data: {
      Items: [{
        Title: '稳定与热爱怎么选？ - 知乎',
        ContentType: 'Answer',
        ContentID: 'answer-1',
        ContentText: '一种观点强调先保住基本生活，再用低成本方式验证热爱。',
        Url: 'https://www.zhihu.com/question/1/answer/1?utm_source=openapi',
        CommentCount: 3,
        VoteUpCount: 12,
        AuthorName: '真实作者',
        AuthorAvatar: 'https://picx.zhimg.com/avatar.jpg',
        AuthorBadgeText: '职业顾问',
        AuthorityLevel: '4',
        RankingScore: 1.2,
      }],
    },
  }), { status: 200, headers: { 'Content-Type': 'application/json' } })
}

describe('知乎真实观点包生成', () => {
  it('保留搜索返回的真实来源，并使用直答结构化结果', async () => {
    const fetcher = vi.fn()
      .mockResolvedValueOnce(searchResponse())
      .mockResolvedValueOnce(new Response(JSON.stringify({
        choices: [{ message: { content: JSON.stringify({
          stanceClusters: [
            { label: '先守住基本盘', summary: '先确保经济安全，再逐步试错。', sourceContentIds: ['answer-1'] },
            { label: '把握热爱窗口', summary: '稀缺机会也有时间成本。', sourceContentIds: ['answer-1'] },
          ],
          valueConflicts: [{ leftValueId: 'financial_security', rightValueId: 'self_growth', explanation: '经济安全 vs 自我成长', sourceContentIds: ['answer-1'] }],
          eventSeeds: [{ title: '半年窗口', description: '一个半年期机会出现，但会让共同预算承压。', conflictIndex: 0 }],
        }) } }],
      }), { status: 200, headers: { 'Content-Type': 'application/json' } }))

    const pack = await buildZhihuTopicPack({
      seedId: 'cached-stability-passion',
      secret: 'test-only',
      model: 'zhida-fast-1p5',
      fetcher: fetcher as unknown as typeof fetch,
    })

    expect(pack.sourceMode).toBe('zhihu_search')
    expect(pack.analysisMode).toBe('zhida')
    expect(pack.sources[0]).toMatchObject({ contentId: 'answer-1', authorName: '真实作者', voteUpCount: 12 })
    expect(pack.valueConflicts[0].leftValueId).toBe('financial_security')
    expect(pack.eventSeeds[0].conflictId).toBe(pack.valueConflicts[0].id)
  })

  it('直答暂不可用时仍保留真实来源，并明确使用模板整理', async () => {
    const fetcher = vi.fn()
      .mockResolvedValueOnce(searchResponse())
      .mockResolvedValueOnce(new Response('', { status: 429 }))
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)

    const pack = await buildZhihuTopicPack({
      seedId: 'cached-stability-passion',
      secret: 'test-only',
      fetcher: fetcher as unknown as typeof fetch,
    })

    expect(pack.sourceMode).toBe('zhihu_search')
    expect(pack.analysisMode).toBe('template')
    expect(pack.sources).toHaveLength(1)
    warn.mockRestore()
  })
})
