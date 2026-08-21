import { z } from 'zod'
export { topicPackSchema, topicSourceSchema } from './topicPacks'

/** 事件结构化输出 */
export const aiEventSchema = z.object({
  title: z.string().min(1).max(40),
  description: z.string().min(1).max(200),
  source: z.string().max(160).optional().default(''),
})

export const aiSacrificeSchema = z.object({
  cardId: z.string().min(1),
  meaning: z.string().min(1).max(120),
})

export const aiSummarySchema = z.object({
  text: z.string().min(10).max(400),
})

export type AIEvent = z.infer<typeof aiEventSchema>
export type AISacrifice = z.infer<typeof aiSacrificeSchema>
export type AISummary = z.infer<typeof aiSummarySchema>

/** 运行校验：失败返回 null（调用方回退到本地逻辑） */
export function safeParseEvent(data: unknown): AIEvent | null {
  const r = aiEventSchema.safeParse(data)
  return r.success ? r.data : null
}

export function safeParseSacrifices(data: unknown): AISacrifice[] | null {
  const r = z.array(aiSacrificeSchema).safeParse(data)
  if (!r.success) return null
  return r.data
}

export function safeParseSummary(data: unknown): AISummary | null {
  const r = aiSummarySchema.safeParse(data)
  return r.success ? r.data : null
}
