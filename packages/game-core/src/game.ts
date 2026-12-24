import { duel, battleOptions, startDuel } from './duel.js'
import type { Defense } from '../../contracts/src/index.js'
import {
  equip,
  handover,
  journey,
  mark,
  remember,
  techniques,
  settleHeroes,
  type Personal,
} from './journey.js'
import type { Hero } from '../../contracts/src/index.js'
import {
  type Flow,
  nextWindow,
  flowView,
  expireHands,
  handChoices,
  raise,
  release,
  validateHand,
  personalize,
  matches,
} from './flow.js'
import type { Room, RecordLine, Card, Roll, Story } from '../../contracts/src/index.js'
import {
  actors,
  initialProgress,
  adventureTurn,
  prepareBattle,
  type Combat,
  type Progress,
} from './adventure.js'
import { seats, validate, checkValue, activeStats, baseFor, minimum } from './cards.js'
import { roll } from './dice.js'
import type { Pack, Step, Option } from './pack.js'
import { ensure, GameError } from './error.js'
export type Player = {
  uid: string
  id: string
  nick: string
  seat?: string
  card?: Card
  luck?: number
  plan?: Plan
  admission?: string
  hero?: Hero
  personal?: Personal
  progress?: Progress
}
export type Plan = { id: string; text: string; skill?: string }
export type Move = {
  custom?: string
  defense?: Defense
  target?: string
  id: string
  label: string
  text?: string
  silent?: boolean
  reaction?: string
}
type Log = RecordLine & { improv?: boolean; to?: string; seat?: string; question?: boolean }
type Note = { id: string; text: string; readers: string[] }
export type Game = {
  code: string
  flow?: Flow
  story: Story
  cast: string
  node: string
  phase: Room['phase']
  seq: number
  version: number
  round: number
  elapsed: number
  players: Player[]
  pending: Record<string, Move>
  feed: Log[]
  clues: Note[]
  chat: (Omit<Room['chat'][number], 'mine'> & { from: string })[]
  flags: string[]
  seals?: string[]
  votes: string[]
  battle?: Combat
  stranded?: boolean
  escaped?: boolean
  fatalities?: boolean
  ending?: string
  summary?: string
}
export type Cmd = {
  type: string
  proposal?: Plan
  target?: string
  defense?: Defense
  heroId?: string
  revision?: number
  handId?: string
  sceneRevision?: number
  anchorEventId?: string
  seat?: string
  card?: unknown
  to?: string
  clue?: string
  text?: string
  round?: number
  choice?: string
  confirmed?: boolean
}
export const player = (g: Game, uid: string) => {
  const p = g.players.find((m) => m.uid === uid)
  ensure(p, '请输入昵称加入房间', 403)
  return p
}
const nextId = (g: Game) => String(++g.seq)
export function join(g: Game, uid: string, nick: string) {
  if (g.players.some((x) => x.uid === uid)) return
  ensure(g.phase === 'lobby' && g.players.length < seats(g.cast).length, '房间已满或已开局', 409)
  g.players.push({ id: 'p' + nextId(g), uid, nick })
}
export function open(p: Pack, code: string, uid: string, nick: string): Game {
  const g: Game = {
    code,
    story: p.story,
    cast: p.cast ?? p.story,
    node: 'start',
    phase: 'lobby',
    seq: 0,
    version: 1,
    round: 0,
    elapsed: 0,
    players: [],
    feed: [],
    clues: [],
    pending: {},
    flags: [],
    chat: [],
    votes: [],
  }
  join(g, uid, nick)
  return g
}
const at = (g: Game, seat: string) => g.players.find((m) => m.seat === seat)!
const clock = (g: Game, p: Pack) => {
  const n = Math.max(0, p.total - g.elapsed)
  if (g.cast === 'travellers' || g.cast === 'jianghu')
    return g.flow?.scene ?? p.nodes[g.node].scene ?? p.scene
  if (g.cast === 'watch') return '余 ' + n + ' 轮'
  return g.cast === 'train'
    ? '还剩 ' + n + ' 段'
    : String(Math.floor(n / 2)).padStart(2, '0') + ':' + (n % 2 ? '30' : '00')
}
function tagsFor(g: Game) {
  return new Set([...g.flags, 't' + g.elapsed])
}
export function options(g: Game, p: Pack, seat: string): Option[] {
  const n = p.nodes[g.node],
    tags = tagsFor(g)
  if (g.phase !== 'play' || !actors(g, p).includes(seat) || !seat) return []
  const pc = at(g, seat)
  const list = g.battle?.foes
    ? battleOptions(pc, n.options)
    : g.battle && pc.personal
      ? [...techniques(pc), ...n.options]
      : n.options
  const visible = list.filter(
    (o) =>
      (!o.actors || o.actors.includes(seat)) &&
      (!pc.personal ||
        !o.effect?.skill ||
        checkValue(pc.card!, g.cast, o.effect.skill, pc.progress?.growth) > 0) &&
      (!o.effect?.qi || (pc.personal?.qi ?? 0) >= o.effect.qi) &&
      matches(tags, o.when) &&
      (!o.effect?.use || at(g, seat).progress?.items.includes(o.effect.use)),
  )
  if (n.trial && pc.plan?.id === 'creative' && pc.plan.skill) {
    const step = pc.plan
    visible.unshift({
      id: 'creative',
      label: '照此做 · ' + step.text.slice(0, 80),
      hint: step.skill + ' · ' + n.trial.difficulty,
      terms: ['照此做'],
      effect: { skill: step.skill },
    })
  }
  if (!p.edition || !pc.card?.custom?.length) return visible
  const variants = visible.flatMap((o) =>
    pc.card!.custom!.flatMap((x, i) =>
      x.basis === o.effect?.skill
        ? [
            {
              ...o,
              id: 'custom' + i + '_' + o.id,
              label: x.name + ' · ' + o.label,
              terms: [x.name],
              hint: [x.description, o.hint].filter(Boolean).join(' · '),
            },
          ]
        : [],
    ),
  )
  return [...variants, ...visible]
}
function emit(g: Game, who: string, text: string, to?: string, seat?: string, r?: Roll, segment = false) {
  g.feed.push({ id: nextId(g), who, text, to, seat, roll: r, segment })
}
function give(g: Game, text: string, to: string) {
  const readers = g.players.filter((m) => m.seat && to.includes(m.seat)).map((m) => m.seat!)
  const old = g.clues.find((x) => x.text === text)
  if (old) old.readers = [...new Set([...old.readers, ...readers])]
  else g.clues.push({ id: nextId(g), text, readers })
}
type Digit = () => number
function runSteps(g: Game, p: Pack, steps: Step[], tags: Set<string>, digit: Digit, speaker?: string) {
  const n = p.nodes[g.node]
  for (const s of steps) {
    if (!matches(tags, s.when)) continue
    const self = speaker ?? g.flow?.lead
    const to = s.to === 'self' ? self : (s.to ?? (n.private ? n.actors : undefined))
    const visibility =
      to && g.players.length > 1 && g.players.every((u) => u.seat && to.includes(u.seat)) ? undefined : to
    for (const word of s.clear?.split(' ') ?? []) {
      tags.delete(word)
      g.flags = g.flags.filter((x) => x !== word)
    }
    for (const word of s.set?.split(' ') ?? []) {
      tags.add(word)
      if (!g.flags.includes(word)) {
        g.flags.push(word)
        if (g.flow && self) g.flow.owners[word] = self
      }
    }
    if (s.seal && !g.seals?.includes(s.seal)) (g.seals ??= []).push(s.seal)
    if (s.camp && p.edition === 2) {
      for (const pc of g.players) {
        const h = pc.progress!,
          a = pc.personal!
        if (!h.hp) continue
        const hp = Math.min(s.camp.hp, h.maxHp - h.hp),
          qi = Math.min(s.camp.qi, a.maxQi - a.qi)
        h.hp += hp
        a.qi += qi
        emit(
          g,
          '调息',
          '恢复 ' +
            hp +
            ' 点生命、' +
            qi +
            ' 点真气。现有生命 ' +
            h.hp +
            '/' +
            h.maxHp +
            '，真气 ' +
            a.qi +
            '/' +
            a.maxQi +
            '。',
          pc.seat,
        )
      }
    }
    const check = s.check
    if (check) {
      const acting = check.seat === 'self' ? self! : check.seat
      const pc = at(g, acting)
      const value = check.override ?? checkValue(pc.card!, g.cast, check.skill, pc.progress?.growth)
      ensure(value > 0, '技能未配置')
      const r = roll(
        g.code + '-' + nextId(g),
        check.skill,
        value,
        check.difficulty,
        check.assist && matches(tags, check.assist) ? 1 : check.bonus,
        digit,
      )
      for (const k of ['crit', 'extreme', 'hard', 'regular', 'fail', 'fumble', 'pass', 'miss'])
        tags.delete(k)
      if (r.success && !check.override) mark(pc, check.skill)
      tags.add(r.level)
      tags.add(r.success ? 'pass' : 'miss')
      emit(g, pc.card!.name, check.skill + '检定', visibility, pc.seat, r)
    }
    if (s.give) {
      ensure(to, '缺失线索接收者')
      give(g, s.give, to)
      emit(g, '线索', s.give, visibility)
    }
    if (s.say) emit(g, s.as ?? '主持', g.flow ? personalize(g, s.say, self) : s.say, visibility)
    if (s.end) {
      g.phase = 'end'
      if (s.lost) g.stranded = true
      if (s.exit === 'dead') g.fatalities = true
      if (s.exit === 'stranded') g.stranded = true
      g.escaped = s.exit === 'escaped' || (!s.exit && !p.edition && !s.lost)
      g.ending = s.end
      g.summary = g.flow ? personalize(g, s.say ?? s.end, self) : (s.say ?? s.end)
      g.pending = {}
      return
    }
    if (s.next) {
      g.node = s.next
      return
    }
  }
}
export { handChoices } from './flow.js'

function beginScene(g: Game, p: Pack, digit: Digit, now: number) {
  const f = g.flow!
  // A sequence of conditional lines can be empty. Only move to the next decision, never beyond it.
  for (let hop = 0; hop <= Object.keys(p.nodes).length; hop++) {
    const n = p.nodes[g.node]
    if (!f.nodes.includes(g.node)) {
      f.nodes.push(g.node)
      f.cursor = 0
      if (n.scene && f.scene !== n.scene) {
        f.scene = n.scene
        emit(g, '', n.scene, undefined, undefined, undefined, true)
        if (n.art && !g.feed.some((l) => l.art === n.art)) g.feed.at(-1)!.art = n.art
      }
    }
    if (!n.passage) {
      delete f.due
      if (n.actors === 'lead') {
        const candidate = n.focus && f.owners[n.focus]
        const viable = g.players.filter((u) => (u.progress?.hp ?? 1) > 0)
        f.lead = viable.find((u) => u.seat === candidate)?.seat || viable[g.round % viable.length].seat
      }
      g.round++
      if (n.encounter && !g.battle) {
        if (p.edition === 2) startDuel(g, n.encounter)
        else prepareBattle(g, n.encounter, (...args) => emit(g, ...args))
      }
      runSteps(g, p, n.enter, tagsFor(g), digit)
      if (n.prompt)
        g.feed.push({
          id: nextId(g),
          who: '主持',
          text: personalize(g, n.prompt, f.lead),
          question: true,
        })
      return
    }
    while (f.cursor < n.enter.length) {
      const prior = g.feed.length
      runSteps(g, p, [n.enter[f.cursor++]], tagsFor(g), digit)
      if (g.feed.length === prior) continue
      const line = g.feed.at(-1)!
      f.due = now + Math.ceil(Math.min(7600, Math.max(2300, 950 + line.text.length * 128)) / 0.9)
      return
    }
    runSteps(g, p, n.steps, tagsFor(g), digit)
    if (g.phase !== 'play') {
      delete f.due
      return
    }
  }
  throw new GameError('这一段的衔接有误，请检查剧本。')
}

export function advance(g: Game, p: Pack, digit: Digit, now: number) {
  if (!g.flow || g.phase !== 'play') return false
  const changed = expireHands(g, now)
  const f = g.flow
  if (Object.keys(f.hands).length || f.due == null || f.due > now) return changed
  beginScene(g, p, digit, now)
  settleHeroes(g, digit)
  return true
}
function enter(g: Game, p: Pack, digit: Digit, now: number) {
  if (g.cast === 'travellers' || g.cast === 'jianghu') {
    g.pending = {}
    for (const u of g.players) delete u.plan
    g.flow = nextWindow(g)
    beginScene(g, p, digit, now)
    return
  }
  g.round++
  g.pending = {}
  const n = p.nodes[g.node],
    scope = n.private ? n.actors : undefined
  if (g.cast === 'watch' && n.encounter && !g.battle)
    prepareBattle(g, n.encounter, (...args) => emit(g, ...args))
  if (n.cost)
    emit(
      g,
      '',
      g.cast === 'watch'
        ? (n.scene ?? p.scene) + ' · 第 ' + g.round + ' 轮'
        : g.cast === 'train'
          ? '第 ' + (g.elapsed + 1) + ' 段'
          : clock(g, p),
      scope,
      undefined,
      undefined,
      true,
    )
  runSteps(g, p, n.enter, tagsFor(g), digit)
}
function resolve(g: Game, p: Pack, digit: Digit, now: number) {
  const n = p.nodes[g.node]
  g.elapsed = Math.min(g.elapsed + n.cost, p.total)
  const tags = tagsFor(g)
  for (const seat of actors(g, p)) {
    const a = g.pending[seat]
    tags.add('act:' + a.id)
    tags.add(seat + ':' + a.id)
    if (!a.silent)
      emit(g, at(g, seat).card!.name, a.text ?? a.label, n.private ? n.actors : undefined, seat)
    if (a.reaction) emit(g, '主持', a.reaction, n.private ? n.actors : undefined)
  }
  if (g.cast === 'watch' || g.cast === 'jianghu') {
    if (g.battle?.foes && n.encounter) duel(g, n.encounter, n.options, tags, digit)
    else adventureTurn(g, p, tags, digit, (...args) => emit(g, ...args))
    if (g.phase === 'end') return
  }
  if (!g.battle) runSteps(g, p, n.steps, tags, digit)
  if (g.cast === 'watch' && g.phase === 'play' && g.elapsed >= p.total) {
    g.ending = '错过潮汐'
    g.summary = '最后一声雾号落下，涨潮封住了入港航道。幸存者退回避风港。'
    g.phase = 'end'
    emit(g, '主持', g.summary)
    delete g.battle
    g.pending = {}
    return
  }
  if (g.phase === 'play') enter(g, p, digit, now)
}
function communicate(g: Game, m: Player, c: Cmd) {
  if (c.type === 'chat') {
    ensure(c.text?.trim() && c.text.length <= 500, '请填写聊天消息')
    ensure(!c.to || g.players.some((u) => u.id === c.to && u.id !== m.id), '私聊对象不在房间')
    g.chat.push({ id: nextId(g), who: m.card?.name || m.nick, text: c.text!, from: m.id, to: c.to })
    if (g.chat.length > 160) g.chat.shift()
    return
  }
  const clue = g.clues.find((x) => x.id === c.clue)
  ensure(m.seat && clue && clue.readers.includes(m.seat), '无法分享这条线索')
  const recipients = g.players
    .filter(
      (u) => u.seat && u.id !== m.id && (c.to === 'all' || u.id === c.to) && !clue.readers.includes(u.seat),
    )
    .map((u) => u.seat!)
  ensure(recipients.length, '接收者已收到或不在场')
  clue.readers.push(...recipients)
  emit(
    g,
    m.card!.name,
    '分享线索 · ' + clue.text,
    c.to === 'all' ? undefined : [m.seat, ...recipients].join(''),
  )
}
function reply(g: Game, p: Pack, seat: string, c: Cmd, digit: Digit, reaction?: string) {
  if (c.proposal) {
    const actor = at(g, seat)
    ensure(
      c.choice === '@roleplay' && c.text && p.nodes[g.node].actors === 'lead' && g.flow?.lead === seat,
      '计划已过期，请重新说明。',
      409,
    )
    actor.plan = c.proposal
  }
  const gift = c.text && handover(g, seat, c.text)
  if (gift) {
    const { giver, recipient, item } = gift
    const bag = giver.progress!.items
    bag.splice(bag.indexOf(item), 1)
    recipient.progress!.items.push(item)
    remember(giver, '把' + item + '交给了' + recipient.card!.name)
    remember(recipient, '收下了' + giver.card!.name + '的' + item)
    emit(g, giver.card!.name, c.text!, undefined, seat)
    emit(g, '主持', recipient.card!.name + '接过了' + item + '，收进行囊。')
    return
  }
  const topic = handChoices(g, p, seat).find((t) => t.id === c.choice)
  ensure(
    c.text?.trim() && (topic || (reaction && c.choice === '@roleplay')),
    '有人已经改变了现场，请重新看一下。',
    409,
  )
  emit(g, at(g, seat).card!.name, c.text!, undefined, seat)
  if (topic) {
    const pc = at(g, seat)
    if (pc.progress && g.cast === 'jianghu') {
      if (topic.use) {
        const idx = pc.progress.items.indexOf(topic.use)
        ensure(idx >= 0, '缺少此物品')
        pc.progress.items.splice(idx, 1)
      }
      if (topic.grant) pc.progress.items.push(topic.grant)
      remember(pc, topic.memory)
    }
    g.flow!.heard.push(topic.id)
    runSteps(g, p, topic.steps, tagsFor(g), digit, seat)
  } else if (reaction) {
    emit(g, '主持', reaction)
    g.feed.at(-1)!.improv = true
  }
}
export function command(g: Game, p: Pack, uid: string, c: Cmd, digit: Digit, reaction?: string, now = 0) {
  const m = player(g, uid),
    seat = m.seat ?? ''
  expireHands(g, now)
  if (c.type === 'raiseHand') return raise(g, seat, c, now)
  if (c.type === 'renewHand' || c.type === 'releaseHand' || c.type === 'intervene') {
    validateHand(g, seat, c, now)
    if (c.type !== 'intervene') return release(g, seat, now, c.type === 'renewHand')
    reply(g, p, seat, c, digit, reaction)
    release(g, seat, now)
    return
  }
  if (c.type === 'chat' || c.type === 'share') return communicate(g, m, c)
  if (g.phase === 'lobby') {
    if (c.type === 'leave') {
      g.players = g.players.filter((x) => x !== m)
      return
    }
    if (c.type === 'unready') {
      delete m.hero
      delete m.admission
      delete m.card
      delete m.seat
      return
    }
    if (c.type === 'ready') {
      ensure(c.seat && !g.players.some((u) => u !== m && u.seat === c.seat), '席位已被选走', 409)
      m.card = validate(g.cast, c.seat, c.card)
      m.seat = c.seat
      return
    }
    ensure(c.type === 'start' && g.players[0] === m, '请房主开始游戏')
    ensure(g.players.length >= minimum(g.cast) && g.players.every((x) => x.card), '需要所有玩家到齐并准备')
    g.phase = 'play'
    // Rejection sampling keeps each d6 face equally likely.
    const d6 = (): number => {
      let v = digit()
      while (v >= 6) v = digit()
      return v + 1
    }
    for (const u of g.players) u.luck = 5 * (d6() + d6() + d6())
    if (g.cast === 'jianghu') for (const pc of g.players) equip(pc, initialProgress(pc))
    if (g.cast === 'watch') for (const u of g.players) u.progress = initialProgress(u)
    for (const text of p.opening) emit(g, '主持', text)
    if (g.cast === 'jianghu')
      for (const pc of g.players) {
        const c = pc.card!
        emit(
          g,
          '来路',
          c.name +
            '，' +
            c.job +
            '。' +
            (c.bio || '踏上了新的旅途。') +
            (c.bond ? ' 此行还惦记着' + c.bond + '。' : ''),
          pc.seat,
        )
        if (pc.hero?.tales.length) emit(g, '前尘', pc.hero.tales.at(-1)!, pc.seat)
      }
    enter(g, p, digit, now)
    settleHeroes(g, digit)
    return
  }
  if (c.type === 'vote' && g.phase === 'end') {
    if (!g.votes.includes(uid)) g.votes.push(uid)
    return
  }
  const n = p.nodes[g.node]
  ensure(g.phase === 'play' && c.round === g.round, '这一轮已经结束，已为你刷新', 409)
  ensure(seat && actors(g, p).includes(seat), '当前轮由其他玩家行动', 403)
  if (c.type === 'withdraw') {
    delete g.pending[seat]
    return
  }
  ensure(!g.flow || !Object.keys(g.flow.hands).length, '有人举手，请听完再决定。', 409)
  ensure(c.type === 'submit', '操作不可用')
  if (
    g.flow &&
    c.text &&
    n.free &&
    (handover(g, seat, c.text) ||
      c.choice === '@roleplay' ||
      handChoices(g, p, seat).some((t) => t.id === c.choice))
  ) {
    reply(g, p, seat, c, digit, reaction)
    return
  }
  const a: Option | undefined =
    c.choice === '@roleplay' && reaction && n.free && (n.cost || g.flow) && c.text
      ? { id: '@roleplay', label: '自由行动' }
      : options(g, p, seat).find((o) => o.id === c.choice && (!o.hidden || c.text))
  if (!a) throw new GameError('这个行动暂时无法执行，请换个具体做法')
  ensure(!a.confirm || c.confirmed, '此选择无法撤销，请使用对应选项并确认')
  const variant = p.edition && a.id.match(/^custom(\d+)_([\w-]+)$/)
  const foes = g.battle?.foes
  const target = foes ? (c.target ?? foes.find((f) => f.hp)?.id) : undefined
  if (foes)
    ensure(
      foes.some((f) => f.id === target && f.hp > 0),
      '这个目标已无法攻击，请重新选择。',
      409,
    )
  g.pending[seat] = {
    id: variant ? variant[2] : a.id,
    custom: variant ? m.card?.custom?.[Number(variant[1])]?.name : undefined,
    target,
    defense: foes ? (c.defense ?? 'dodge') : undefined,
    label: a.label,
    text: c.text,
    silent: a.silent,
    reaction,
  }
  if ([...actors(g, p)].every((id) => g.pending[id])) {
    resolve(g, p, digit, now)
    settleHeroes(g, digit)
  }
}
// null is the explicitly authorised, passive room-management view. It has no seat.
export function view(
  g: Game,
  p: Pack,
  uid: string | null,
  ai: boolean,
  online: Set<string> = new Set(),
): Room {
  const member = uid === null ? undefined : g.players.find((x) => x.uid === uid)
  const spectator = !member
  ensure(
    uid === null || member || g.phase !== 'lobby' || g.players.length === seats(g.cast).length,
    '请输入昵称加入房间',
    403,
  )
  const m: Player = member ?? { uid: '', id: '', nick: '' }
  const seat = m.seat ?? '',
    n = p.nodes[g.node],
    active = g.phase === 'play'
  const canAct = !!(
      active &&
      seat &&
      actors(g, p).includes(seat) &&
      !Object.keys(g.flow?.hands ?? {}).length
    ),
    hidden = active && n.private && !canAct
  const roster = seats(g.cast).map((s) => {
    if (g.cast !== 'jianghu') return s
    const owner = g.players.find((u) => u.seat === s.id)
    return { ...s, job: owner?.card?.job ?? s.job, desc: owner === m ? m.card?.bond || s.desc : s.desc }
  })
  const list = g.players.map((u) => ({
    id: u.id,
    nick: uid === null ? u.card?.name || '旁席' : u.nick,
    seat: u.seat,
    hp: u.progress?.hp,
    maxHp: u.progress?.maxHp,
    name: u.card?.name,
    ready: !!u.card,
    online: online.has(u.uid) || u.uid === uid,
    host: g.players[0] === u,
    submitted:
      !hidden && active && u.seat && actors(g, p).includes(u.seat) ? !!g.pending[u.seat] : undefined,
  }))
  return {
    code: g.code,
    journey: uid === null ? undefined : journey(g, p, m),
    flow: flowView(g, p, seat),
    story: g.story,
    version: g.version,
    me: m.id,
    spectator,
    members: list,
    capacity: roster.length,
    minPlayers: minimum(g.cast),
    battle: g.battle
      ? {
          foes: g.battle.foes,
          name: g.battle.name,
          hp: g.battle.hp,
          maxHp: g.battle.maxHp,
          intent: g.battle.intent,
          round: g.battle.round,
        }
      : undefined,
    phase: g.phase,
    seats: roster,
    base: baseFor(g.cast),
    card: m.card,
    skills: m.card ? activeStats(m.card, g.cast, m.progress?.growth) : undefined,
    inventory: m.progress?.items,
    growth: m.progress?.growth,
    maxHp: m.progress?.maxHp,
    hp: m.progress?.hp ?? (m.card ? Math.floor((m.card.attr[1] + m.card.attr[2]) / 10) : undefined),
    luck: m.luck,
    round: hidden ? 0 : g.round,
    clock: clock(g, p),
    left: g.flow ? 0 : p.total - g.elapsed,
    total: g.flow ? 0 : p.total,
    scene: hidden ? p.scene : (g.flow?.scene ?? n.scene ?? p.scene),
    canAct,
    privateTurn: canAct && n.private,
    prompt:
      active && !hidden && !spectator ? (g.flow ? personalize(g, n.prompt, g.flow.lead) : n.prompt) : '',
    choices: options(g, p, seat)
      .filter((o) => !o.hidden)
      .map(({ id, label, hint, confirm }) => ({ id, label, hint, confirm })),
    free: !!(active && seat && actors(g, p).includes(seat) && n.free),
    pending: g.pending[seat]?.text ?? g.pending[seat]?.label,
    waiting:
      active && !canAct
        ? hidden
          ? '主持正在处理场景'
          : m.progress?.hp === 0
            ? '你已倒下，等待同伴救治或战斗结束'
            : '等待本轮行动者做决定'
        : undefined,
    submittedCount: active && !hidden ? Object.keys(g.pending).length : undefined,
    requiredCount: active && !hidden ? actors(g, p).length : undefined,
    feed: g.feed
      .filter((x) => (!x.question || !spectator) && (!x.to || (seat && x.to.includes(seat))))
      .map(({ id, who, text, to, roll, segment, seat: s, damage, art }) => ({
        damage,
        art,
        id,
        who,
        text,
        roll,
        segment,
        private: !!to,
        mine: s === seat,
      })),
    clues: g.clues
      .filter((x) => x.readers.includes(seat))
      .map(({ id, text, readers }) => ({ id, text, shared: readers.length === g.players.length })),
    chat: spectator
      ? []
      : g.chat
          .filter((x) => !x.to || x.to === m.id || x.from === m.id)
          .map(({ from, ...x }) => ({ ...x, mine: from === m.id })),
    ending: g.ending,
    summary: g.summary,
    votes: spectator ? undefined : g.votes.length,
    voted: !!uid && g.votes.includes(uid),
    reveal: !spectator && g.phase === 'end' && g.votes.length === g.players.length ? p.truth : undefined,
    ai,
  }
}
