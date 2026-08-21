import { describe, expect, it } from 'vitest'
import { CACHED_TOPIC_PACKS, topicPackSchema } from './topicPacks'

describe('缓存观点包', () => {
  it('三个本地题包都通过运行时校验', () => {
    expect(CACHED_TOPIC_PACKS).toHaveLength(3)
    for (const pack of CACHED_TOPIC_PACKS) expect(topicPackSchema.safeParse(pack).success).toBe(true)
  })

  it('本地题包不会伪造知乎作者、互动数或原文链接', () => {
    for (const pack of CACHED_TOPIC_PACKS) {
      expect(pack.sourceMode).toBe('cached')
      expect(pack.sources).toEqual([])
      expect(pack.questionUrl).toBe('')
    }
  })
})
