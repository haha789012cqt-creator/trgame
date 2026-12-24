import type { Pool } from 'pg'
import type { AdminPage, Room, StoryInfo } from '../../../packages/contracts/src/index.js'
import { z } from 'zod'
import { ensure } from '../../../packages/game-core/src/error.js'

import type { Identity } from './auth.js'
export function requireRoomAdmin(account: Identity) {
  ensure(account.loggedIn && account.admin === true, '此账号没有房间管理权限。', 403)
}
const criteria = z.object({
  q: z.string().trim().max(80).default(''),
  phase: z.enum(['lobby', 'play', 'end']).optional(),
  cursor: z
    .string()
    .max(80)
    .refine((value) => {
      const parts = value.split('|')
      return (
        parts.length === 2 && z.iso.datetime().safeParse(parts[0]).success && /^[A-Z0-9]{6}$/.test(parts[1])
      )
    })
    .optional(),
})
type RoomMetadata = {
  code: string
  phase: Room['phase']
  story: string
  updated: Date
  stamp: string
  roster: string[]
  scene: string
  ending: string | null
}
export async function directory(
  pool: Pool,
  books: Record<string, StoryInfo>,
  query: unknown,
  connected: (code: string) => Set<string>,
): Promise<AdminPage> {
  const { q, phase, cursor } = criteria.parse(query)
  const [time, code] = cursor?.split('|') ?? []
  const titles = Object.keys(books).filter((k) => books[k].title.toLowerCase().includes(q.toLowerCase()))
  // Never select chat, player cards, prompts, GM notes or snapshot bodies for the list.
  const [totals, page] = await Promise.all([
    pool.query("SELECT state->>'phase' AS phase, count(*)::int AS n FROM rooms GROUP BY 1"),
    pool.query<RoomMetadata>(
      `SELECT code,story,roster,state->>'phase' AS phase,updated_at AS updated,
  to_char(updated_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS stamp,
  coalesce(state->'flow'->>'scene','') AS scene,
  CASE WHEN state->>'phase'='end' THEN state->>'ending' END AS ending
  FROM rooms WHERE ($1::text IS NULL OR state->>'phase'=$1)
  AND ($2::text IS NULL OR (updated_at,code)<($2::timestamptz,$3))
  AND (story=ANY($4::text[]) OR position(upper($5) in code)>0)
  ORDER BY updated_at DESC,code DESC LIMIT 21`,
      [phase, time, code, titles, q],
    ),
  ])
  const counts = { lobby: 0, play: 0, end: 0 }
  for (const row of totals.rows)
    if (Object.hasOwn(counts, row.phase)) counts[row.phase as Room['phase']] = row.n
  return {
    counts,
    entries: page.rows.slice(0, 20).map((r) => {
      const online = connected(r.code)
      return {
        code: r.code,
        story: r.story,
        title: books[r.story]?.title ?? '已归档剧本',
        phase: r.phase,
        updated: r.updated.toISOString(),
        count: r.roster.length,
        online: r.roster.filter((id) => online.has(id)).length,
        scene: r.scene,
        ending: r.ending ?? undefined,
      }
    }),
    next: page.rows.length > 20 ? page.rows[19].stamp + '|' + page.rows[19].code : undefined,
  }
}
