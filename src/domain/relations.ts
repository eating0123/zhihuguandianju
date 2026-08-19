export type RelationType =
  | 'friends'
  | 'family'
  | 'couple'
  | 'roommates'
  | 'team'
  | 'custom'

export interface RelationMeta {
  type: RelationType
  label: string
  blurb: string
}

export const RELATION_META: Record<RelationType, RelationMeta> = {
  friends: {
    type: 'friends',
    label: '朋友',
    blurb: '一起玩过也一起扛过的人。',
  },
  family: {
    type: 'family',
    label: '家人',
    blurb: '血缘或长期共同生活绑定的关系。',
  },
  couple: {
    type: 'couple',
    label: '伴侣',
    blurb: '正在或打算长期共同经营的一段亲密关系。',
  },
  roommates: {
    type: 'roommates',
    label: '室友',
    blurb: '共享空间与日常节奏的人。',
  },
  team: {
    type: 'team',
    label: '团队 / 创业合伙人',
    blurb: '为了一个共同目标而协作的伙伴。',
  },
  custom: {
    type: 'custom',
    label: '自定义',
    blurb: '你来描述这段关系。',
  },
}

export const RELATION_ORDER: RelationType[] = [
  'friends',
  'family',
  'couple',
  'roommates',
  'team',
  'custom',
]

export function relationLabel(type: RelationType): string {
  return RELATION_META[type].label
}
