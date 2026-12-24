import { randomUUID } from 'node:crypto'
import type { Pool, PoolClient } from 'pg'
import type {
  Chronicle,
  Hero,
  HistoryPage,
  StoryInfo,
  LifeEntry,
} from '../../../packages/contracts/src/index.js'
import { ensure } from '../../../packages/game-core/src/error.js'
import { validateHero, startingItems } from '../../../packages/game-core/src/wuxia.js'
import { leavingHero } from '../../../packages/game-core/src/journey.js'
import { player, type Game } from '../../../packages/game-core/src/game.js'
import type { Pack } from '../../../packages/game-core/src/pack.js'
import { hash } from './auth.js'

const cols = `id,revision,card,growth,items,tales,busy_code AS "busyCode",lost,life,review,
CASE WHEN busy_code IS NOT NULL THEN 'active' WHEN fate IS NOT NULL THEN fate WHEN lost THEN 'stranded'
WHEN jsonb_array_length(tales)>0 THEN 'pending' ELSE 'new' END AS fate`
// A pre-migration survivor has no personal GM verdict. Only consider the
// most recent eligible ending for this exact owner, hero and revision.
async function priorLife(db: Pool | PoolClient, uid: string, h: Hero) {
  if (h.fate !== 'pending' || h.life?.length) return h
  const row = (
    await db.query(
      `SELECT code,updated_at,state->>'ending' AS ending,pc->'personal'->>'outcome' AS reason
 FROM rooms CROSS JOIN LATERAL jsonb_array_elements(state->'players') pc
 WHERE roster @> ARRAY[$1]::text[] AND state->>'phase'='end' AND pc->>'uid'=$1 AND pc->'hero'->>'id'=$2
 AND pc->'hero'->>'revision'=$3 ORDER BY updated_at DESC LIMIT 1`,
      [uid, h.id, String(h.revision - 1)],
    )
  ).rows[0]
  if (row?.ending)
    h.life = [
      {
        code: row.code,
        title: h.tales.at(-1)?.split(' · ')[0] || '旧日经历',
        ending: row.ending,
        date: row.updated_at.toISOString(),
        text: '',
        reason: row.reason || '去向尚需确认',
        fate: 'pending',
        pending: true,
      },
    ]
  return h
}
export async function listHeroes(db: Pool, uid: string): Promise<Hero[]> {
  const rows = (
    await db.query<Hero>('SELECT ' + cols + ' FROM heroes WHERE owner=$1 ORDER BY updated_at DESC,id', [
      uid,
    ])
  ).rows
  return Promise.all(rows.map((h) => priorLife(db, uid, h)))
}
export async function owned(db: PoolClient | Pool, uid: string, id: string, lock = true): Promise<Hero> {
  const h = (
    await db.query(
      'SELECT ' + cols + ' FROM heroes WHERE id=$1 AND owner=$2' + (lock ? ' FOR UPDATE' : ''),
      [id, uid],
    )
  ).rows[0]
  ensure(h, '没有找到侠客', 404)
  return priorLife(db, uid, h)
}
export type HeroInput = { id?: string; revision?: number; card: unknown; requestId: string }
export async function receiptHero(db: Pool | PoolClient, uid: string, data: HeroInput) {
  const old = (
    await db.query('SELECT hero_id,digest FROM hero_receipts WHERE owner=$1 AND request_id=$2', [
      uid,
      data.requestId,
    ])
  ).rows[0]
  if (!old) return
  ensure(old.digest === hash(JSON.stringify(data)), '重复请求的内容不一致', 409)
  return owned(db, uid, old.hero_id, false)
}
export async function uniqueName(db: PoolClient | Pool, uid: string, card: Hero['card'], id?: string) {
  const rows = (
    await db.query(
      "SELECT card->>'name' AS name FROM heroes WHERE owner=$1 AND id IS DISTINCT FROM $2::uuid",
      [uid, id],
    )
  ).rows
  const key = (s: string) => s.normalize('NFKC').replace(/\s+/g, '').toLowerCase()
  ensure(
    !rows.some((r) => key(r.name) === key(card.name)),
    '名册已有同名侠客。请直接选择原人物，或为新人取别的名字。',
    409,
  )
}
export function eligible(h: Hero, revision: number) {
  ensure(
    h.revision === revision && !h.busyCode && !h.lost && (h.fate === 'escaped' || h.fate === 'new'),
    '只有空闲新人或主持已确认脱身的侠客能出场。',
    409,
  )
}
export async function writeHero(db: PoolClient, uid: string, data: HeroInput, review: string) {
  const card = validateHero(data.card)
  const digest = hash(JSON.stringify(data))
  await db.query('SELECT pg_advisory_xact_lock(hashtext($1),hashtext($2))', [uid, data.requestId])
  const existing = await receiptHero(db, uid, data)
  if (existing) return existing
  await db.query("SELECT pg_advisory_xact_lock(hashtext($1),hashtext('hero-name'))", [uid])
  await uniqueName(db, uid, card, data.id)
  const id = data.id ?? randomUUID()
  const params = [id, uid, card, JSON.stringify(startingItems(card)), review]
  if (data.id) {
    const current = await owned(db, uid, id)
    ensure(
      !current.busyCode && !current.lost && !current.tales.length,
      '已有经历或正在出场，请复制为新人。',
      409,
    )
    ensure(current.revision === data.revision, '侠客资料已更新，请刷新。', 409)
    await db.query(
      'UPDATE heroes SET card=$3, items=$4, review=$5, revision=revision+1, updated_at=now() WHERE id=$1 AND owner=$2',
      params,
    )
  } else await db.query('INSERT INTO heroes(id,owner,card,items,review) VALUES($1,$2,$3,$4,$5)', params)
  await db.query('INSERT INTO hero_receipts(owner,request_id,digest,hero_id) VALUES($1,$2,$3,$4)', [
    uid,
    data.requestId,
    digest,
    id,
  ])
  return owned(db, uid, id)
}
export async function bindHero(db: PoolClient, g: Game, uid: string, id?: string, revision?: number) {
  ensure(id && revision, '先从侠客库选一位人物。')
  const m = player(g, uid)
  ensure(g.phase === 'lobby' && !m.seat, '当前不能再选人。', 409)
  await db.query("SELECT pg_advisory_xact_lock(hashtext($1),hashtext('hero-name'))", [uid])
  const h = await owned(db, uid, id)
  eligible(h, revision)
  ensure(!g.players.some((p) => p.card?.name === h.card.name), '本桌有重名侠客，请换人或改名。', 409)
  if (h.fate === 'new') {
    const clash = await db.query(
      "SELECT 1 FROM heroes WHERE owner=$1 AND id<>$2 AND lower(card->>'name')=lower($3) AND (busy_code IS NOT NULL OR lost OR jsonb_array_length(tales)>0)",
      [uid, h.id, h.card.name],
    )
    ensure(!clash.rowCount, '同名侠客正在冒险或已有生平，请给新人改名。', 409)
  }
  const seat = [...'ABCD'].find((k) => !g.players.some((u) => u.seat === k))
  ensure(seat, '本桌已满', 409)
  await db.query('UPDATE heroes SET busy_code=$1 WHERE id=$2 AND owner=$3', [g.code, id, uid])
  m.hero = h
  return { card: h.card, seat }
}
export async function releaseHero(db: PoolClient, g: Game, uid: string) {
  await db.query('UPDATE heroes SET busy_code=NULL WHERE owner=$1 AND busy_code=$2', [uid, g.code])
}
export async function finishJourney(db: PoolClient, g: Game, p: Pack) {
  if (g.phase !== 'end' || g.cast !== 'jianghu') return
  for (const u of g.players) {
    const h = leavingHero(u, p, g, new Date().toISOString())
    const result = await db.query(
      `UPDATE heroes SET busy_code=NULL, revision=revision+1, growth=$5, items=$6, tales=$7, lost=$8,life=$9,fate=$10, updated_at=now()
 WHERE owner=$1 AND id=$2 AND busy_code=$3 AND revision=$4`,
      [
        u.uid,
        h.id,
        g.code,
        u.hero!.revision,
        h.growth,
        JSON.stringify(h.items),
        JSON.stringify(h.tales),
        h.lost,
        JSON.stringify(h.life),
        h.fate,
      ],
    )
    ensure(result.rowCount === 1, '侠客存档与本次出场不一致。', 409)
  }
}
export async function recordLife(db: PoolClient, uid: string, g: Game, snapshot: Hero, entry: LifeEntry) {
  const h = await owned(db, uid, snapshot.id)
  const last = h.life?.at(-1)
  if (!last?.pending) return h
  ensure(
    g.phase === 'end' && last.code === g.code && snapshot.revision === h.revision && entry.code === g.code,
    '冒险记录已变化，请重试。',
    409,
  )
  const u = player(g, uid)
  ensure(u.hero?.id === h.id && u.personal, '历程与人物不符。', 409)
  const escaped = entry.fate === 'escaped'
  const outcome =
    (escaped
      ? '已脱身，可继续冒险。'
      : entry.fate === 'dead'
        ? '已故，生平留存。'
        : '仍受困，暂时无法出场。') + entry.reason
  u.personal.fate = entry.fate
  u.personal.outcome = outcome
  u.personal.lost = !escaped
  g.version++
  const tales = [
    ...h.tales.slice(0, -1),
    entry.title + ' · ' + entry.ending + '。' + entry.text + ' ' + outcome,
  ]
  const life = [...h.life!.slice(0, -1), entry]
  await db.query(
    'UPDATE heroes SET revision=revision+1,lost=$3,fate=$4,life=$5,tales=$6,updated_at=now() WHERE owner=$1 AND id=$2',
    [uid, h.id, !escaped, entry.fate, JSON.stringify(life), JSON.stringify(tales)],
  )
  await db.query('UPDATE rooms SET state=$2 WHERE code=$1', [g.code, g])
  return owned(db, uid, h.id)
}
export async function history(
  db: Pool,
  uid: string,
  books: Record<string, StoryInfo>,
  filter: { cursor?: string; q?: string; phase?: string },
): Promise<HistoryPage> {
  const [stamp, code] = filter.cursor?.split('|') ?? []
  const matches = Object.keys(books).filter((k) => books[k].title.includes(filter.q || ''))
  const { rows } = await db.query(
    `SELECT code,story,state->>'phase' AS phase,state->>'ending' AS ending,
 state->>'summary' AS summary,coalesce(state->'flow'->>'scene','') AS scene,
 coalesce(pc->'card'->>'name','') AS role, pc->'personal'->>'outcome' AS outcome,
 cardinality(roster) AS count, updated_at AS updated, to_char(updated_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS stamp
 FROM rooms CROSS JOIN LATERAL jsonb_array_elements(state->'players') pc
 WHERE roster @> ARRAY[$1]::text[] AND pc->>'uid'=$1
 AND ($2::text IS NULL OR state->>'phase'=$2)
 AND ($3::text IS NULL OR (updated_at,code)<($3::timestamptz,$4::text))
 AND (story=ANY($5::text[]) OR position(lower($6) in lower(concat_ws(' ',pc->'card'->>'name',state->>'ending',state->'flow'->>'scene'))) > 0)
 ORDER BY updated_at DESC,code DESC LIMIT 13`,
    [uid, filter.phase, stamp, code, matches, filter.q || ''],
  )
  return {
    entries: rows
      .slice(0, 12)
      .map(({ stamp: _s, ...r }) => ({ ...r, title: books[r.story]?.title ?? '过往历险' })),
    next: rows.length > 12 ? rows[11].stamp + '|' + rows[11].code : undefined,
  }
}
export async function exportJourney(
  db: Pool,
  uid: string,
  code: string,
  books: Record<string, StoryInfo>,
  personal: boolean,
): Promise<Chronicle> {
  const row = (
    await db.query('SELECT state FROM rooms WHERE code=$1 AND roster @> ARRAY[$2]::text[]', [code, uid])
  ).rows[0]
  ensure(row, '只能导出本人参加的冒险。', 403)
  const g: Game = row.state,
    u = player(g, uid)
  return {
    title: books[g.story]?.title ?? '过往历险',
    phase: g.phase,
    ending: g.ending,
    outcome: personal ? u.personal?.outcome : undefined,
    feed: g.feed
      .filter((l) => (!l.question || personal) && (!l.to || (personal && u.seat && l.to.includes(u.seat))))
      .map((l, i) => ({
        id: String(i + 1),
        who: l.who,
        text: l.text,
        segment: l.segment,
        damage: l.damage,
        art: l.art,
        private: !!l.to,
        roll: l.roll ? { ...l.roll, id: 'r' + i } : undefined,
      })),
  }
}
