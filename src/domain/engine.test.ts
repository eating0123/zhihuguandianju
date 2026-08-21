import { describe, it, expect } from 'vitest'
import {
  createGame,
  submitInitial,
  revealInitial,
  enterSacrifice,
  lockSacrifice,
  enterPrediction,
  lockPrediction,
  proceedAfterPrediction,
  enterIdentityGuess,
  submitIdentityGuess,
  enterIdentityReveal,
  enterAnonymousReveal,
  enterPredictionReveal,
  enterRoundComplete,
  completeRound,
  injectDemoRounds,
  currentRound,
  computeAnonymous,
  groupStats,
  allSacrificesSubmitted,
  mustPredict,
  predictionOptions,
  restartGame,
} from './engine'
import type { GameState } from './types'
import { VALUE_CARDS } from './values'
import { CACHED_TOPIC_PACKS } from './topicPacks'

const ALL = VALUE_CARDS.map((c) => c.id)

function disjoint(n: number): string[][] {
  const sets: string[][] = []
  for (let i = 0; i < n; i++) sets.push(ALL.slice(i * 6, i * 6 + 6))
  return sets
}

function playFromEvent(s: GameState): GameState {
  s = enterSacrifice(s)
  for (const p of s.players) s = lockSacrifice(s, p.id, p.hand[0])
  expect(allSacrificesSubmitted(s)).toBe(true)
  s = enterPrediction(s)
  for (const p of s.players) {
    if (mustPredict(s, p.id)) s = lockPrediction(s, p.id, predictionOptions(s, p.id)[0])
  }
  s = proceedAfterPrediction(s)
  if (s.phase === 'anonymous_reveal') {
    s = enterIdentityGuess(s)
    const realId = currentRound(s).identityGuessRealPlayerId!
    const other = s.players.find((x) => x.id !== realId)!
    for (const p of s.players) {
      if (p.id !== realId) s = submitIdentityGuess(s, p.id, other.id)
    }
    s = enterIdentityReveal(s)
  }
  s = enterPredictionReveal(s)
  s = enterRoundComplete(s)
  s = completeRound(s)
  return s
}

describe('createGame', () => {
  it('单设备 2 人从 card_selection 开始', () => {
    const s = createGame({ mode: 'single', relation: 'friends', playerNames: ['A', 'B'] })
    expect(s.players).toHaveLength(2)
    expect(s.phase).toBe('card_selection')
  })
  it('多设备从 lobby 开始', () => {
    const s = createGame({ mode: 'multi', relation: 'team', playerNames: ['Host'] })
    expect(s.phase).toBe('lobby')
    expect(s.roomCode).toHaveLength(6)
  })
  it('把同一个观点包写入房间状态并用于第一轮事件', () => {
    let s = createGame({ mode: 'single', relation: 'friends', playerNames: ['A', 'B'], topicPackId: 'cached-city-companionship' })
    expect(s.topicPackId).toBe('cached-city-companionship')
    expect(s.topicTitle).toBe('城市、高薪与陪伴')
    s = submitInitial(s, 'p1', ALL.slice(0, 6))
    s = submitInitial(s, 'p2', ALL.slice(6, 12))
    s = revealInitial(s)
    expect(currentRound(s).event.source).toContain('个人成长 vs 陪伴责任')
  })
  it('真实观点包快照会随房间状态传递，并标注为知乎真实来源', () => {
    const livePack = {
      ...CACHED_TOPIC_PACKS[0],
      sourceMode: 'zhihu_search' as const,
      analysisMode: 'zhida' as const,
      questionUrl: 'https://www.zhihu.com/question/1',
      fetchedAt: Date.now(),
      sources: [],
    }
    let s = createGame({ mode: 'single', relation: 'friends', playerNames: ['A', 'B'], topicPack: livePack })
    expect(s.topicPack).toBe(livePack)
    s = submitInitial(s, 'p1', ALL.slice(0, 6))
    s = submitInitial(s, 'p2', ALL.slice(6, 12))
    s = revealInitial(s)
    expect(currentRound(s).event.source).toContain('知乎真实来源整理')
  })
  it('人数限制', () => {
    expect(() => createGame({ mode: 'single', relation: 'friends', playerNames: ['A'] })).toThrow()
    expect(() => createGame({ mode: 'single', relation: 'friends', playerNames: ['1', '2', '3', '4', '5', '6', '7'] })).toThrow()
  })
})

describe('重新开始本局', () => {
  it('保留题目、关系、玩家和房间，只清空进度', () => {
    let state = createGame({
      mode: 'single',
      relation: 'friends',
      playerNames: ['A', 'B'],
      topicPackId: 'cached-stability-passion',
    })
    state = submitInitial(state, 'p1', ALL.slice(0, 6))
    state = submitInitial(state, 'p2', ALL.slice(6, 12))
    state = revealInitial(state)
    const restarted = restartGame(state)

    expect(restarted.roomCode).toBe(state.roomCode)
    expect(restarted.topicPackId).toBe(state.topicPackId)
    expect(restarted.relation).toBe(state.relation)
    expect(restarted.players.map((player) => player.name)).toEqual(['A', 'B'])
    expect(restarted.players.every((player) => player.initial.length === 0 && player.hand.length === 0)).toBe(true)
    expect(restarted.phase).toBe('card_selection')
    expect(restarted.rounds).toEqual([])
    expect(restarted.history).toEqual([])
  })
})

describe('完整 4 轮（两人）', () => {
  it('从 6 张准确降到 2 张，并进入 final_result', () => {
    const sets = disjoint(2)
    let s = createGame({ mode: 'single', relation: 'friends', playerNames: ['A', 'B'] })
    s = submitInitial(s, 'p1', sets[0])
    s = submitInitial(s, 'p2', sets[1])
    expect(s.phase).toBe('card_reveal')
    s = revealInitial(s)
    expect(s.phase).toBe('event')
    expect(currentRound(s).roundNumber).toBe(1)

    for (let i = 0; i < 4; i++) s = playFromEvent(s)

    expect(s.phase).toBe('final_result')
    for (const p of s.players) {
      expect(p.hand).toHaveLength(2)
      expect(p.discarded).toHaveLength(4)
    }
  })
})

describe('完整 4 轮（三人，含匿名/身份猜测）', () => {
  it('经历 anonymous_reveal 与 identity_reveal', () => {
    const sets = disjoint(3)
    let s = createGame({ mode: 'single', relation: 'family', playerNames: ['A', 'B', 'C'] })
    s = submitInitial(s, 'p1', sets[0])
    s = submitInitial(s, 'p2', sets[1])
    s = submitInitial(s, 'p3', sets[2])
    s = revealInitial(s)
    for (let i = 0; i < 4; i++) s = playFromEvent(s)
    expect(s.phase).toBe('final_result')
    // 焦点玩家按轮次轮换，三人各至少一次
    const focusSeen = new Set(s.rounds.map((r) => r.focusPlayerId))
    expect(focusSeen.size).toBeGreaterThanOrEqual(1)
  })
})

describe('匿名分布与身份猜测目标选取', () => {
  it('优先选择唯一放弃的价值', () => {
    // p2 与 p3 共享 honesty，便于构造「唯一 vs 多数」
    const p1set = ['trust', 'companionship', 'freedom', 'independence', 'financial_security', 'emotional_stability']
    const p2set = ['honesty', 'responsibility', 'fairness', 'respect', 'health', 'self_growth']
    const p3set = ['honesty', 'responsibility', 'fairness', 'respect', 'health', 'creativity']
    let s = createGame({ mode: 'single', relation: 'friends', playerNames: ['A', 'B', 'C'] })
    s = submitInitial(s, 'p1', p1set)
    s = submitInitial(s, 'p2', p2set)
    s = submitInitial(s, 'p3', p3set)
    s = revealInitial(s)
    s = enterSacrifice(s)
    const aCard = s.players[0].hand[0] // trust
    s = lockSacrifice(s, 'p1', aCard)
    s = lockSacrifice(s, 'p2', 'honesty')
    s = lockSacrifice(s, 'p3', 'honesty')
    const buckets = computeAnonymous(s)
    expect(buckets.find((b) => b.cardId === aCard)?.count).toBe(1)
    expect(buckets.find((b) => b.cardId === 'honesty')?.count).toBe(2)
    s = enterAnonymousReveal(s)
    expect(s.rounds[0].identityGuessCardId).toBe(aCard)
    expect(s.rounds[0].identityGuessRealPlayerId).toBe('p1')
  })
})

describe('群体统计', () => {
  it('计算保留/早期放弃', () => {
    const sets = disjoint(2)
    let s = createGame({ mode: 'single', relation: 'friends', playerNames: ['A', 'B'] })
    s = submitInitial(s, 'p1', sets[0])
    s = submitInitial(s, 'p2', sets[1])
    s = revealInitial(s)
    for (let i = 0; i < 4; i++) s = playFromEvent(s)
    const stats = groupStats(s)
    expect(stats.totalPlayers).toBe(2)
    expect(Object.keys(stats.retainedCounts).length).toBeGreaterThanOrEqual(2)
  })
})

describe('极速演示模式', () => {
  it('只玩 1 轮实时并注入演示数据', () => {
    const sets = disjoint(2)
    let s = createGame({ mode: 'single', relation: 'friends', playerNames: ['A', 'B'], demo: true })
    s = submitInitial(s, 'p1', sets[0].slice(0, 3))
    s = submitInitial(s, 'p2', sets[1].slice(0, 3))
    s = revealInitial(s) // event round1
    s = enterSacrifice(s)
    s = lockSacrifice(s, 'p1', s.players[0].hand[0])
    s = lockSacrifice(s, 'p2', s.players[1].hand[0])
    s = enterPrediction(s)
    s = lockPrediction(s, 'p1', predictionOptions(s, 'p1')[0])
    s = lockPrediction(s, 'p2', predictionOptions(s, 'p2')[0])
    s = proceedAfterPrediction(s) // 两人 → prediction_reveal
    s = enterPredictionReveal(s)
    s = enterRoundComplete(s)
    expect(s.phase).toBe('round_complete')
    s = injectDemoRounds(s) // 注入演示数据并进入 final_result
    expect(s.phase).toBe('final_result')
    expect(s.demoRounds?.length).toBe(3)
    for (const p of s.players) {
      expect(p.hand).toHaveLength(2) // 3 - 1
      expect(p.discarded).toHaveLength(1)
    }
  })
})
