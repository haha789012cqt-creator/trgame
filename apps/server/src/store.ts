import { requireRoomAdmin, directory } from './management.js'
import { assess, conclude } from './referee.js'
import { type Ask } from './gm.js'
import { type Hero } from '../../../packages/contracts/src/index.js'
import { handover } from '../../../packages/game-core/src/journey.js'
import { existsSync } from 'node:fs'
import { consult, type Exchange } from './consult.js'
import { activeStats } from '../../../packages/game-core/src/cards.js'
import { heroRules, validateHero } from '../../../packages/game-core/src/wuxia.js'
import {
  bindHero,
  eligible,
  recordLife,
  receiptHero,
  owned,
  uniqueName,
  finishJourney,
  releaseHero,
  listHeroes,
  writeHero,
  history,
  exportJourney,
  type HeroInput,
} from './archive.js'
import { readFileSync, readdirSync } from 'node:fs'
import { join as filepath } from 'node:path'
import { actors } from '../../../packages/game-core/src/adventure.js'
import { randomInt } from 'node:crypto'
import { Pool, type PoolClient } from 'pg'
import type { Home, Story } from '../../../packages/contracts/src/index.js'
import {
  open,
  advance,
  handChoices,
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
import { nextWake, validateHand, expireHands } from '../../../packages/game-core/src/flow.js'
import { Playback } from './playback.js'
import { audit } from './log.js'
import { hash, type Identity } from './auth.js'
import { decide, model, narrate } from './gm.js'
const digit = () => randomInt(10)
const charset = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
const makeCode = () => Array.from({ length: 6 }, () => charset[randomInt(charset.length)]).join('')
const packDir =
  process.env.TR_PACKS ||
  (process.env.TR_TEST_DB !== 'yes' &&
  (existsSync('scenarios/private/city.json') || existsSync('scenarios/private/city2.json'))
    ? 'scenarios/private'
    : 'scenarios/demo')
// Archive data is needed to read the original version of existing rooms.
// The four retired IDs also stay closed on an older flat deployment layout.
const retired = new Set(['train', 'tape', 'fog', 'pier'])
const packs: Record<string, ReturnType<typeof verifyPack>> = Object.create(null)
for (const dir of [packDir, filepath(packDir, 'archive')]) {
  if (dir !== packDir && !existsSync(dir)) continue
  for (const file of readdirSync(dir)) {
    if (!/^[a-zA-Z][\w-]*\.json$/.test(file)) continue
    const id = file.slice(0, -5)
    ensure(!Object.hasOwn(packs, id), '剧本编号重复：' + id)
    packs[id] = verifyPack(packSchema.parse(JSON.parse(readFileSync(filepath(dir, file), 'utf8'))), id)
    if (dir !== packDir) retired.add(id)
  }
}
if (packs.city2) retired.add('city')
const priority = (id: string) => (id === 'city' || id === 'city2' ? 0 : 1)
const books = Object.fromEntries(
  Object.values(packs)
    .sort((a, b) => priority(a.story) - priority(b.story) || a.story.localeCompare(b.story))
    .map((p) => {
      const watch = p.cast === 'watch' || p.cast === 'travellers' || p.cast === 'jianghu'
      const multi = watch || (p.cast ?? p.story) === 'train'
      const info = p.info
      return [
        p.story,
        {
          title: p.title,
          continuous: p.cast === 'travellers' || p.cast === 'jianghu',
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
const catalog = Object.fromEntries(Object.entries(books).filter(([k]) => !retired.has(k)))
const archived = Object.fromEntries(Object.entries(books).filter(([k]) => retired.has(k)))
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
  constructor(
    private readonly fixtures = false,
    private readonly judge: Ask | undefined = model,
  ) {
    this.pool.on('error', () => console.error('数据库空闲连接已断开'))
  }
  async heroes(uid: string) {
    return { heroes: await listHeroes(this.pool, uid), rules: heroRules }
  }
  private decisions = new Map<string, { digest: string; task: Promise<Hero> }>()
  private async once(key: string, digest: string, fn: () => Promise<Hero>) {
    const pending = this.decisions.get(key)
    if (pending) {
      ensure(pending.digest === digest, '请求冲突，请刷新。', 409)
      return pending.task
    }
    const task = fn()
    this.decisions.set(key, { digest, task })
    try {
      return await task
    } finally {
      this.decisions.delete(key)
    }
  }
  saveHero(uid: string, input: HeroInput, verify: () => Promise<void>) {
    return this.once('save:' + uid + ':' + input.requestId, hash(JSON.stringify(input)), async () => {
      const old = await receiptHero(this.pool, uid, input)
      if (old) return old
      const card = validateHero(input.card)
      if (input.id) {
        const h = await owned(this.pool, uid, input.id, false)
        ensure(
          !h.tales.length && h.fate === 'new' && h.revision === input.revision,
          '请刷新名册，只有未出场的新人可以改卡。',
          409,
        )
      }
      await uniqueName(this.pool, uid, card, input.id)
      const review = await assess(this.judge, card)
      await verify()
      return this.transaction((db) => writeHero(db, uid, input, review))
    })
  }
  resolveHero(uid: string, id: string, verify: () => Promise<void>) {
    return this.once('life:' + uid + ':' + id, id, async () => {
      const h = await owned(this.pool, uid, id, false)
      const last = h.life?.at(-1)
      ensure(last || h.fate !== 'pending', '未找到匹配的旧局结局，保留待裁定状态。', 409)
      if (!last?.pending) return h
      const g = await lookup(this.pool, last.code)
      const actor = player(g, uid)
      ensure(g.phase === 'end' && actor.hero?.id === h.id, '本场尚未结束。', 409)
      const entry = await conclude(this.judge, h, g, actor)
      await verify()
      const hero = await this.transaction(async (db) =>
        recordLife(db, uid, await lookup(db, last.code, true), h, entry),
      )
      this.notify([uid])
      return hero
    })
  }
  archive(uid: string, filter: { phase?: string; q?: string; cursor?: string }) {
    return history(this.pool, uid, books, filter)
  }
  export(uid: string, code: string, personal: boolean) {
    return exportJourney(this.pool, uid, code, books, personal)
  }
  private conversations = new Map<string, { digest: string; reply: Promise<{ answer: string }> }>()
  async question(
    code: string,
    uid: string,
    input: { requestId: string; text: string; history?: Exchange[] },
    verify: () => Promise<void>,
  ) {
    const key = uid + ':' + input.requestId,
      digest = hash(JSON.stringify({ code, ...input })),
      prev = this.conversations.get(key)
    if (prev) {
      ensure(digest === prev.digest, '重复提问的内容不一致。', 409)
      return prev.reply
    }
    const reply = this.ask(code, uid, input.text, input.history, verify)
    this.conversations.set(key, { digest, reply })
    try {
      return await reply
    } finally {
      this.conversations.delete(key)
    }
  }
  async ask(
    code: string,
    uid: string,
    text: string,
    previous: Exchange[] = [],
    verify?: () => Promise<void>,
  ) {
    const g = await lookup(this.pool, code)
    const m = player(g, uid)
    ensure(m.seat && g.phase === 'play', '请先入场。', 403)
    const v = view(g, packs[g.story], uid, false)
    const visibleFacts = g.feed.filter(
      (l) => !l.seat && !l.to && !l.improv && !l.question && !l.segment && !l.roll && l.who !== 'AI 主持',
    )
    const answer = await consult(
      v,
      text,
      previous,
      visibleFacts.map((l) => (l.who === '主持' ? '' : l.who + '：') + l.text),
      this.judge,
    )
    if (verify) await verify()
    return { answer }
  }
  adminList(account: Identity, query: unknown) {
    requireRoomAdmin(account)
    return directory(this.pool, books, query, (code) => this.playback.connected(code))
  }
  async adminWatch(account: Identity, code: string) {
    requireRoomAdmin(account)
    const g = await lookup(this.pool, code)
    return view(g, packs[g.story], null, false, this.playback.connected(code))
  }
  async home(person: Identity): Promise<Home> {
    if (!person.loggedIn) return { catalog, name: '', loggedIn: false, rooms: [], ai: false }
    const { rows } = await this.pool.query(
      "SELECT code,story,state->>'phase' AS phase,state->>'elapsed' AS elapsed FROM rooms WHERE roster @> ARRAY[$1]::text[] AND state->>'phase'<>'end' ORDER BY updated_at DESC LIMIT 24",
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
            p.cast === 'travellers' || p.cast === 'jianghu'
              ? phase === 'end'
                ? '已完结'
                : phase === 'lobby'
                  ? '准备中'
                  : '连续叙事'
              : p.cast === 'watch'
                ? '余 ' + n + ' 轮'
                : (p.cast ?? p.story) === 'train'
                  ? '剩余 ' + n + ' 段'
                  : '剩余 ' + n * 30 + ' 秒',
        }
      })
    return {
      catalog,
      archived,
      admin: person.admin,
      accountKey: hash('library:' + person.uid).slice(0, 24),
      name: person.name,
      loggedIn: person.loggedIn,
      rooms,
      ai: !!model,
    }
  }
  private playback = new Playback((code, present) => this.tick(code, present))
  async attach(code: string, uid: string, id: string) {
    return this.playback.attach(await lookup(this.pool, code), uid, id)
  }
  private async tick(code: string, present: (g: Game) => boolean) {
    const { game, changed } = await this.transaction(async (db) => {
      const g = await lookup(db, code, true)
      if (!present(g) || !advance(g, packs[g.story], digit, Date.now())) return { game: g, changed: false }
      g.version++
      await finishJourney(db, g, packs[g.story])
      await db.query('UPDATE rooms SET state=$1, updated_at=now() WHERE code=$2', [g, code])
      return { game: g, changed: true }
    })
    if (changed)
      this.notify(
        game.players.map((m) => m.uid),
        code,
      )
    return game
  }
  async read(code: string, uid: string, poll = false) {
    let g = await lookup(this.pool, code)
    const present = (state: Game) => state.players.some((m) => m.uid === uid && m.seat)
    if (poll && present(g) && (nextWake(g) ?? Infinity) <= Date.now()) {
      g = await this.tick(code, present)
      this.playback.schedule(g)
    }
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
  private inflight = new Map<string, { digest: string; work: ReturnType<Store['apply']> }>()
  async execute(uid: string, input: Input, verify?: () => Promise<void>) {
    const key = uid + ':' + input.requestId,
      digest = hash(JSON.stringify(input))
    const current = this.inflight.get(key)
    if (current) {
      ensure(current.digest === digest, '重复请求的内容不一致', 409)
      return current.work
    }
    const work = this.apply(uid, input, digest, verify)
    this.inflight.set(key, { digest, work })
    try {
      return await work
    } finally {
      this.inflight.delete(key)
    }
  }
  private async apply(uid: string, input: Input, digest: string, verify?: () => Promise<void>) {
    ensure(uid, '请先登录', 401)
    const { requestId, type } = input
    const startedAt = Date.now()
    audit('command', {
      verb: type,
      round: input.round,
      free: !!input.text && (type === 'submit' || type === 'intervene'),
    })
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
    let admission: string | undefined
    if (type === 'ready' && input.code) {
      const g = await lookup(this.pool, input.code)
      if (g.cast === 'jianghu') {
        const pc = player(g, uid)
        ensure(input.heroId && input.revision, '请先选择人物。')
        ensure(!pc.seat && g.phase === 'lobby', '当前不能准备。', 409)
        const h = await owned(this.pool, uid, input.heroId, false)
        eligible(h, input.revision)
        const { title, genre, intro, rules } = books[g.story]
        admission = await assess(this.judge, h.card, { title, genre, intro, rules }, h.tales)
        if (verify) await verify()
      }
    }
    let observed: string | undefined, reaction: string | undefined, planRevision: string | undefined
    const speaking = type === 'intervene'
    if (speaking) ensure(input.text && !input.choice, '请直接说出想做的事')
    if ((type === 'submit' || speaking) && input.code && input.text) {
      const g = await lookup(this.pool, input.code),
        seat = player(g, uid).seat,
        p = packs[g.story]
      const n = p.nodes[g.node]
      ensure(seat && g.phase === 'play', '当前不能行动', 409)
      const now = Date.now()
      expireHands(g, now)
      const hand = speaking ? validateHand(g, seat, input, now) : undefined
      if (!speaking) {
        ensure(
          g.round === input.round &&
            actors(g, p).includes(seat) &&
            n.free &&
            !Object.keys(g.flow?.hands ?? {}).length,
          '当前不能提交自由行动',
          409,
        )
        ensure(!input.choice, '编辑后的行动请直接提交文字')
        observed = JSON.stringify(g.pending[seat] ?? null)
      }
      const topics = handChoices(g, p, seat)
      const choices = [...(speaking ? [] : options(g, p, seat)), ...topics]
      if (handover(g, seat, input.text)) action.choice = '@transfer'
      else if (n.message && !speaking) action.choice = 'message'
      else {
        const started = Date.now()
        let status = 'failed'
        try {
          const expedition = g.cast === 'jianghu'
          const pc = player(g, uid)
          const skills = pc.card
            ? {
                ...activeStats(pc.card, g.cast, pc.progress?.growth),
                ...Object.fromEntries(heroRules.attributes.map((a, i) => [a, pc.card!.attr[i]])),
              }
            : {}
          if (expedition) planRevision = JSON.stringify(pc.plan ?? null)
          const facts = g.feed
            .filter(
              (l) =>
                (expedition ? !l.roll && !l.improv : !l.seat) && !l.segment && !l.to && l.who !== 'AI 主持',
            )
            .slice(expedition ? -14 : -7)
            .map((l) => (g.flow && l.who !== '主持' ? l.who + '：' + l.text : l.text))
          const decision = await decide(input.text, choices, this.judge, {
            story: g.story,
            seat,
            scene: g.flow?.scene || n.scene || p.scene,
            prompt: speaking ? '' : n.prompt,
            facts,
            ...(expedition
              ? {
                  adventure: true,
                  skills,
                  gear: pc.progress?.items,
                  qi: pc.personal?.qi,
                  plan: pc.plan,
                  dialogue: g.feed
                    .filter((l) => l.improv && !l.to && Number(l.id) >= Number(g.flow?.fromId))
                    .slice(-4)
                    .map((l) => l.text),
                  trial:
                    n.trial && !speaking
                      ? {
                          goal: n.trial.goal,
                          difficulty: n.trial.difficulty,
                          skills: [
                            ...n.trial.skills,
                            ...(pc.card?.custom ?? [])
                              .filter((x) => n.trial!.skills.includes(x.basis))
                              .map((x) => x.name),
                          ].filter((k) => Object.hasOwn(skills, k) && skills[k] > 0),
                        }
                      : undefined,
                  goal: n.goal,
                  memory: g.players.find((u) => u.uid === uid)?.personal?.memories.slice(-12),
                }
              : {}),
            open: !!g.flow || n.cost > 0,
            continuous: g.flow
              ? {
                  mode: speaking ? 'aside' : 'decision',
                  questions: topics.filter((t) => t.ask).map((t) => t.id),
                  topics: topics.map((t) => t.id),
                  plans: topics.filter((t) => t.plan).map((t) => t.id),
                  anchor: hand?.anchor
                    ? g.feed.find((l) => l.id === hand.anchor && !l.to)?.text
                    : undefined,
                }
              : undefined,
          })
          if (this.judge && verify) await verify()
          if (expedition && decision.source === 'clarify') {
            throw new GameError(
              '请说明对象和手段，或展开「需要提示」选择做法。本次没有结算。',
              422,
              'ambiguous',
            )
          }
          action.choice = decision.id
          action.proposal = decision.plan
          reaction = decision.line
          status = decision.source
        } catch (e) {
          if (e instanceof GameError && e.reason === 'question') {
            status = 'question'
            const { answer } = await this.ask(input.code, uid, input.text, [], verify)
            throw new GameError(answer, 422, 'question')
          }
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
        ensure(
          Object.hasOwn(catalog, story) || (this.fixtures && Object.hasOwn(packs, story)),
          '剧本已下架',
          404,
        )
        g = open(packs[story], makeCode(), uid, action.nick!)
        await db.query('INSERT INTO rooms(code,story,roster,state,pack_version) VALUES ($1,$2,$3,$4,$5)', [
          g.code,
          story,
          [uid],
          g,
          revision(story),
        ])
      } else {
        g = await lookup(db, input.code!, true)
        const p = packs[g.story]
        const prior = g.feed.length,
          round = g.round,
          previous = g.players.map((m) => m.uid)
        const privateBefore = p.nodes[g.node].private,
          phase = g.phase
        if (g.cast === 'jianghu' && type === 'ready') {
          ensure(admission, '缺少入场审核。', 409)
          Object.assign(action, await bindHero(db, g, uid, input.heroId, input.revision))
          player(g, uid).admission = admission
        }
        if (g.cast === 'jianghu' && (type === 'unready' || type === 'leave')) await releaseHero(db, g, uid)
        if (type === 'join') join(g, uid, action.nick!)
        else {
          if (planRevision !== undefined)
            ensure(
              JSON.stringify(player(g, uid).plan ?? null) === planRevision,
              '行动计划已经改变，请重看。',
              409,
            )
          if (observed !== undefined)
            ensure(
              JSON.stringify(g.pending[player(g, uid).seat!] ?? null) === observed,
              '原行动已修改，请检查后重试',
              409,
            )
          command(g, p, uid, action, digit, reaction, Date.now())
        }
        if (phase !== 'end') await finishJourney(db, g, p)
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
          !g.flow &&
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
    this.playback.schedule(data)
    audit('committed', {
      verb: type,
      story: data.story,
      phase: data.phase,
      before: input.round,
      after: data.round,
      settled:
        type === 'submit' && (data.phase === 'end' || data.round !== input.round || data.flow?.due != null),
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
    this.playback.close()
    await this.pool.end()
  }
}
