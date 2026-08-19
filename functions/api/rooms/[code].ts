import type { D1DatabaseLike, PagesContext } from '../../_types'
import { json } from '../../_types'

interface Env {
  DB: D1DatabaseLike
}

interface RoomRow {
  state: string
}

interface RoomParams {
  code: string
}

const ROOM_CODE = /^[A-Z0-9]{1,12}$/

export const onRequestGet = async (context: PagesContext<Env, RoomParams>): Promise<Response> => {
  if (!context.env.DB) return json({ error: 'database_not_configured' }, 503)

  const roomCode = context.params.code?.trim().toUpperCase()
  if (!roomCode || !ROOM_CODE.test(roomCode)) return json({ error: 'invalid_room_code' }, 400)

  try {
    const row = await context.env.DB.prepare(
      'SELECT state FROM tandao_rooms WHERE room_code = ?1',
    )
      .bind(roomCode)
      .first<RoomRow>()

    if (!row) return json({ error: 'room_not_found' }, 404)
    return json({ state: JSON.parse(row.state) })
  } catch {
    return json({ error: 'database_error' }, 500)
  }
}
