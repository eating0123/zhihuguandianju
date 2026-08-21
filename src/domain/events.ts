import type { RelationType } from './relations'
import type { EventScenario } from './types'
import { getCardName } from './values'

/** 可重现随机数（便于测试与演示稳定） */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export interface NextContext {
  relation: RelationType
  prevEvent: EventScenario
  dominantCard: string | null
  uniqueCards: string[]
  roundNumber: number
  playerCount: number
}

// ---- 第一轮事件（按关系类型） ----
interface EventTemplate extends EventScenario {
  relation: RelationType
}

export const FIRST_EVENTS: Record<RelationType, EventTemplate[]> = {
  friends: [
    { id: 'fr_travel', relation: 'friends', title: '共同旅行临时取消', description: '计划了很久的旅行突然黄了。重新排时间、重新分费用、重新说服自己——有些事如果现在不谈清楚，之后只会更难开口。' },
    { id: 'fr_loan', relation: 'friends', title: '开口借钱', description: '有人遇到了点周转困难，鼓起勇气开口借钱。你们之间从来没认真谈过钱的事，这一次躲不过去了。' },
    { id: 'fr_secret', relation: 'friends', title: '说出去的话', description: '你私下说的一件事被不小心传出去了，圈子里的气氛开始变得微妙。没人主动挑明，但大家心里都有数。' },
    { id: 'fr_exclude', relation: 'friends', title: '有人被冷落了', description: '上次聚会，有人明显被晾在了一边。也许是无意的，但对方感受到了。这件事要不要说，怎么说？' },
    { id: 'fr_promise', relation: 'friends', title: '承诺和机会撞上了', description: '你答应过朋友一件重要的事，但偏偏这时候一个只属于你的机会出现了。两件事，只能选一件。' },
  ],
  family: [
    { id: 'fa_care', relation: 'family', title: '长辈需要人照顾', description: '家里一位长辈身体不太好了，需要有人长期分出精力来。谁来、怎么轮、谁出钱——这些问题现在必须有个答案。' },
    { id: 'fa_money', relation: 'family', title: '家里的钱出了问题', description: '一笔重要收入突然没了，原来的开支计划撑不住了。每个人都要缩，但缩多少、谁先缩，各有各的想法。' },
    { id: 'fa_move', relation: 'family', title: '搬家还是留下', description: '家里面临一个去或留的选择。有人想走，有人舍不得，原来的生活节奏不管怎样都回不去了。' },
    { id: 'fa_boundary', relation: 'family', title: '长辈越界了', description: '长辈的一些安排开始影响到你自己的生活。说重了怕伤感情，不说又憋着难受，边界的事要摊开聊了。' },
    { id: 'fa_asset', relation: 'family', title: '一笔家庭资产怎么用', description: '家里有一笔资产，用法上出现了分歧。每个人的优先级不一样，但谁都觉得自己的想法更合理。' },
  ],
  couple: [
    { id: 'co_distance', relation: 'couple', title: '即将分两地', description: '因为工作或学业，你们要开始长期异地了。见面的机会大幅减少，很多事情要重新商量怎么维持。' },
    { id: 'co_job', relation: 'couple', title: '两份机会，两座城市', description: '你们各自遇到了一个很好的机会，但两个城市的方向无法兼得。有人要做出牺牲，或者两个人一起想别的办法。' },
    { id: 'co_family', relation: 'couple', title: '原生家庭开始介入', description: '一方的家人越来越频繁地参与到你们的共同决定里。这不是坏事，但边界在哪，你们需要认真谈一次。' },
    { id: 'co_money', relation: 'couple', title: '一起扛着财务压力', description: '一笔共同的开支让你们同时感到压力。预算要重新谈，但怎么分、谁多出，心里都有点结。' },
    { id: 'co_time', relation: 'couple', title: 'ta 的时间越来越少', description: '其中一方的事业进入了关键阶段，大量时间被工作占走了。陪伴和发展之间，你们要找到一种新的方式。' },
  ],
  roommates: [
    { id: 'rm_rent', relation: 'roommates', title: '房租要涨了', description: '房东通知下季度房租上涨。这笔增加的钱怎么分摊，大家的想法不完全一样，要坐下来谈了。' },
    { id: 'rm_space', relation: 'roommates', title: '公共空间出矛盾了', description: '客厅、厨房的使用方式慢慢积累了不少摩擦。没有人明说，但每个人心里都有点不舒服。' },
    { id: 'rm_clock', relation: 'roommates', title: '作息差太多了', description: '你们的作息开始明显互相影响，晚睡的影响早起的，早起的影响晚睡的。长期这样下去不是办法。' },
    { id: 'rm_privacy', relation: 'roommates', title: '边界被越过了', description: '有人的私人物品或空间被无意侵入了。也许对方完全没意识到，但当事人已经在意了。' },
    { id: 'rm_split', relation: 'roommates', title: '公共费用怎么算', description: '水电、日用品、外卖这些共同开销，大家心里各有一本账，但从没对过。现在是时候摊开说清楚了。' },
  ],
  team: [
    { id: 'tm_cash', relation: 'team', title: '现金流只够撑三个月', description: '账上的钱只剩大约三个月的余量了。每一笔投入都要重新想清楚，有些事要砍掉，但砍哪块，大家看法不同。' },
    { id: 'tm_layoff', relation: 'team', title: '要不要裁人', description: '为了活下去，团队要讨论裁员的事。这不是抽象的决策，被讨论的可能是一起打拼过的人。' },
    { id: 'tm_dir', relation: 'team', title: '方向上出现了根本分歧', description: '核心成员对下一步该怎么走产生了根本性的分歧。谁说服谁，还是找到一个折中方案，现在要做决定了。' },
    { id: 'tm_credit', relation: 'team', title: '功劳和收益怎么分', description: '一笔成果出来了，但功劳和利益怎么分配，大家的感受不一样。说出来容易伤感情，不说又憋着。' },
    { id: 'tm_leave', relation: 'team', title: '有核心成员要走了', description: '一位关键成员因为个人原因决定离开。剩下的工作、信任和关系要重新安排，这件事谁来接、怎么接？' },
  ],
  custom: [
    { id: 'cu_one', relation: 'custom', title: '有件事摆在了你们面前', description: '一件需要你们共同面对的事出现了。不是谁的问题，但谁都没法置身事外，必须一起想清楚怎么处理。' },
    { id: 'cu_two', relation: 'custom', title: '资源突然变少了', description: '可以用于这件事的资源——时间、钱、精力——突然比预想的少了很多。有人要先让出一些，但让谁出？' },
    { id: 'cu_three', relation: 'custom', title: '计划被打乱了', description: '原本说好的节奏被外部的变化打乱了。重新安排需要代价，怎么分担这个代价，你们要谈一谈。' },
  ],
}

export function pickFirstEvent(relation: RelationType, rng: () => number): EventTemplate {
  const pool = FIRST_EVENTS[relation]
  return pool[Math.floor(rng() * pool.length)]
}

// ---- 因果后续事件（本地回退） ----
interface FollowUp {
  title: (c: NextContext) => string
  desc: (c: NextContext) => string
}

function buildSource(c: NextContext): string {
  const dom = c.dominantCard ? getCardName(c.dominantCard) : null
  const uni = c.uniqueCards.length ? getCardName(c.uniqueCards[0]) : null
  const isTwoPeople = c.playerCount === 2

  if (isTwoPeople) {
    if (dom && uni && dom !== uni) {
      return `上一轮，你选择放下了「${dom}」，对方放下的是「${uni}」。两个人各守着不同的东西，就这样走到了这里——`
    }
    if (dom) {
      return `上一轮，你们都选择放下了「${dom}」，带着同样的代价，这件事接着来了——`
    }
    return `上一件事过去之后，新的处境悄悄到来——`
  }

  if (dom && uni) return `上一轮，多数人都让「${dom}」暂时退让，只有一个人选择放下「${uni}」。不同的代价把事情推到了这里——`
  if (dom) return `上一轮，大家不约而同地让「${dom}」暂时退让，带着这份共同代价，新的处境出现了——`
  return `上一件事过去之后，新的处境悄悄到来——`
}

const FOLLOW_UPS: Record<RelationType, FollowUp[]> = {
  friends: [
    { title: () => '重新约定出门的方式', desc: (c) => `之前的取消让大家都有了顾虑，${buildSource(c)}你们要重新决定以后怎么一起计划。` },
    { title: () => '一次只有部分人到场的聚会', desc: (c) => `${buildSource(c)}这次聚会有人来不了，谁来迁就、谁来补位成了问题。` },
    { title: () => '一段关系需要被重新确认', desc: (c) => `${buildSource(c)}有个朋友开始若即若离，你们要不要主动把话挑明。` },
  ],
  family: [
    { title: () => '照护安排需要长期化', desc: (c) => `${buildSource(c)}照护从“临时帮忙”变成了长期分工，谁投入多少要重新谈。` },
    { title: () => '一次重要的家庭会议', desc: (c) => `${buildSource(c)}家里决定坐下来把账和分工摊开说清楚。` },
    { title: () => '过年或团聚的重新安排', desc: (c) => `${buildSource(c)}原本的团聚方式行不通了，新的相处节奏要达成共识。` },
  ],
  couple: [
    { title: () => '一次关于未来的长谈', desc: (c) => `${buildSource(c)}你们必须认真谈一次：接下来半年怎么过。` },
    { title: () => '见家长或融入彼此生活', desc: (c) => `${buildSource(c)}一段更深的卷入发生，边界和空间要重新划。` },
    { title: () => '共同账户或共同计划', desc: (c) => `${buildSource(c)}一件共同的事被提上日程，谁出多少、谁退一步成了关键。` },
  ],
  roommates: [
    { title: () => '一份新的合住公约', desc: (c) => `${buildSource(c)}大家决定把规矩写清楚，但谁来起草、谁来妥协先成了问题。` },
    { title: () => '一次公共区域的大扫除', desc: (c) => `${buildSource(c)}积攒的摩擦要一次性清理，谁负责哪块需要分配。` },
    { title: () => '是否找新室友', desc: (c) => `${buildSource(c)}有人可能搬走，补位的人选和标准要一起定。` },
  ],
  team: [
    { title: () => '一次关于方向的表决', desc: (c) => `${buildSource(c)}分歧摆到了台面上，团队要决定往哪走。` },
    { title: () => '新一轮融资或收缩', desc: (c) => `${buildSource(c)}钱的议题又回来了，谁去谈、谁去扛要分配。` },
    { title: () => '核心成员离开后的重组', desc: (c) => `${buildSource(c)}人走了，活和信任要重新落到具体的人头上。` },
  ],
  custom: [
    { title: () => '这件事的后续', desc: (c) => `${buildSource(c)}同一件事继续发酵，需要你们再做一个决定。` },
    { title: () => '一次重新分配', desc: (c) => `${buildSource(c)}资源或时间要再分一次，优先级换了人。` },
    { title: () => '一段关系的重新定位', desc: (c) => `${buildSource(c)}你们要重新说清楚，这一段关系到底怎么处。` },
  ],
}

export function buildFollowUp(relation: RelationType, c: NextContext): EventScenario {
  const pool = FOLLOW_UPS[relation]
  const idx = (c.roundNumber - 2) % pool.length
  const tpl = pool[(idx + pool.length) % pool.length]
  return {
    id: `next_${relation}_${c.roundNumber}_${Math.floor(c.roundNumber * 7 + (c.dominantCard?.length ?? 0))}`,
    source: buildSource(c),
    title: tpl.title(c),
    description: tpl.desc(c),
  }
}

// ---- 放弃某张牌的“代价说明”本地回退 ----
const GENERIC_MEANING: Record<string, string> = {
  trust: '你愿意暂时降低对“对方一定如我所愿”的期待，先把眼前的事推进。',
  companionship: '你选择把更多时间投入别处，暂时减少与彼此的共同相处。',
  freedom: '你愿意暂时让渡一些随心所欲的空间，先回应眼前的约束。',
  independence: '你选择暂时接受他人的协助或安排，而非事事自己扛。',
  financial_security: '你选择承受一段时间的不确定性，不为账面安稳而束手。',
  emotional_stability: '你允许自己在一段时间里更波动一些，先把事情推进。',
  honesty: '你选择暂时保留一部分真实想法，先把局面稳住。',
  responsibility: '你选择暂时把某些担子放下或交给别人，先轻装前进。',
  fairness: '你愿意暂时接受“并不那么公平”的安排，先把事做成。',
  respect: '你选择暂时容忍不被充分理解，先让关系不崩。',
  health: '你选择暂时让身体为别的事让步，把节奏往后挪。',
  self_growth: '你暂时搁置个人发展的机会，先处理共同面对的事。',
  belonging: '你愿意暂时淡化“被这个群体接纳”的在意，先保住自己。',
  boundaries: '你选择暂时让出一点个人边界，先成全眼前的需要。',
  creativity: '你暂时收起不拘一格的念头，先用最稳妥的办法过关。',
  stability: '你愿意暂时接受变动，不再强求一切按原有节奏运行。',
  shared_goal: '你选择暂时把共同目标往后放，先解决更紧迫的个人处境。',
  inclusion: '你选择暂时不去包容差异，先把自己和核心的事护住。',
}

// 第一轮事件的关键牌覆盖（让说明更贴合事件）
const EVENT_OVERRIDES: Record<string, Record<string, string>> = {
  fr_travel: {
    companionship: '你选择这趟不去，把时间留给了别处，暂时减少共同相处。',
    freedom: '你同意了按别人的节奏重新安排，暂时让渡自己的计划。',
    financial_security: '你愿意承担改签和重订的损失，不为省钱而勉强。',
    responsibility: '你把照顾大家情绪的事先放下，让别人也来扛。',
  },
  fa_money: {
    companionship: '你选择投入更多时间工作，减少共同相处。',
    independence: '你选择接受家人或外部帮助。',
    financial_security: '你选择承受一段时间的不确定性。',
    self_growth: '你暂时搁置个人发展机会。',
    stability: '你愿意暂时接受开支上的变动。',
  },
  co_distance: {
    companionship: '你接受见面变少，把陪伴往后放。',
    freedom: '你愿意为关系让出一部分个人空间与安排。',
    stability: '你接受生活节奏被打乱，不再强求原有日常。',
    boundaries: '你让出一点独处边界，去维系远程的联系。',
  },
  rm_rent: {
    financial_security: '你愿意多承担一点，或接受更紧的预算。',
    fairness: '你接受一种并不那么平均的分摊方式。',
    stability: '你接受居住成本上升带来的变动。',
    boundaries: '你在公共空间的使用上让出一点习惯。',
  },
  tm_cash: {
    financial_security: '你接受三个月的不确定，不再强求账面安稳。',
    shared_goal: '你愿意为共同目标暂时放下个人诉求。',
    responsibility: '你把更多担子扛到自己身上。',
    fairness: '你接受短期里回报并不公平。',
  },
}

export function localSacrificeMeaning(
  event: EventScenario,
  cardId: string,
): string {
  const override = EVENT_OVERRIDES[event.id]?.[cardId]
  if (override) return override
  return GENERIC_MEANING[cardId] ?? `你愿意让「${getCardName(cardId)}」暂时退让，先处理眼前的事。`
}

export { buildSource }
