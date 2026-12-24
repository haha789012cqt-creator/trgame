import { manualMoves } from './manuals.js'
import type { Damage, Foe, Level, Roll } from '../../contracts/src/index.js'
import type { Game, Player } from './game.js'
import type { Encounter, Option } from './pack.js'
import { roll } from './dice.js'
import { checkValue } from './cards.js'
import { mark, techniques, remember } from './journey.js'
import { ensure } from './error.js'

type Digit = () => number
type EffectDie = [number, number, number]
const tier: Record<Level, number> = { fail: 0, fumble: 0, regular: 1, hard: 2, extreme: 3, crit: 4 }
// Number of dice, faces and flat modifier, indexed by the winning attack grade.
const tables: Record<string, EffectDie[]> = {
  strike: [
    [1, 3, 0],
    [1, 4, 1],
    [1, 6, 2],
    [1, 6, 2],
  ],
  fist: [
    [1, 4, 1],
    [1, 6, 1],
    [1, 6, 3],
    [1, 6, 3],
  ],
  sword: [
    [1, 6, 0],
    [1, 6, 2],
    [1, 8, 3],
    [1, 8, 3],
  ],
  wind: [
    [1, 8, 0],
    [1, 8, 2],
    [2, 6, 2],
    [2, 6, 2],
  ],
  chop: [
    [1, 8, 1],
    [1, 8, 3],
    [2, 6, 3],
    [2, 6, 3],
  ],
  stone: [
    [1, 4, 0],
    [1, 4, 1],
    [1, 6, 1],
    [1, 6, 1],
  ],
  dart: [
    [1, 6, 1],
    [1, 6, 2],
    [1, 8, 2],
    [1, 8, 2],
  ],
}
const martialDice: Record<string, EffectDie[]> = {
  artPierce: tables.sword,
  artSlip: tables.stone,
  artTide: tables.fist,
  artStar: tables.chop,
  artSky: [
    [2, 6, 1],
    [2, 6, 3],
    [2, 8, 4],
    [2, 8, 4],
  ],
}
const profile = (id: string) => martialDice[id] ?? tables[id === 'blade' ? 'sword' : id] ?? tables.strike
function face(size: number, d: Digit) {
  // Reject the short tail so every face has the same probability.
  for (let tries = 0; tries < 100; tries++) {
    const n = d()
    if (n < 10 - (10 % size)) return 1 + (n % size)
  }
  throw new Error('骰源不可用')
}
const expression = ([n, s, m]: EffectDie) => n + 'D' + s + (m > 0 ? '+' + m : m < 0 ? String(m) : '')
function strength(pc: Player) {
  const body = pc.card!.attr[0] + pc.card!.attr[2]
  return body >= 150 ? 2 : body >= 130 ? 1 : body < 75 ? -1 : 0
}
function weaponDie(pc: Player, id: string, grade: number): EffectDie {
  const [n, s, m] = profile(id)[grade - 1]
  return [n, s, m + (['dart', 'stone'].includes(id) ? 0 : strength(pc))]
}
export function battleOptions(pc: Player, extra: Option[]) {
  const items = pc.progress!.items
  const needed: Record<string, string> = {
    sword: '佩剑',
    wind: '佩剑',
    blade: '腰刀',
    chop: '腰刀',
    stone: '铁蒺藜',
  }
  const arts = manualMoves(pc).filter((o) => (o.effect?.qi ?? 0) <= pc.personal!.qi)
  return [...arts, ...techniques(pc), ...extra]
    .filter((o) => !Object.hasOwn(needed, o.id) || items.includes(needed[o.id]))
    .map((o) => {
      if (!o.effect?.damage) return o
      const hint = [
        o.hint && o.id !== 'dart' ? o.hint : undefined,
        o.id === 'dart' ? '消耗一枚飞镖' : undefined,
        expression(weaponDie(pc, o.id, 1)) + ' 起',
      ]
        .filter(Boolean)
        .join(' · ')
      return { ...o, hint, effect: { ...o.effect, skill: o.id === 'dart' ? '投掷' : o.effect.skill } }
    })
}
const players = (g: Game) => g.players.filter((u) => u.progress!.hp > 0)
function plan(g: Game, e: Encounter, index: number) {
  const b = g.battle!,
    team = players(g),
    turn = b.round - 1 + index
  const move = e.moves[turn % e.moves.length]
  return { move, targets: move.all ? team : team.length ? [team[turn % team.length]] : [] }
}
function announce(g: Game, e: Encounter) {
  const b = g.battle!,
    fs = b.foes!
  b.hp = fs.reduce((n, f) => n + f.hp, 0)
  b.intent = fs
    .map((f, i) => {
      const { move, targets } = plan(g, e, i)
      f.intent = f.hp
        ? (move.heavy ? '蓄力 · ' : '') +
          move.text +
          ' · ' +
          (move.all ? '全队' : (targets[0]?.card?.name ?? '')) +
          ' · 1D' +
          sides(move.damage) +
          (move.heavy ? '+2 · 掩护可破' : '')
        : '已倒下'
      return f.hp ? f.name + '：' + f.intent : ''
    })
    .filter(Boolean)
    .join(' / ')
}
const sides = (power: number) => (power >= 3 ? 6 : power === 2 ? 4 : 3)
export function startDuel(g: Game, e: Encounter) {
  const weak = !!e.weakness && g.flags.includes(e.weakness)
  const base = e.foes ?? [{ name: e.name, hp: e.hp, attack: 50, dodge: 20, dex: 45, armor: 0 }]
  const active = base.filter((f) => !f.minimum || g.players.length >= f.minimum)
  const foes = active.map((v, i): Foe => {
    const hp = Math.max(
      2,
      v.hp + Math.floor((e.extra * (g.players.length - 1)) / active.length) - (weak && i === 0 ? 2 : 0),
    )
    return {
      id: 'f' + i,
      name: v.name,
      hp,
      maxHp: hp,
      attack: v.attack,
      dodge: v.dodge,
      dex: v.dex,
      armor: v.armor,
      intent: '',
    }
  })
  g.battle = {
    name: e.name,
    foes,
    hp: 0,
    maxHp: foes.reduce((n, x) => n + x.hp, 0),
    round: 1,
    intent: '',
    exposed: weak,
  }
  announce(g, e)
  if (e.intro) g.feed.push({ id: String(++g.seq), who: '主持', text: e.intro })
  if (weak)
    g.feed.push({
      id: String(++g.seq),
      who: '主持',
      text: '你们识破了对方的短处。首敌生命减 2，首轮攻击有奖励骰。',
    })
  if (e.lethal)
    g.feed.push({ id: String(++g.seq), who: '主持', text: '死战在即。若全队倒下，此处将无人能生还。' })
}
export function duel(g: Game, e: Encounter, extra: Option[], tags: Set<string>, digit: Digit) {
  const b = g.battle!,
    foes = b.foes!,
    team = players(g)
  const alive = () => foes.filter((f) => f.hp > 0)
  const plans = foes.map((_, i) => plan(g, e, i))
  const halted = new Set<Foe>(),
    reacted = new Set<Foe | Player>()
  let escaped = false,
    expose = false,
    guard = 0
  const tell = (text: string) => g.feed.push({ id: String(++g.seq), who: '主持', text })
  function test(who: string, what: string, v: number, bonus = 0, pc?: Player) {
    const r = roll(g.code + '-' + ++g.seq, what, v, '普通', Math.max(-2, Math.min(2, bonus)), digit)
    g.feed.push({ id: String(++g.seq), who, text: what + '检定', roll: r, seat: pc?.seat })
    return r
  }
  function attempt(pc: Player, skill: string, bonus = 0) {
    const a = pc.personal!,
      edge = a.edge ?? 0
    a.edge = 0
    return test(
      pc.card!.name,
      skill,
      checkValue(pc.card!, g.cast, skill, pc.progress!.growth),
      bonus + edge,
      pc,
    )
  }
  function damage(
    who: string,
    target: string,
    h: { hp: number },
    die: EffectDie,
    grade: number,
    armor: number,
    pc?: Player,
  ) {
    const [n, s, modifier] = die
    const dice = Array.from({ length: n }, () => (grade === 4 ? s : face(s, digit)))
    const total = Math.max(
      1,
      dice.reduce((a, b) => a + b, modifier),
    )
    let loss = Math.min(h.hp, Math.max(0, total - armor))
    const holder = pc ? undefined : g.players.find((u) => u.progress === h)
    if (holder?.personal && !holder.personal.saved && loss === h.hp && h.hp > 0) {
      const items = holder.progress!.items,
        at = items.indexOf('护心玉')
      if (at >= 0) {
        holder.personal.saved = true
        items.splice(at, 1)
        loss--
        tell(target + '的护心玉碎裂，挡住致命一击，留下 1 点生命。')
      }
    }
    h.hp -= loss
    const detail: Damage = { formula: expression(die), dice, modifier, total, armor, loss, target }
    g.feed.push({
      id: String(++g.seq),
      who,
      seat: pc?.seat,
      damage: detail,
      text:
        (grade === 4 ? '大成功，伤害取满。' : '') +
        target +
        ' 失去 ' +
        loss +
        ' 点生命，' +
        (h.hp ? '剩余 ' + h.hp + '。' : '倒下了。'),
    })
  }
  function defendPenalty(actor: Foe | Player) {
    const used = reacted.has(actor)
    reacted.add(actor)
    return used ? -1 : 0
  }
  function strike(f: Foe, pc: Player, move: Encounter['moves'][number]) {
    const charge = move.heavy && !guard ? 1 : 0
    if (move.heavy && guard) tell('掩护打断了蓄力，取消这次攻击的额外奖励骰和加伤。')
    const r = test(f.name, move.text, f.attack, (b.round >= 5 ? 1 : 0) + charge)
    const counter = g.pending[pc.seat!].defense === 'counter'
    const basis = counter ? '格斗' : '闪避'
    const value = (k: string) => checkValue(pc.card!, g.cast, k, pc.progress!.growth)
    const skill = (pc.card!.custom ?? [])
      .filter((c) => c.basis === basis)
      .reduce((best, c) => (value(c.name) > value(best) ? c.name : best), basis)
    const defense = attempt(pc, skill, defendPenalty(pc) + (guard && !counter ? 1 : 0))
    const a = tier[r.level],
      d = tier[defense.level]
    if (a > 0 && (a > d || (counter && a === d))) {
      const armor = guard + (pc.progress!.items.includes('护腕') ? 1 : 0)
      damage(f.name, pc.card!.name, pc.progress!, [1, sides(move.damage), a - 1 + 2 * charge], a, armor)
    } else if (counter && d > a) {
      mark(pc, skill)
      tell('反击占了上风。')
      damage(pc.card!.name, f.name, f, weaponDie(pc, 'strike', 1), 1, f.armor, pc)
    } else {
      if (!counter && d > 0 && a > 0) {
        mark(pc, skill)
        if (d >= 2) {
          pc.personal!.edge = 1
          tell('你侧身绕到空当，下次检定获得奖励骰。')
        }
        if (d >= 3) halted.add(f)
        if (d === 4) {
          expose = true
          tell('对手扑空失衡，下轮全队可趁势追击。')
        }
      }
      tell(a ? '闪避成功，避开了攻击。' : '敌人的攻击落空。')
    }
    if (r.level === 'fumble') {
      expose = true
      tell('敌人失足，露出了破绽。')
    }
    if (defense.level === 'fumble' && pc.progress!.hp) {
      pc.personal!.edge = -1
      tell('脚步不稳，下次检定承受惩罚骰。')
    }
  }
  function act(pc: Player) {
    const intent = g.pending[pc.seat!]!,
      h = pc.progress!,
      a = pc.personal!
    const chosen = battleOptions(pc, extra).find((o) => o.id === intent.id)
    ensure(chosen?.effect, '招式条件已变化，请重新决定。', 409)
    const fx = chosen.effect
    const target = foes.find((f) => f.id === intent.target) ?? foes[0]
    const offensive = fx.damage || fx.repel
    if (offensive && !target.hp) {
      tell('原目标已经倒下，收招，保留物品与真气。')
      return
    }
    if (fx.heal && g.players.every((u) => u.progress!.hp === u.progress!.maxHp)) {
      tell('队友都安好，保留药品与真气。')
      return
    }
    if (fx.use) {
      const i = h.items.indexOf(fx.use)
      ensure(i >= 0, '物品已经用完')
      h.items.splice(i, 1)
    }
    if (fx.qi) {
      ensure(a.qi >= fx.qi, '真气不足')
      a.qi -= fx.qi
    }
    const skill = intent.custom ?? fx.skill
    const r = skill ? attempt(pc, skill, offensive && b.exposed ? 1 : 0) : undefined
    let enemy: Roll | undefined
    if (offensive && target.dodge > 0)
      enemy = test(target.name, '闪避', target.dodge, defendPenalty(target))
    if (r && !r.success) {
      if (r.level === 'fumble') {
        a.edge = -1
        tell('出手失衡，下次检定承受惩罚骰。')
      } else tell('这一招没有得手。')
      return
    }
    const grade = r ? tier[r.level] : 1
    if (enemy && tier[enemy.level] >= grade) {
      tell(target.name + '闪开了，双方同级时闪避占优。')
      return
    }
    if (enemy?.level === 'fumble') {
      expose = true
      tell(target.name + '绊倒，下轮露出破绽。')
    }
    if (skill) mark(pc, skill)
    if (fx.recover) {
      const n = Math.min(fx.recover, a.maxQi - a.qi)
      a.qi += n
      tell(pc.card!.name + ' 回气 ' + n + ' 点，现有真气 ' + a.qi + '/' + a.maxQi + '。')
    }
    if (fx.guard) {
      guard = Math.max(guard, fx.guard + (grade >= 2 ? 1 : 0))
      tell('有人守住侧翼，之后的来袭减伤 ' + guard + ' 点。')
    }
    if (fx.expose) expose = true
    if (fx.repel) {
      if (e.escape) {
        escaped = true
        tell('成功逼出通路，队伍趁机脱离。')
      } else {
        halted.add(target)
        tell(target.name + '被震退，本轮来不及再出手。')
      }
    }
    if (fx.heal) {
      const ally = [...g.players].sort((x, y) => x.progress!.hp - y.progress!.hp)[0]
      const dest = ally.progress!,
        add = Math.min(dest.maxHp - dest.hp, fx.heal + grade - 1)
      dest.hp += add
      tell(ally.card!.name + ' 恢复 ' + add + ' 点生命。')
    }
    if (pc.personal)
      (pc.personal.deeds ??= []).push((g.flow?.scene ?? e.name) + ' · ' + intent.label + '成功')
    if (fx.damage) {
      const armor = grade === 4 || intent.id === 'artPierce' || intent.id === 'artSky' ? 0 : target.armor
      damage(pc.card!.name, target.name, target, weaponDie(pc, intent.id, grade), grade, armor, pc)
      if (grade === 4) {
        halted.add(target)
        remember(pc, '在' + (g.flow?.scene ?? '战场') + '击退了' + target.name)
      }
    }
  }
  const order = [
    ...team.map((pc) => ({
      dex:
        g.pending[pc.seat!].id === 'artSlip' ||
        extra.some((o) => o.id === g.pending[pc.seat!].id && o.effect?.swift)
          ? 101
          : pc.card!.attr[3],
      move: () => {
        if (pc.progress!.hp) act(pc)
      },
    })),
    ...foes.map((f, i) => ({
      dex: f.dex,
      move: () => {
        const { targets, move } = plans[i]
        for (const target of targets)
          if (f.hp && target.progress!.hp && !halted.has(f)) strike(f, target, move)
      },
    })),
  ]
  for (const action of order.sort((x, y) => y.dex - x.dex)) {
    if (!alive().length || escaped || !players(g).length) break
    action.move()
  }
  if (!players(g).length) {
    g.phase = 'end'
    g.fatalities = !!e.lethal
    g.stranded = true
    g.ending = e.lethal ? (g.story === 'city2' ? '长眠城中' : '战死于' + (g.flow?.scene ?? e.name)) : '失散'
    g.summary = e.lethal ? '最后一名同行者倒下，无人生还。' : '同伴失散，没人能确认谁已离开。'
    g.pending = {}
    delete g.battle
    tell(g.summary)
    return
  }
  if (!alive().length || escaped) {
    tags.add(escaped ? 'escaped' : 'won')
    if (!escaped) tell('眼前的威胁已解除。')
    for (const pc of g.players)
      if (!pc.progress!.hp) {
        pc.progress!.hp = 1
        tell(pc.card!.name + '被救起，勉强能跟上队伍。')
      }
    delete g.battle
    return
  }
  b.exposed = expose
  b.round++
  announce(g, e)
  if (b.round === 5) tell('缠斗太久，敌人步步紧逼。此后敌方攻击获得一枚奖励骰。')
}
