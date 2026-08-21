import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import type { GameState } from '../domain/types'
import type { RelationType } from '../domain/relations'
import {
  createGame,
  joinPlayer,
  startFromLobby,
  submitInitial,
  revealInitial,
  lockSacrifice,
  lockPrediction,
  enterAnonymousReveal,
  submitIdentityGuess,
  completeRound,
  injectDemoRounds,
  enterSacrifice,
  enterPrediction,
  proceedAfterPrediction,
  enterIdentityGuess,
  enterIdentityReveal,
  enterPredictionReveal,
  enterRoundComplete,
  autoAdvance,
  restartGame as restartGameState,
  type CreateConfig,
} from '../domain/engine'
import { createTransport, type Transport } from '../sync/transport'

interface GameContextValue {
  state: GameState | null
  devicePlayerId: string | null
  hostCreate: (cfg: CreateConfig) => void
  joinRoom: (code: string, name: string) => Promise<{ playerId: string } | { error: 'room_not_found' | 'name_taken' | 'room_full' | 'network_error' }>
  startFromLobby: () => void
  submitInitial: (playerId: string, cards: string[]) => void
  revealInitial: () => void
  lockSacrifice: (playerId: string, cardId: string, meaning?: string) => void
  lockPrediction: (playerId: string, predictedCardId: string) => void
  enterAnonymousReveal: () => void
  submitIdentityGuess: (guesserId: string, guessedPlayerId: string) => void
  enterSacrifice: () => void
  enterPrediction: () => void
  proceedAfterPrediction: () => void
  enterIdentityGuess: () => void
  enterIdentityReveal: () => void
  enterPredictionReveal: () => void
  enterRoundComplete: () => void
  completeRound: () => void
  finishDemo: () => void
  restartCurrentGame: () => void
  reset: () => void
}

const GameContext = createContext<GameContextValue | null>(null)

function deviceKey(code: string) {
  return `tandao:device:${code}`
}

export function GameProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<GameState | null>(null)
  const stateRef = useRef<GameState | null>(null)
  const [devicePlayerId, setDevicePlayerId] = useState<string | null>(null)
  const transportRef = useRef<Transport | null>(null)
  const unsubRef = useRef<(() => void) | null>(null)

  const apply = useCallback((next: GameState) => {
    const stamped = { ...next, updatedAt: Date.now() }
    stateRef.current = stamped
    setState(stamped)
    transportRef.current?.persist(stamped)
    transportRef.current?.publish(stamped)
  }, [])

  const teardown = useCallback(() => {
    unsubRef.current?.()
    unsubRef.current = null
  }, [])

  // 刷新恢复
  useEffect(() => {
    const singleT = createTransport('LOCAL', 'single')
    const single = singleT.restore()
    if (single) {
      transportRef.current = singleT
      stateRef.current = single
      setState(single)
      return
    }
    const code = sessionStorage.getItem('tandao:lastRoom')
    if (code) {
      const t = createTransport(code, 'multi')
      const restore = async () => {
        const s = (await t.restoreRemote?.()) ?? t.restore()
        if (s) {
          transportRef.current = t
          setDevicePlayerId(sessionStorage.getItem(deviceKey(code)))
          stateRef.current = s
          setState(s)
          unsubRef.current = t.subscribe((next) => {
            stateRef.current = next
            setState(next)
          })
        }
      }
      restore()
    }
  }, [])

  const hostCreate = useCallback(
    (cfg: CreateConfig) => {
      teardown()
      const next = createGame(cfg)
      transportRef.current = createTransport(next.roomCode, next.mode)
      if (next.mode === 'multi') {
        sessionStorage.setItem('tandao:lastRoom', next.roomCode)
        sessionStorage.setItem(deviceKey(next.roomCode), next.players[0].id)
        setDevicePlayerId(next.players[0].id)
        unsubRef.current = transportRef.current.subscribe((next) => {
          stateRef.current = next
          setState(next)
        })
      }
      apply(next)
    },
    [apply, teardown],
  )

  const joinRoom = useCallback(
    async (code: string, name: string): Promise<{ playerId: string } | { error: 'room_not_found' | 'name_taken' | 'room_full' | 'network_error' }> => {
      const normalized = code.trim().toUpperCase()
      const t = createTransport(normalized, 'multi')
      let existing: import('../domain/types').GameState | null = null
      try {
        existing = (await t.restoreRemote?.()) ?? t.restore()
      } catch {
        return { error: 'network_error' }
      }
      if (!existing) return { error: 'room_not_found' }
      let next = existing
      try {
        next = joinPlayer(existing, name)
      } catch (e) {
        const msg = e instanceof Error ? e.message : ''
        if (msg.includes('昵称重复')) return { error: 'name_taken' }
        if (msg.includes('已满')) return { error: 'room_full' }
        return { error: 'name_taken' }
      }
      transportRef.current = t
      sessionStorage.setItem('tandao:lastRoom', normalized)
      sessionStorage.setItem(deviceKey(normalized), next.players[next.players.length - 1].id)
      setDevicePlayerId(next.players[next.players.length - 1].id)
      teardown()
      unsubRef.current = t.subscribe((remote) => {
        stateRef.current = remote
        setState(remote)
      })
      apply(next)
      return { playerId: next.players[next.players.length - 1].id }
    },
    [apply, teardown],
  )

  const commit = useCallback(
    (next: GameState, auto = false) => {
      apply(auto && next.mode === 'multi' ? autoAdvance(next) : next)
    },
    [apply],
  )

  const value: GameContextValue = {
    state,
    devicePlayerId,
    hostCreate,
    joinRoom,
    startFromLobby: () => state && commit(startFromLobby(state)),
    submitInitial: (playerId, cards) => state && commit(submitInitial(state, playerId, cards)),
    revealInitial: () => state && commit(revealInitial(state)),
    lockSacrifice: (playerId, cardId, meaning) =>
      state && commit(lockSacrifice(state, playerId, cardId, meaning), true),
    lockPrediction: (playerId, predictedCardId) => state && commit(lockPrediction(state, playerId, predictedCardId), true),
    enterAnonymousReveal: () => state && commit(enterAnonymousReveal(state)),
    submitIdentityGuess: (guesserId, guessedPlayerId) =>
      state && commit(submitIdentityGuess(state, guesserId, guessedPlayerId), true),
    enterSacrifice: () => state && commit(enterSacrifice(state)),
    enterPrediction: () => state && commit(enterPrediction(state)),
    proceedAfterPrediction: () => state && commit(proceedAfterPrediction(state)),
    enterIdentityGuess: () => state && commit(enterIdentityGuess(state)),
    enterIdentityReveal: () => state && commit(enterIdentityReveal(state)),
    enterPredictionReveal: () => state && commit(enterPredictionReveal(state)),
    enterRoundComplete: () => state && commit(enterRoundComplete(state)),
    completeRound: () => state && commit(completeRound(state)),
    finishDemo: () => state && commit(injectDemoRounds(state)),
    restartCurrentGame: () => state && commit(restartGameState(state)),
    reset: () => {
      teardown()
      try {
        localStorage.removeItem('tandao:room:LOCAL')
      } catch {
        /* ignore */
      }
      sessionStorage.removeItem('tandao:lastRoom')
      transportRef.current = null
      stateRef.current = null
      setDevicePlayerId(null)
      setState(null)
    },
  }

  return <GameContext.Provider value={value}>{children}</GameContext.Provider>
}

export function useGame(): GameContextValue {
  const ctx = useContext(GameContext)
  if (!ctx) throw new Error('useGame 必须在 GameProvider 内使用')
  return ctx
}

export type { RelationType }
