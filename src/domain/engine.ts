import type {
  GameMode,
  GameState,
  GameRound,
  Player,
  EventScenario,
  SacrificeChoice,
  AnonymousBucket,
} from './types'
import type { RelationType as RT } from './relations'
import { pickFirstEvent, buildFollowUp, localSacrificeMeaning, mulberry32, type NextContext } from './events'
import { primaryConflict, topicPackById } from './topicPacks'
import type { TopicPack } from './topicPacks'

export const SCHEMA_VERSION = 1
export const INITIAL_COUNT = 6
export const TOTAL_ROUNDS = 4

export interface CreateConfig {
  mode: GameMode
  relation: RT
  customNote?: string
  playerNames: string[]
  demo?: boolean
  topicPackId?: string
  topicPack?: TopicPack
}

function genRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  let s = ''
  for (let i = 0; i < 6; i++) s += chars[Math.floor(Math.random() * chars.length)]
  return s
}

function makePlayer(id: string, name: string, isHost: boolean): Player {
  return {
    id,
    name,
    isHost,
    hand: [],
    discarded: [],
    initial: [],
    sacrificeSubmitted: false,
    predictionSubmitted: false,
    identityGuessSubmitted: false,
  }
}

export function createGame(cfg: CreateConfig): GameState {
  const names = cfg.playerNames.map((n) => n.trim()).filter(Boolean)
  if (cfg.mode === 'single' && names.length < 2) throw new Error('至少需要 2 名玩家')
  if (cfg.mode === 'multi' && names.length < 1) throw new Error('至少需要房主昵称')
  if (names.length > 6) throw new Error('最多 6 名玩家')
  const players = names.map((n, i) => makePlayer(`p${i + 1}`, n, i === 0))
  const topicPack = cfg.topicPack ?? topicPackById(cfg.topicPackId)
  return {
    version: SCHEMA_VERSION,
    mode: cfg.mode,
    demo: !!cfg.demo,
    roomCode: cfg.mode === 'multi' ? genRoomCode() : 'LOCAL',
    relation: cfg.relation,
    customNote: cfg.customNote,
    topicPackId: topicPack?.id,
    topicTitle: topicPack?.questionTitle,
    topicUrl: topicPack?.questionUrl || undefined,
    topicPack,
    activePlayerIndex: 0,
    passedTo: [],
    players,
    phase: cfg.mode === 'multi' ? 'lobby' : 'card_selection',
    rounds: [],
    demoRounds: cfg.demo ? [] : undefined,
    history: [],
    createdAt: Date.now(),
  }
}

/** 保留本局配置与玩家，只清空进行中的选择和轮次。 */
export function restartGame(state: GameState): GameState {
  return {
    ...state,
    activePlayerIndex: 0,
    passedTo: [],
    players: state.players.map((player) => makePlayer(player.id, player.name, player.isHost)),
    phase: 'card_selection',
    rounds: [],
    demoRounds: state.demo ? [] : undefined,
    history: [],
    createdAt: Date.now(),
  }
}

// ---- 多设备：加入与开始 ----
export function joinPlayer(state: GameState, name: string): GameState {
  const trimmed = name.trim()
  if (!trimmed) throw new Error('昵称不能为空')
  if (state.players.length >= 6) throw new Error('房间已满（最多 6 人）')
  if (state.players.some((p) => p.name === trimmed)) throw new Error('昵称重复')
  const id = `p${state.players.length + 1}`
  const players = [...state.players, makePlayer(id, trimmed, false)]
  return { ...state, players }
}

export function startFromLobby(state: GameState): GameState {
  if (state.players.length < 2) throw new Error('至少需要 2 名玩家才能开始')
  return { ...state, phase: 'card_selection' }
}

// ---- 初始牌 ----
export function submitInitial(state: GameState, playerId: string, cards: string[]): GameState {
  const need = state.demo ? 3 : INITIAL_COUNT
  if (cards.length !== need) throw new Error(`需要选择 ${need} 张牌`)
  const players = state.players.map((p) =>
    p.id === playerId
      ? { ...p, initial: [...cards], hand: [...cards], sacrificeSubmitted: false, predictionSubmitted: false, identityGuessSubmitted: false }
      : p,
  )
  const next: GameState = { ...state, players }
  if (next.players.every((p) => p.initial.length === need)) {
    return { ...next, phase: 'card_reveal' }
  }
  return next
}

export function revealInitial(state: GameState): GameState {
  return beginRound(state)
}

// ---- 轮次 ----
function focusPlayerIdFor(players: Player[], roundNumber: number): string | null {
  if (players.length <= 2) return null
  return players[(roundNumber - 1) % players.length].id
}

export function currentRound(state: GameState): GameRound {
  const r = state.rounds[state.rounds.length - 1]
  if (!r) throw new Error('当前没有进行中的轮次')
  return r
}

function lastRoundStats(state: GameState): { dominantCard: string | null; uniqueCards: string[] } {
  const last = state.rounds[state.rounds.length - 1]
  if (!last) return { dominantCard: null, uniqueCards: [] }
  const counts: Record<string, number> = {}
  for (const s of last.sacrifices) counts[s.cardId] = (counts[s.cardId] ?? 0) + 1
  let dominantCard: string | null = null
  let max = -1
  for (const [c, n] of Object.entries(counts)) {
    if (n > max) {
      max = n
      dominantCard = c
    }
  }
  const uniqueCards = Object.entries(counts).filter(([, n]) => n === 1).map(([c]) => c)
  return { dominantCard, uniqueCards }
}

function buildNextContext(state: GameState, roundNumber: number, _rng: () => number): NextContext {
  const last = state.rounds[state.rounds.length - 1]
  const stats = lastRoundStats(state)
  return {
    relation: state.relation,
    prevEvent: last.event,
    dominantCard: stats.dominantCard,
    uniqueCards: stats.uniqueCards,
    roundNumber,
    playerCount: state.players.length,
  }
}

function makeRound(state: GameState, rng: () => number): GameRound {
  const roundNumber = state.rounds.length + 1
  const topicPack = state.topicPack ?? topicPackById(state.topicPackId)
  const topicSeed = topicPack?.eventSeeds[0]
  const event: EventScenario =
    roundNumber === 1
      ? topicSeed
        ? {
            id: `topic_${topicPack.id}_1`,
            source: `本轮观点来源：${primaryConflict(topicPack)} · ${topicPack.sourceMode === 'cached' ? '本地演示题包（非实时检索）' : '知乎真实来源整理'}`,
            title: topicSeed.title,
            description: topicSeed.description,
          }
        : pickFirstEvent(state.relation, rng)
      : buildFollowUp(state.relation, buildNextContext(state, roundNumber, rng))
  const focus = focusPlayerIdFor(state.players, roundNumber)
  const startHands: Record<string, string[]> = {}
  for (const p of state.players) startHands[p.id] = [...p.hand]
  return {
    roundNumber,
    event,
    focusPlayerId: focus,
    startHands,
    sacrifices: [],
    predictions: [],
    anonymous: [],
    identityGuessCardId: null,
    identityGuesses: [],
    identityGuessRealPlayerId: null,
  }
}

/** 生成本轮事件（本地回退用，AI 可覆盖） */
export function nextEventFor(state: GameState, seed?: number): EventScenario {
  const rng = seed !== undefined ? mulberry32(seed) : Math.random
  const roundNumber = state.rounds.length + 1
  if (roundNumber === 1) {
    const topicPack = state.topicPack ?? topicPackById(state.topicPackId)
    const topicSeed = topicPack?.eventSeeds[0]
    if (topicPack && topicSeed) {
      return {
        id: `topic_${topicPack.id}_1`,
        source: `本轮观点来源：${primaryConflict(topicPack)} · ${topicPack.sourceMode === 'cached' ? '本地演示题包（非实时检索）' : '知乎真实来源整理'}`,
        title: topicSeed.title,
        description: topicSeed.description,
      }
    }
    return pickFirstEvent(state.relation, rng)
  }
  return buildFollowUp(state.relation, buildNextContext(state, roundNumber, rng))
}

/** 进入新一轮（事件阶段） */
export function beginRound(state: GameState, seed?: number): GameState {
  const rng = seed !== undefined ? mulberry32(seed) : Math.random
  const round = makeRound(state, rng)
  const players = state.players.map((p) => ({
    ...p,
    sacrificeSubmitted: false,
    predictionSubmitted: false,
    identityGuessSubmitted: false,
  }))
  return {
    ...state,
    players,
    rounds: [...state.rounds, round],
    history: [...state.history, round.event],
    phase: 'event',
    activePlayerIndex: 0,
    passedTo: [],
  }
}

// ---- 秘密选择（放弃一张牌） ----
export function lockSacrifice(
  state: GameState,
  playerId: string,
  cardId: string,
  meaning?: string,
): GameState {
  const round = currentRound(state)
  const player = state.players.find((p) => p.id === playerId)
  if (!player) throw new Error('玩家不存在')
  if (!player.hand.includes(cardId)) throw new Error('该牌不在当前手牌中')
  if (round.sacrifices.some((s) => s.playerId === playerId)) throw new Error('本轮已锁定选择')

  const text = meaning ?? localSacrificeMeaning(round.event, cardId)
  const sacrifice: SacrificeChoice = { playerId, cardId, meaning: text }

  const players = state.players.map((p) =>
    p.id === playerId
      ? {
          ...p,
          hand: p.hand.filter((c) => c !== cardId),
          discarded: [...p.discarded, cardId],
          sacrificeSubmitted: true,
        }
      : p,
  )
  const rounds = state.rounds.map((r) =>
    r.roundNumber === round.roundNumber ? { ...r, sacrifices: [...r.sacrifices, sacrifice] } : r,
  )
  return { ...state, players, rounds }
}

// ---- 预测 ----
export function predictionTargetId(state: GameState, playerId: string): string | null {
  const round = currentRound(state)
  if (state.players.length <= 2) {
    const other = state.players.find((p) => p.id !== playerId)
    return other?.id ?? null
  }
  return round.focusPlayerId
}

export function mustPredict(state: GameState, playerId: string): boolean {
  const round = currentRound(state)
  if (state.players.length <= 2) return true
  return round.focusPlayerId !== playerId
}

export function predictionOptions(state: GameState, predictorId: string): string[] {
  const targetId = predictionTargetId(state, predictorId)
  if (!targetId) return []
  return currentRound(state).startHands[targetId] ?? []
}

export function lockPrediction(state: GameState, playerId: string, predictedCardId: string): GameState {
  if (!mustPredict(state, playerId)) throw new Error('本轮你不需要预测')
  const targetId = predictionTargetId(state, playerId)
  if (!targetId) throw new Error('没有可预测的对象')
  const options = predictionOptions(state, playerId)
  if (!options.includes(predictedCardId)) throw new Error('预测选项必须在对方手牌中')
  if (currentRound(state).predictions.some((p) => p.predictorId === playerId))
    throw new Error('本轮已提交预测')

  const prediction = { predictorId: playerId, targetId, predictedCardId }
  const players = state.players.map((p) =>
    p.id === playerId ? { ...p, predictionSubmitted: true } : p,
  )
  const rounds = state.rounds.map((r) =>
    r.roundNumber === currentRound(state).roundNumber
      ? { ...r, predictions: [...r.predictions, prediction] }
      : r,
  )
  return { ...state, players, rounds }
}

// ---- 完成度检查 ----
export function allSacrificesSubmitted(state: GameState): boolean {
  return state.players.every((p) => p.sacrificeSubmitted)
}

export function allPredictionsSubmitted(state: GameState): boolean {
  return state.players.every((p) => !mustPredict(state, p.id) || p.predictionSubmitted)
}

export function allIdentityGuessesSubmitted(state: GameState): boolean {
  const round = currentRound(state)
  if (!round.identityGuessRealPlayerId) return false
  const eligible = state.players.filter((p) => p.id !== round.identityGuessRealPlayerId)
  return eligible.every((p) => p.identityGuessSubmitted)
}

// ---- 匿名分布 & 身份猜测 ----
export function computeAnonymous(state: GameState): AnonymousBucket[] {
  const round = currentRound(state)
  const counts: Record<string, number> = {}
  for (const s of round.sacrifices) counts[s.cardId] = (counts[s.cardId] ?? 0) + 1
  const buckets: AnonymousBucket[] = Object.entries(counts).map(([cardId, count]) => ({ cardId, count }))
  buckets.sort((a, b) => b.count - a.count || a.cardId.localeCompare(b.cardId))
  return buckets
}

export function enterAnonymousReveal(state: GameState, seed?: number): GameState {
  const buckets = computeAnonymous(state)
  const rng = seed !== undefined ? mulberry32(seed) : Math.random
  // 选取规则：优先唯一；否则最少；再否则随机
  let chosen: AnonymousBucket
  const unique = buckets.filter((b) => b.count === 1)
  if (unique.length) {
    chosen = unique[Math.floor(rng() * unique.length)]
  } else {
    const min = Math.min(...buckets.map((b) => b.count))
    const mins = buckets.filter((b) => b.count === min)
    chosen = mins[Math.floor(rng() * mins.length)]
  }
  const real = currentRound(state).sacrifices.find((s) => s.cardId === chosen.cardId)
  const rounds = state.rounds.map((r) =>
    r.roundNumber === currentRound(state).roundNumber
      ? { ...r, anonymous: buckets, identityGuessCardId: chosen.cardId, identityGuessRealPlayerId: real?.playerId ?? null }
      : r,
  )
  return { ...state, rounds }
}

export function submitIdentityGuess(state: GameState, guesserId: string, guessedPlayerId: string): GameState {
  const round = currentRound(state)
  if (!round.identityGuessRealPlayerId) throw new Error('尚未进入身份猜测')
  if (guesserId === round.identityGuessRealPlayerId) throw new Error('真实选择者不参与猜测')
  if (round.identityGuesses.some((g) => g.guesserId === guesserId)) throw new Error('已提交猜测')

  const guess = { guesserId, guessedPlayerId }
  const players = state.players.map((p) =>
    p.id === guesserId ? { ...p, identityGuessSubmitted: true } : p,
  )
  const rounds = state.rounds.map((r) =>
    r.roundNumber === round.roundNumber ? { ...r, identityGuesses: [...r.identityGuesses, guess] } : r,
  )
  return { ...state, players, rounds }
}

// ---- 身份猜测是否正确（不累计积分） ----
export function identityGuessCorrect(state: GameState, guesserId: string): boolean {
  const round = currentRound(state)
  const g = round.identityGuesses.find((x) => x.guesserId === guesserId)
  if (!g) return false
  return g.guessedPlayerId === round.identityGuessRealPlayerId
}

// ---- 预测是否正确 ----
export function predictionCorrect(state: GameState, predictorId: string): boolean {
  const round = currentRound(state)
  const pred = round.predictions.find((p) => p.predictorId === predictorId)
  if (!pred) return false
  const real = round.sacrifices.find((s) => s.playerId === pred.targetId)
  return !!real && pred.predictedCardId === real.cardId
}

// ---- 轮次推进 ----
export function completeRound(state: GameState): GameState {
  const round = currentRound(state)
  const total = state.demo ? 1 : TOTAL_ROUNDS
  if (round.roundNumber >= total) {
    return { ...state, phase: 'final_result' }
  }
  return beginRound(state)
}

// ---- 显式阶段转移（集中式状态机） ----
export function enterSacrifice(state: GameState): GameState {
  return { ...state, phase: 'private_sacrifice' }
}

export function enterPrediction(state: GameState): GameState {
  if (!allSacrificesSubmitted(state)) return state
  return { ...state, phase: 'prediction' }
}

/** 预测全部完成后：两人直接揭晓预测；多人进入匿名分布 */
export function proceedAfterPrediction(state: GameState): GameState {
  if (!allPredictionsSubmitted(state)) return state
  if (isTwoPlayer(state)) return { ...state, phase: 'prediction_reveal' }
  return enterAnonymousReveal(state)
}

export function enterIdentityGuess(state: GameState): GameState {
  if (state.players.length <= 2) return state
  return { ...state, phase: 'identity_guess' }
}

export function enterIdentityReveal(state: GameState): GameState {
  if (!allIdentityGuessesSubmitted(state)) return state
  return { ...state, phase: 'identity_reveal' }
}

export function enterPredictionReveal(state: GameState): GameState {
  return { ...state, phase: 'prediction_reveal' }
}

export function enterRoundComplete(state: GameState): GameState {
  return { ...state, phase: 'round_complete' }
}

/** 多设备：提交后自动推进到下一个“需要所有人到场”的节点 */
export function autoAdvance(state: GameState): GameState {
  let s = state
  if (s.phase === 'private_sacrifice' && allSacrificesSubmitted(s)) s = enterPrediction(s)
  if (s.phase === 'prediction' && allPredictionsSubmitted(s)) s = proceedAfterPrediction(s)
  if (s.phase === 'identity_guess' && allIdentityGuessesSubmitted(s)) s = enterIdentityReveal(s)
  return s
}

// ---- 演示模式：注入“演示数据”历史 ----
export function injectDemoRounds(state: GameState, seed = 20240731): GameState {
  if (!state.demo) return state
  let work = state
  const rng = mulberry32(seed)
  const demoRounds: GameRound[] = []
  for (let r = 2; r <= TOTAL_ROUNDS; r++) {
    const event = buildFollowUp(work.relation, buildNextContext(work, r, rng))
    const startHands: Record<string, string[]> = {}
    work.players.forEach((p) => (startHands[p.id] = [...p.hand]))
    const sacrifices: SacrificeChoice[] = work.players.map((p) => {
      const card = p.hand[0]
      return { playerId: p.id, cardId: card, meaning: localSacrificeMeaning(event, card) }
    })
    const focus = focusPlayerIdFor(work.players, r)
    const predictions = work.players
      .filter((p) => p.id !== focus)
      .map((p) => {
        const target = focus ?? work.players.find((x) => x.id !== p.id)!.id
        const opts = startHands[target]
        const pick = rng() < 0.5 ? opts[0] : opts[opts.length - 1]
        return { predictorId: p.id, targetId: target, predictedCardId: pick }
      })
    const round: GameRound = {
      roundNumber: r,
      event,
      focusPlayerId: focus,
      startHands,
      sacrifices,
      predictions,
      anonymous: [],
      identityGuessCardId: null,
      identityGuesses: [],
      identityGuessRealPlayerId: null,
      demo: true,
    }
    demoRounds.push(round)
    // 演示数据不真正改变玩家手牌，仅作为展示用历史
    work = { ...work }
  }
  return { ...state, demoRounds, phase: 'final_result' }
}

// ---- 最终结果统计 ----
export interface GroupStats {
  retainedCounts: Record<string, number>
  earlyDiscardedCounts: Record<string, number>
  mostRetained: string[]
  mostEarlyDiscarded: string[]
  mostDifferentiated: string | null
  totalPlayers: number
}

export function groupStats(state: GameState): GroupStats {
  const rounds = displayRounds(state)
  const total = state.players.length
  const retainedCounts: Record<string, number> = {}
  const earlyDiscardedCounts: Record<string, number> = {}
  const keptByPlayer: Record<string, Set<string>> = {}
  state.players.forEach((p) => (keptByPlayer[p.id] = new Set(p.hand)))

  for (const p of state.players) {
    for (const c of p.hand) retainedCounts[c] = (retainedCounts[c] ?? 0) + 1
  }
  for (const r of rounds) {
    if (r.roundNumber === 1) {
      for (const s of r.sacrifices) earlyDiscardedCounts[s.cardId] = (earlyDiscardedCounts[s.cardId] ?? 0) + 1
    }
  }
  const mostRetained = Object.entries(retainedCounts)
    .filter(([, n]) => n >= Math.ceil(total / 2))
    .sort((a, b) => b[1] - a[1])
    .map(([c]) => c)
  const mostEarlyDiscarded = Object.entries(earlyDiscardedCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([c]) => c)
  // 差异最大：被部分人保留、部分人放弃的价值
  let mostDifferentiated: string | null = null
  let bestScore = -1
  for (const c of Object.keys(retainedCounts)) {
    const kept = retainedCounts[c] ?? 0
    const score = Math.min(kept, total - kept)
    if (score > bestScore && kept > 0 && kept < total) {
      bestScore = score
      mostDifferentiated = c
    }
  }
  return { retainedCounts, earlyDiscardedCounts, mostRetained, mostEarlyDiscarded, mostDifferentiated, totalPlayers: total }
}

/** 真正由玩家进行的轮次（演示数据单独存于 demoRounds） */
export function displayRounds(state: GameState): GameRound[] {
  return state.rounds
}

export function isTwoPlayer(state: GameState): boolean {
  return state.players.length === 2
}
