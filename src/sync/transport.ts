import type { GameMode, GameState } from '../domain/types'

/**
 * 传输层：单设备继续本地保存；多设备改为云端房间状态。
 * 浏览器只调用同源 /api/rooms，不直接接触数据库连接。
 */
export interface Transport {
  persist(state: GameState): void
  restore(): GameState | null
  restoreRemote?(): Promise<GameState | null>
  publish(state: GameState): void
  subscribe(cb: (state: GameState) => void): () => void
}

const KEY = (code: string) => `tandao:room:${code}`
const POLL_MS = 1200

function cacheLocal(key: string, state: GameState) {
  try {
    localStorage.setItem(key, JSON.stringify(state))
  } catch {
    /* 忽略存储异常 */
  }
}

function readLocal(key: string): GameState | null {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as GameState) : null
  } catch {
    return null
  }
}

function newerThan(a: GameState | null, b: GameState | null): boolean {
  return !!a && (!b || (a.updatedAt ?? a.createdAt) > (b.updatedAt ?? b.createdAt))
}

function withUpdatedAt(state: GameState): GameState {
  return { ...state, updatedAt: Date.now() }
}

async function fetchRoom(code: string): Promise<GameState | null> {
  const res = await fetch(`/api/rooms/${encodeURIComponent(code)}`, { cache: 'no-store' })
  if (res.status === 404) return null
  if (!res.ok) throw new Error('房间同步失败')
  const data = (await res.json()) as { state?: GameState }
  return data.state ?? null
}

async function saveRoom(state: GameState): Promise<void> {
  await fetch('/api/rooms', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ state }),
  })
}

export function createTransport(code: string, mode: GameMode): Transport {
  const key = KEY(code)

  if (mode === 'single') {
    return {
      persist: (s) => cacheLocal(key, withUpdatedAt(s)),
      restore: () => readLocal(key),
      publish: () => {},
      subscribe: () => () => {},
    }
  }

  let latest = readLocal(key)
  let lastSave = Promise.resolve()

  return {
    persist: (s) => {
      const stamped = withUpdatedAt(s)
      latest = stamped
      cacheLocal(key, stamped)
    },
    restore: () => latest,
    restoreRemote: async () => {
      const remote = await fetchRoom(code)
      if (newerThan(remote, latest)) {
        latest = remote
        cacheLocal(key, remote!)
      }
      return latest
    },
    publish: (s) => {
      const stamped = withUpdatedAt(s)
      latest = stamped
      cacheLocal(key, stamped)
      lastSave = lastSave
        .catch(() => undefined)
        .then(() => saveRoom(stamped))
        .catch(() => {
          /* 保留本地缓存，下一次状态变化会重试 */
        })
    },
    subscribe: (cb) => {
      let alive = true
      let timer: ReturnType<typeof setTimeout> | null = null

      const tick = async () => {
        try {
          const remote = await fetchRoom(code)
          if (alive && newerThan(remote, latest)) {
            latest = remote
            cacheLocal(key, remote!)
            cb(remote!)
          }
        } catch {
          /* 网络波动时继续轮询 */
        } finally {
          if (alive) timer = setTimeout(tick, POLL_MS)
        }
      }

      tick()
      return () => {
        alive = false
        if (timer) clearTimeout(timer)
      }
    },
  }
}
