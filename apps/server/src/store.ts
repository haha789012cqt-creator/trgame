import { readFileSync, readdirSync } from 'node:fs'
import { join as filepath } from 'node:path'
import { actors } from '../../../packages/game-core/src/adventure.js'
import { randomInt } from 'node:crypto'
import { Pool, type PoolClient } from 'pg'
import type { Home, Story } from '../../../packages/contracts/src/index.js'
import {
  open,
  view,
  player,
  join,
  command,
  options,
  type Game,
  type Cmd,
} from '../../../packages/game-core/src/game.js'
import { packSchema, verifyPack } from '../../../packages/game-core/src/pack.js'
import { ensure, GameError } from '../../../packages/game-core/src/error.js'
import { audit } from './log.js'
import { hash, type Identity } from './auth.js'
import { decide, model, narrate } from './gm.js'
const digit = () => randomInt(10)
const charset = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
const makeCode = () => Array.from({ length: 6 }, () => charset[randomInt(charset.length)]).join('')
const packDir = process.env.TR_PACKS || 'scenarios/demo'
const load = (story: Story) =>
  verifyPack(
    packSchema.parse(JSON.parse(readFileSync(filepath(packDir, story + '.json'), 'utf8'))),
    story,
  )
const packs = Object.fromEntries(
  readdirSync(packDir)
    .filter((f) => /^[a-zA-Z][\w-]*\.json$/.test(f))
    .map((file) => {
      const id = file.slice(0, -5)
      return [id, load(id)]
    }),
)
const catalog = Object.fromEntries(
  Object.values(packs)
    .sort((a, b) =>
      a.story === 'train' ? -1 : b.story === 'train' ? 1 : a.story.localeCompare(b.story),
    )
    .map((p) => {
      const watch = p.cast === 'watch'
      const multi = watch || (p.cast ?? p.story) === 'train'
      const info = p.info
      return [
        p.story,
        {
          title: p.title,
          players: multi ? 4 : 1,
          playersLabel: watch ? '1～4 人' : multi ? '四人合作' : '单人',
          genre: info?.genre ?? '短篇',
          time: info?.time ?? p.total + ' 个时段',
          spot: info?.spot ?? (multi ? '#F2C230' : '#F07A3A'),
          clockLabel: info?.clockLabel ?? (multi ? '公共时钟' : '剩余时间'),
          intro: info?.intro ?? p.opening.slice(0, 1),
          rules: info?.rules ?? [],
        },
      ]
    }),
)
const revision = (story: Story) => hash(JSON.stringify(packs[story]))
export type Input = Cmd & { requestId: string; code?: string; story?: Story; nick?: string }
type Db = Pool | PoolClient
async function lookup(db: Db, code: string, lock = false) {
  const row = (
    await db.query('SELECT state,pack_version FROM rooms WHERE code=$1' + (lock ? ' FOR UPDATE' : ''), [
      code,
    ])
  ).rows[0]
  ensure(row, '没有找到这个房间', 404)
  const g: Game = row.state
  ensure(
    Object.hasOwn(packs, g.story) && row.pack_version === revision(g.story),
    '旧剧本版本暂不可用，请联系房主',
    409,
  )
  return g
}
export class Store {
  readonly pool = new Pool({
    max: 4,
    connectionTimeoutMillis: 5000,
    idleTimeoutMillis: 10000,
    statement_timeout: 7000,
  })
  online = new Set<string>()
  notify: (uids: string[], code?: string) => void = () => {}
  private jobs = 0
  private closing = false
  constructor() {
    this.pool.on('error', () => console.error('数据库空闲连接已断开'))
  }
  async home(person: Identity): Promise<Home> {
    if (!person.loggedIn) return { catalog, name: '', loggedIn: false, rooms: [], ai: false }
    const { rows } = await this.pool.query(
      "SELECT code,story,state->>'phase' AS phase,state->>'elapsed' AS elapsed FROM rooms WHERE roster @> ARRAY[$1]::text[] ORDER BY updated_at DESC LIMIT 24",
      [person.uid],
    )
    const rooms = rows
      .filter((r) => Object.hasOwn(packs, r.story))
      .map(({ code, story, phase, elapsed }) => {
        const p = packs[story as Story]
        const n = Math.max(0, p.total - Number(elapsed))
        return {
          code,
          story,
          phase,
          title: p.title,
          clock:
            p.cast === 'watch'
              ? '余 ' + n + ' 轮'
              : (p.cast ?? p.story) === 'train'
                ? '剩余 ' + n + ' 段'
                : '剩余 ' + n * 30 + ' 秒',
        }
      })
    return { catalog, name: person.name, loggedIn: person.loggedIn, rooms, ai: !!model }
  }
  async read(code: string, uid: string) {
    const g = await lookup(this.pool, code)
    return view(g, packs[g.story], uid, !!model, this.online)
  }
  async transaction<T>(fn: (c: PoolClient) => Promise<T>): Promise<T> {
    const c = await this.pool.connect()
    try {
      await c.query('BEGIN')
      const result = await fn(c)
      await c.query('COMMIT')
      return result
    } catch (e) {
      await c.query('ROLLBACK')
      throw e
    } finally {
      c.release()
    }
  }
  async execute(uid: string, input: Input) {
    ensure(uid, '请先登录', 401)
    const { requestId, type } = input
    const startedAt = Date.now()
    audit('command', { verb: type, round: input.round, free: !!input.text && type === 'submit' })
    const digest = hash(JSON.stringify(input))
    const receipt = async (db: Db) => {
      const row = (
        await db.query('SELECT code,digest FROM receipts WHERE actor=$1 AND request_id=$2', [
          uid,
          requestId,
        ])
      ).rows[0]
      if (row) ensure(digest === row.digest, '重复请求的内容不一致', 409)
      return row?.code as string | undefined
    }
    const existing = await receipt(this.pool)
    if (existing) {
      audit('receipt', { replay: true })
      return type === 'leave' ? { left: true } : this.read(existing, uid)
    }
    // Free-text classification involves network I/O. Never hold a lock while waiting.
    const action = { ...input }
    let observed: string | undefined, reaction: string | undefined
    if (type === 'submit' && input.code && input.text) {
      const g = await lookup(this.pool, input.code),
        seat = player(g, uid).seat,
        p = packs[g.story]
      const n = p.nodes[g.node]
      ensure(
        seat && g.phase === 'play' && g.round === input.round && actors(g, p).includes(seat) && n.free,
        '当前不能提交自由行动',
        409,
      )
      ensure(!input.choice, '编辑后的行动请直接提交文字')
      observed = JSON.stringify(g.pending[seat] ?? null)
      const choices = options(g, p, seat)
      if (n.message) action.choice = 'message'
      else {
        const started = Date.now()
        let status = 'failed'
        try {
          const facts = g.feed
            .filter((l) => !l.seat && !l.segment && !l.to && l.who !== 'AI 主持')
            .slice(-7)
            .map((l) => l.text)
          const decision = await decide(input.text, choices, model, {
            story: g.story,
            seat,
            scene: n.scene || p.scene,
            prompt: n.prompt,
            facts,
            open: n.cost > 0,
          })
          action.choice = decision.id
          reaction = decision.line
          status = decision.source
        } catch (e) {
          status = e instanceof GameError ? 'reject_' + e.status : 'provider_error'
          throw e
        } finally {
          audit('free-action', {
            story: g.story,
            round: g.round,
            status,
            length: input.text.length,
            decision: action.choice,
            durationMs: Date.now() - started,
          })
        }
      }
    }
    const data = await this.transaction(async (db) => {
      await db.query('SELECT pg_advisory_xact_lock(hashtext($1),hashtext($2))', [uid, requestId])
      const old = await receipt(db)
      if (old) return type === 'leave' ? null : lookup(db, old)
      let g: Game
      if (type === 'create') {
        const story = action.story!
        ensure(Object.hasOwn(packs, story), '剧本已下架', 404)
        g = open(packs[story], makeCode(), uid, action.nick!)
        await db.query(
          'INSERT INTO rooms(code,story,roster,state,pack_version) VALUES ($1,$2,$3,$4,$5)',
          [g.code, story, [uid], g, revision(story)],
        )
      } else {
        g = await lookup(db, input.code!, true)
        const p = packs[g.story]
        const prior = g.feed.length,
          round = g.round,
          previous = g.players.map((m) => m.uid)
        const privateBefore = p.nodes[g.node].private
        if (type === 'join') join(g, uid, action.nick!)
        else {
          if (observed !== undefined)
            ensure(
              JSON.stringify(g.pending[player(g, uid).seat!] ?? null) === observed,
              '原行动已修改，请检查后重试',
              409,
            )
          command(g, p, uid, action, digit, reaction)
        }
        g.version++
        const roster = g.players.map((m) => m.uid)
        if (roster.length)
          await db.query('UPDATE rooms SET state=$1, roster=$2, updated_at=now() WHERE code=$3', [
            g,
            roster,
            g.code,
          ])
        else await db.query('DELETE FROM rooms WHERE code=$1', [g.code])
        if (
          model &&
          g.phase === 'play' &&
          g.round !== round &&
          !privateBefore &&
          !p.nodes[g.node].private &&
          g.feed.length > prior
        ) {
          const line = g.feed.slice(prior).findLast((l) => l.who === '主持' && !l.to)
          if (line)
            await db.query(
              'INSERT INTO narrations(code,turn,anchor) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING',
              [g.code, g.round, line.id],
            )
        }
        if (type === 'leave') {
          await db.query('INSERT INTO receipts(actor,request_id,digest,code) VALUES ($1,$2,$3,$4)', [
            uid,
            requestId,
            digest,
            g.code,
          ])
          return { leave: previous }
        }
      }
      await db.query('INSERT INTO receipts(actor,request_id,digest,code) VALUES ($1,$2,$3,$4)', [
        uid,
        requestId,
        digest,
        g.code,
      ])
      return g
    })
    if (!data) return { left: true }
    if ('leave' in data) {
      this.notify(data.leave, input.code)
      return { left: true }
    }
    audit('committed', {
      verb: type,
      story: data.story,
      phase: data.phase,
      before: input.round,
      after: data.round,
      settled: type === 'submit' && !data.pending[player(data, uid).seat ?? ''],
      durationMs: Date.now() - startedAt,
    })
    this.notify(
      data.players.map((m) => m.uid),
      type === 'chat' || type === 'share' || type === 'vote' ? undefined : data.code,
    )
    return view(data, packs[data.story], uid, !!model, this.online)
  }
  async work() {
    if (!model || this.jobs >= 2 || this.closing) return
    this.jobs++
    try {
      const job = (
        await this.pool
          .query(`UPDATE narrations SET attempts=attempts+1,start_after=now()+interval '20 seconds'
    WHERE (code,turn) IN (SELECT code,turn FROM narrations WHERE start_after<=now() ORDER BY start_after LIMIT 1 FOR UPDATE SKIP LOCKED)
    RETURNING *`)
      ).rows[0]
      if (!job) return
      const done = async (db: Db) =>
        db.query('DELETE FROM narrations WHERE code=$1 AND turn=$2', [job.code, job.turn])
      const old = await lookup(this.pool, job.code)
      if (job.attempts > 2 || old.round !== job.turn || old.phase !== 'play') {
        await done(this.pool)
        return
      }
      const facts = old.feed
        .filter((l) => !l.to && !l.seat && !l.segment && l.who === '主持')
        .slice(-3)
        .map((l) => l.text)
      const line = await narrate(packs[old.story].scene, facts, model).catch(() => null)
      audit('narration', {
        story: old.story,
        round: job.turn,
        status: line ? 'generated' : 'fallback',
        tries: job.attempts,
      })
      if (!line) {
        await done(this.pool)
        return
      }
      const changed = await this.transaction(async (db) => {
        const g = await lookup(db, job.code, true)
        await done(db)
        const idx = g.feed.findIndex((x) => x.id === job.anchor)
        if (
          idx < 0 ||
          g.phase !== 'play' ||
          g.round !== job.turn ||
          g.feed.some((x) => x.id === 'gm' + job.turn)
        )
          return []
        g.feed.splice(idx + 1, 0, { id: 'gm' + job.turn, who: 'AI 主持', text: line })
        g.version++
        await db.query('UPDATE rooms SET state=$1 WHERE code=$2', [g, g.code])
        return g.players.map((m) => m.uid)
      })
      if (changed.length) this.notify(changed, job.code)
    } catch (e) {
      if (!this.closing) console.error('主持任务暂不可用', e instanceof GameError ? e.status : 'retry')
    } finally {
      this.jobs--
    }
  }
  async close() {
    this.closing = true
    await this.pool.end()
  }
}
