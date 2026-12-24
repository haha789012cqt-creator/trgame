import { learn, manualMoves } from './manuals.js'
import { fieldResult } from './field.js'
import { mark, remember, techniques } from './journey.js'
import type { Game, Player } from './game.js'
import type { Pack, Encounter, Effect } from './pack.js'
import type { Roll, Room } from '../../contracts/src/index.js'
import { activeStats, checkValue } from './cards.js'
import { roll } from './dice.js'
import { ensure } from './error.js'

export type Combat = NonNullable<Room['battle']> & { exposed: boolean }
export type Progress = { hp: number; maxHp: number; items: string[]; growth: Record<string, number> }
type Narrate = (who: string, text: string, to?: string, seat?: string, r?: Roll) => void
type Action = { pc: Player; effect: Effect }
type Digit = () => number

export function initialProgress(pc: Player): Progress {
  const attrs = pc.card!.attr,
    maxHp = Math.floor((attrs[1] + attrs[2]) / 10)
  return { hp: maxHp, maxHp, items: [], growth: {} }
}
export function actors(g: Game, p: Pack) {
  const { actors } = p.nodes[g.node]
  if (actors === 'lead' && g.flow) return g.flow.lead ?? ''
  return [...actors]
    .filter((seat) => g.players.some((m) => m.seat === seat && (m.progress?.hp ?? 1) > 0))
    .join('')
}
const conscious = (g: Game) =>
  g.players.filter((m) => m.progress!.hp > 0).sort((a, b) => a.seat!.localeCompare(b.seat!))
function attackPlan(g: Game, enc: Encounter) {
  const b = g.battle!,
    party = conscious(g)
  const action = enc.moves[(b.round - 1) % enc.moves.length]
  const target = party[(b.round - 1) % party.length]
  const targets = action.all ? party : [target]
  return {
    targets,
    action,
    description:
      action.text + ' · ' + (action.all ? '全队' : target.card!.name) + ' · ' + action.damage + ' 伤害',
  }
}
export function prepareBattle(g: Game, enc: Encounter, tell: Narrate) {
  const weak = enc.weakness && g.flags.includes(enc.weakness)
  const hp = Math.max(2, enc.hp + enc.extra * (g.players.length - 1) - (weak ? 2 : 0))
  g.battle = { name: enc.name, maxHp: hp, hp, round: 1, intent: '', exposed: !!weak }
  if (enc.intro) tell('主持', enc.intro)
  if (weak) tell('主持', '之前的调查找到了破绽。敌人少 2 点生命，首轮攻击有奖励骰。')
  g.battle.intent = attackPlan(g, enc).description
}

function restore(team: Player[], n: number, tell: Narrate) {
  const ally = [...team].sort((a, b) => a.progress!.hp - b.progress!.hp)[0]
  const h = ally.progress!,
    before = h.hp
  h.hp = Math.min(h.maxHp, h.hp + n)
  tell(
    '主持',
    ally.card!.name + ' 恢复 ' + (h.hp - before) + ' 点生命，现有 ' + h.hp + '/' + h.maxHp + '。',
  )
}
function check(g: Game, pc: Player, fx: Effect, bonus: number, tell: Narrate, digit: Digit) {
  if (!fx.skill) return
  const value = checkValue(pc.card!, g.cast, fx.skill, pc.progress?.growth)
  ensure(value > 0, '剧本中的技能未配置')
  const dice = roll(
    g.code + '-' + ++g.seq,
    fx.skill,
    value,
    fx.difficulty ?? '普通',
    Math.max(-2, Math.min(2, (fx.bonus ?? 0) + bonus)),
    digit,
  )
  tell(pc.card!.name, fx.skill + '检定', undefined, pc.seat, dice)
  if (dice.success) mark(pc, fx.skill)
  return dice
}
function applyLoot(g: Game, pc: Player, fx: Effect, tags: Set<string>, tell: Narrate) {
  const h = pc.progress!
  if (fx.flag) {
    tags.add(fx.flag)
    if (!g.flags.includes(fx.flag)) g.flags.push(fx.flag)
  }
  if (fx.grant) {
    h.items.push(fx.grant)
    tell('行囊', '获得「' + fx.grant + '」', pc.seat)
  }
  if (fx.growth && fx.skill) {
    const total = activeStats(pc.card!, g.cast, h.growth)[fx.skill]
    const gain = Math.max(0, Math.min(fx.growth, 90 - total))
    h.growth[fx.skill] = (h.growth[fx.skill] ?? 0) + gain
    if (gain) tell('成长', fx.skill + ' +' + gain + '，本局技能值 ' + (total + gain), pc.seat)
  }
}

// Commit all allied actions before the monster's telegraphed attack, even on simultaneous KOs.
export function adventureTurn(g: Game, p: Pack, tags: Set<string>, digit: Digit, tell: Narrate) {
  const n = p.nodes[g.node],
    b = g.battle
  const actions: Action[] = [...actors(g, p)].map((seat) => {
    const pc = g.players.find((u) => u.seat === seat)!
    const available = b && pc.personal ? [...techniques(pc), ...n.options] : n.options
    const { id, custom } = g.pending[seat]
    if (id === 'creative' && pc.plan?.skill && n.trial) {
      const t = n.trial
      return {
        pc,
        effect: {
          skill: pc.plan.skill,
          difficulty: t.difficulty,
          pass: t.pass,
          miss: t.miss,
          harm: t.harm,
        },
      }
    }
    const fx = available.find((o) => o.id === id)?.effect ?? {}
    return { pc, effect: custom ? { ...fx, skill: custom } : fx }
  })
  const plan = b && n.encounter ? attackPlan(g, n.encounter) : undefined
  let guard = 0,
    staggered = false,
    escaped = false,
    exposed = false
  for (const { pc, effect: f } of actions) {
    const h = pc.progress!
    if (b && (!b.hp || escaped) && pc.personal) break
    if (pc.personal && f.heal && g.players.every((u) => u.progress!.hp === u.progress!.maxHp)) {
      tell('主持', '无人需要救治，保留物品与真气。', pc.seat)
      continue
    }
    if (f.use) {
      const at = h.items.indexOf(f.use)
      ensure(at >= 0, '缺少此物品')
      if (
        (f.damage && !b?.hp) ||
        (f.heal && g.players.every((u) => u.progress!.hp === u.progress!.maxHp))
      ) {
        tell('主持', '没有适用目标，保留了这件物品。', pc.seat)
        continue
      }
      h.items.splice(at, 1)
    }
    if (f.damage && b?.hp === 0) continue
    if (f.qi) {
      ensure(pc.personal && pc.personal.qi >= f.qi, '真气不足')
      pc.personal.qi -= f.qi
    }
    const bonus = (b?.exposed && f.damage ? 1 : 0) + (f.benefit && h.items.includes(f.benefit) ? 1 : 0)
    const edge = (p.edition && pc.personal?.edge) || 0
    const result = check(g, pc, f, bonus + edge, tell, digit)
    if (result && p.edition === 2 && pc.personal) {
      pc.personal.edge = 0
      fieldResult(pc, result, (s) => tell('主持', s))
    }
    if (pc.personal) {
      const act = g.pending[pc.seat!]
      const fact = result && !result.success ? '未达成：' + (f.miss || act.label) : (f.pass ?? act.label)
      ;(pc.personal.deeds ??= []).push((g.flow?.scene ?? p.scene) + ' · ' + fact)
    }
    if (pc.personal && result) {
      tags.add((result.success ? 'pass:' : 'miss:') + g.pending[pc.seat!].id)
      if (n.actors === 'lead') {
        tags.add(result.success ? 'pass' : 'miss')
        tags.add(result.level)
      }
    }
    if (result && !result.success) {
      if (f.miss) tell('主持', f.miss)
      if (f.harm || result.level === 'fumble') {
        const before = h.hp
        h.hp = Math.max(b ? 0 : 1, h.hp - (f.harm || 1))
        tell('主持', pc.card!.name + ' 受伤，失去 ' + (before - h.hp) + ' 点生命。')
      }
      continue
    }
    if (f.pass) tell('主持', f.pass)
    if (f.learn && pc.personal) {
      if (learn(pc, f.learn)) {
        const move = manualMoves(pc).find((m) => m.label === f.learn)!
        tell('习武', '习得「' + f.learn + '」 · ' + move.hint + '。进入战斗即可使用。', pc.seat)
        remember(pc, '习得' + f.learn)
      } else tell('习武', '已经掌握「' + f.learn + '」，重温旧招。', pc.seat)
    }
    remember(pc, f.memory)
    if (f.strand && pc.personal) pc.personal.lost = true
    if (f.death && pc.personal) pc.personal.death = true
    if (f.recover && pc.personal) pc.personal.qi = Math.min(pc.personal.maxQi, pc.personal.qi + f.recover)
    if (f.repel && b) {
      staggered = true
      escaped = !!n.encounter?.escape
      tell('主持', escaped ? '你推开拦路者，众人趁空隙穿过。' : '它被震退，没能使出这次攻击。')
    }
    applyLoot(g, pc, f, tags, tell)
    if (f.heal) restore(g.players, f.heal, tell)
    if (f.guard) guard = Math.max(guard, f.guard)
    if (f.expose) exposed = true
    if (b && f.damage) {
      const plus = { hard: 1, extreme: 2, crit: 3, regular: 0, fail: 0, fumble: 0 }[
        result?.level ?? 'regular'
      ]
      const hit = Math.min(b.hp, f.damage + plus)
      b.hp -= hit
      tell(
        '主持',
        pc.card!.name + ' 对' + b.name + '造成 ' + hit + ' 点伤害。敌人剩余 ' + b.hp + '/' + b.maxHp + '。',
      )
    }
  }
  if (!b || !plan || !n.encounter) return
  if (escaped) {
    tags.add('escaped')
    delete g.battle
    for (const u of g.players) u.progress!.hp = Math.max(1, u.progress!.hp)
    return
  }
  if (b.hp === 0) {
    tags.add('won')
    tell('主持', b.name + '倒下了。队伍整理装备，扶起倒下的同伴。')
    for (const pc of g.players) pc.progress!.hp = Math.max(1, pc.progress!.hp)
    delete g.battle
    return
  }
  for (const target of staggered ? [] : plan.targets) {
    const h = target.progress!
    if (!h.hp) continue
    const dodge = check(g, target, { skill: '闪避' }, guard ? 1 : 0, tell, digit)
    const damage = dodge?.success ? 0 : Math.max(0, plan.action.damage - guard)
    h.hp = Math.max(0, h.hp - damage)
    tell(
      '主持',
      b.name +
        '使出「' +
        plan.action.text +
        '」。' +
        target.card!.name +
        (damage ? ' 失去 ' + damage + ' 点生命。' : ' 避开了伤害。') +
        (h.hp === 0 ? '已倒下，等待同伴救治。' : ''),
    )
  }
  if (!conscious(g).length) {
    g.phase = 'end'
    g.ending = '灯火熄灭'
    g.summary = '最后一名守夜人也倒下了。雾潮越过堤岸，港口陷入寂静。'
    if (g.cast === 'jianghu') {
      g.ending = '城中失散'
      g.summary = '最后一盏灯熄灭了。队伍未能突围，去向不明。'
      g.stranded = true
    }
    tell('主持', g.summary)
    g.pending = {}
    delete g.battle
    return
  }
  b.round++
  b.exposed = exposed
  b.intent = attackPlan(g, n.encounter).description + (exposed ? ' · 我方攻击有奖励骰' : '')
}
