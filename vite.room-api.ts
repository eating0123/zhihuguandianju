import type { ServerResponse } from 'node:http'
import type { Connect } from 'vite'
import pg from 'pg'

const { Pool } = pg

type JsonBody = Record<string, unknown>

let pool: pg.Pool | null = null

function getPool() {
  const connectionString = process.env.DATABASE_URL
  if (!connectionString) throw new Error('DATABASE_URL 未配置')
  if (!pool) pool = new Pool({ connectionString, max: 4 })
  return pool
}

async function ensureTable() {
  await getPool().query(`
    CREATE TABLE IF NOT EXISTS tandao_rooms (
      room_code varchar(12) PRIMARY KEY,
      state jsonb NOT NULL,
      updated_at timestamptz NOT NULL DEFAULT now()
    )
  `)
}

function readBody(req: Connect.IncomingMessage): Promise<JsonBody> {
  return new Promise((resolve, reject) => {
    let raw = ''
    req.on('data', (chunk) => {
      raw += chunk
      if (raw.length > 1_000_000) reject(new Error('请求体过大'))
    })
    req.on('end', () => {
      try {
        resolve(raw ? JSON.parse(raw) : {})
      } catch (error) {
        reject(error)
      }
    })
    req.on('error', reject)
  })
}

function send(res: ServerResponse, status: number, data: unknown) {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.end(JSON.stringify(data))
}

export function roomApiPlugin() {
  return {
    name: 'tandao-room-api',
    configureServer(server: { middlewares: Connect.Server }) {
      server.middlewares.use('/api/rooms', async (req, res) => {
        try {
          await ensureTable()
          const url = new URL(req.url ?? '/', 'http://localhost')
          const code = url.pathname.split('/').filter(Boolean)[0]?.toUpperCase()

          if (req.method === 'GET' && code) {
            const result = await getPool().query('SELECT state FROM tandao_rooms WHERE room_code = $1', [code])
            if (!result.rowCount) return send(res, 404, { error: 'room_not_found' })
            return send(res, 200, { state: result.rows[0].state })
          }

          if (req.method === 'POST' && !code) {
            const body = await readBody(req)
            const state = body.state as { roomCode?: string } | undefined
            const roomCode = state?.roomCode?.toUpperCase()
            if (!roomCode) return send(res, 400, { error: 'missing_room_code' })
            await getPool().query(
              `INSERT INTO tandao_rooms (room_code, state, updated_at)
               VALUES ($1, $2::jsonb, now())
               ON CONFLICT (room_code) DO UPDATE SET state = EXCLUDED.state, updated_at = now()`,
              [roomCode, JSON.stringify(state)],
            )
            return send(res, 200, { ok: true })
          }

          return send(res, 405, { error: 'method_not_allowed' })
        } catch (error) {
          const message = error instanceof Error ? error.message : 'unknown_error'
          return send(res, 500, { error: message })
        }
      })
    },
  }
}
