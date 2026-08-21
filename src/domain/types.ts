import type { RelationType } from './relations'
import type { ValueCard } from './values'
import type { TopicPack } from './topicPacks'

export type GameMode = 'single' | 'multi'

/** 建议的游戏阶段（与需求文档一致） */
export type Phase =
  | 'lobby' // 多设备：等待玩家加入
  | 'relation_setup' // 创建游戏 / 选择关系与模式
  | 'card_selection' // 每位玩家秘密选择 6 张初始牌
  | 'card_reveal' // 公开每个人的 6 张牌（仅一次）
  | 'event' // 展示共同事件
  | 'private_sacrifice' // 秘密选择代价
  | 'prediction' // 预测
  | 'waiting' // 等待其他玩家提交
  | 'anonymous_reveal' // 匿名分布（仅 3-6 人）
  | 'identity_guess' // 身份猜测（仅 3-6 人）
  | 'identity_reveal' // 公开身份
  | 'prediction_reveal' // 展示焦点玩家预测结果
  | 'round_complete' // 本轮完成小结
  | 'final_result' // 最终结果

export interface Player {
  id: string
  name: string
  isHost: boolean
  /** 本轮当前手牌（未放弃的牌） */
  hand: string[]
  /** 已被放弃、进入取舍时间线的牌 */
  discarded: string[]
  /** 初始选择的 6 张牌（公开一次后不可改） */
  initial: string[]
  /** 是否已提交本轮秘密选择 */
  sacrificeSubmitted: boolean
  /** 是否已提交本轮预测 */
  predictionSubmitted: boolean
  /** 是否已提交身份猜测 */
  identityGuessSubmitted: boolean
}

export interface EventScenario {
  id: string
  /** 简短文案，作为“事件来源”展示（如有） */
  source?: string
  title: string
  description: string
}

export interface SacrificeChoice {
  playerId: string
  cardId: string
  /** 放弃该牌的具体代价说明（结合事件） */
  meaning: string
}

export interface Prediction {
  predictorId: string
  /** 被预测者（两人模式为对方；多人模式为焦点玩家） */
  targetId: string
  predictedCardId: string
}

export interface IdentityGuess {
  guesserId: string
  /** 猜出的玩家 */
  guessedPlayerId: string
}

export interface AnonymousBucket {
  cardId: string
  count: number
}

export interface GameRound {
  roundNumber: number
  event: EventScenario
  /** 本轮焦点玩家（多人模式轮换；两人模式为 null） */
  focusPlayerId: string | null
  /** 本轮开始时每位玩家的手牌快照（预测选项依据） */
  startHands: Record<string, string[]>
  sacrifices: SacrificeChoice[]
  predictions: Prediction[]
  anonymous: AnonymousBucket[]
  /** 身份猜测的目标价值（来自匿名分布选取规则） */
  identityGuessCardId: string | null
  identityGuesses: IdentityGuess[]
  /** 焦点玩家真实选择者 id（不参与猜测） */
  identityGuessRealPlayerId: string | null
  /** 演示模式注入的“演示数据”轮次 */
  demo?: boolean
}

export interface GameState {
  version: number
  mode: GameMode
  demo: boolean
  roomCode: string
  relation: RelationType
  customNote?: string
  /** 本局统一使用的知乎观点包；多人加入者随房间状态读取。 */
  topicPackId?: string
  topicTitle?: string
  topicUrl?: string
  /** 本局题包快照：保证多人设备与结算页使用同一批可溯源内容。 */
  topicPack?: TopicPack
  /** 单设备模式：当前轮到操作的玩家下标 */
  activePlayerIndex: number
  /** 单设备：当前阶段已为哪些玩家显示过遮挡提示 */
  passedTo: string[]
  players: Player[]
  phase: Phase
  rounds: GameRound[]
  /** 演示模式：清楚标记为“演示数据”的补充历史 */
  demoRounds?: GameRound[]
  /** 本轮历史事件（含当前）用于因果生成 */
  history: EventScenario[]
  createdAt: number
  updatedAt?: number
}

export type { ValueCard }
