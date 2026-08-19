import type { D1DatabaseLike, PagesContext } from '../../_types'
import { json } from '../../_types'

interface Env {
  DB: D1DatabaseLike
}

interface RoomState {
  roomCode?: string
}

interface SaveRoomBody {
  state?: RoomState & Record<string, unknown>
}

const ROOM_CODE = /^[A-Z0-9]{1,12}$/
const MAX_BODY_BYTES = 1_000_000

export const onRequestPost = async (context: PagesContext<Env>): Promise<Response> => {
  if (!context.env.DB) return json({ error: 'database_not_configured' }, 503)

  const contentLength = Number(context.request.headers.get('content-length') ?? 0)
  if (contentLength > MAX_BODY_BYTES) return json({ error: 'request_too_large' }, 413)

  let body: SaveRoomBody
  try {
    body = (await context.request.json()) as SaveRoomBody
  } catch {
    return json({ error: 'invalid_json' }, 400)
  }

  const roomCode = body.state?.roomCode?.trim().toUpperCase()
  if (!roomCode || !ROOM_CODE.test(roomCode)) return json({ error: 'missing_room_code' }, 400)

  const serialized = JSON.stringify({ ...body.state, roomCode })
  if (new TextEncoder().encode(serialized).byteLength > MAX_BODY_BYTES) {
    return json({ error: 'request_too_large' }, 413)
  }

  try {
    await context.env.DB.prepare(
      `INSERT INTO tandao_rooms (room_code, state, updated_at)
       VALUES (?1, ?2, unixepoch())
       ON CONFLICT(room_code) DO UPDATE SET
         state = excluded.state,
         updated_at = excluded.updated_at`,
    )
      .bind(roomCode, serialized)
      .run()
    return json({ ok: true })
  } catch {
    return json({ error: 'database_error' }, 500)
  }
}
