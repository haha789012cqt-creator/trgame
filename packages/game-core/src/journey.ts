import { manualMoves } from './manuals.js'
import { journal } from './field.js'
import type { Hero, Journey, Fate, Form } from '../../contracts/src/index.js'
import { heroRules, startingItems } from './wuxia.js'
import type { Player, Game } from './game.js'
import type { Option, Pack } from './pack.js'
import { activeStats } from './cards.js'
import type { Progress } from './adventure.js'
import { ensure } from './error.js'

export type Personal = {
  saved?: boolean
  learned?: Form[]
  qi: number
  maxQi: number
  memories: string[]
  deeds?: string[]
  marks: string[]
  gains: Record<string, number>
  outcome?: string
  lost?: boolean
  edge?: number
  death?: boolean
  fate?: Fate
}
export function equip(u: Player, progress: Progress) {
  const maxQi = Math.floor(u.card!.attr[8] / 10)
  u.progress = {
    ...progress,
    items: [...(u.hero?.items ?? startingItems(u.card!))],
    growth: { ...u.hero?.growth },
  }
  u.personal = { qi: maxQi, maxQi, memories: [], marks: [], gains: {} }
}
export function remember(u: Player, memory?: string) {
  if (memory && u.personal && !u.personal.memories.includes(memory)) u.personal.memories.push(memory)
}
export function mark(u: Player, skill: string) {
  if (
    u.personal &&
    !u.card?.custom?.some((c) => c.kind === 'attribute' && c.name === skill) &&
    !heroRules.attributes.includes(skill) &&
    !u.personal.marks.includes(skill)
  )
    u.personal.marks.push(skill)
}
export function settleHeroes(g: Game, digit: () => number) {
  if (g.cast !== 'jianghu' || g.phase !== 'end') return
  for (const u of g.players) {
    const a = u.personal!,
      h = u.progress!
    if (a.outcome) continue
    const dead = !!g.fatalities || !!a.death
    const lost = dead || !g.escaped || !h.hp || !!g.stranded || !!a.lost
    a.fate = dead ? 'dead' : lost ? 'stranded' : 'pending'
    a.lost = lost
    const stats = activeStats(u.card!, g.cast, h.growth)
    const lessons: string[] = []
    if (!lost)
      for (const k of a.marks) {
        const roll = digit() * 10 + digit() || 100
        const gain = roll > stats[k] ? Math.min(99 - stats[k], digit() + 1) : 0
        if (gain) {
          h.growth[k] = (h.growth[k] ?? 0) + gain
          a.gains[k] = gain
        }
        lessons.push(k + ' ' + roll + ' / ' + stats[k] + (gain ? '，增长 ' + gain : '，未增长'))
      }
    a.outcome = [
      dead
        ? '已经身故，生平留存。'
        : lost
          ? '困在' + (g.story === 'city' || g.story === 'city2' ? '城中' : '险境中') + '，暂不可再出发。'
          : '平安活到结尾，等待主持确认是否脱身。',
      a.memories.length ? '还记得' + a.memories.join('，') + '。' : '',
      lessons.length ? '团后研习（骰点 / 原值）' + lessons.join('、') + '。' : '',
    ].join('')
  }
}
export function leavingHero(u: Player, p: Pack, g: Game, date: string): Hero {
  const a = u.personal!,
    h = u.progress!,
    prev = u.hero!
  ensure(a.outcome, '尚未完成本局裁定')
  return {
    ...prev,
    busyCode: undefined,
    revision: prev.revision + 1,
    lost: true,
    fate: a.fate,
    life: [
      ...(prev.life ?? []),
      {
        title: p.title,
        learned: a.learned,
        code: g.code,
        ending: g.ending!,
        date,
        fate: a.fate!,
        reason: a.outcome,
        text: '',
        pending: true,
      },
    ],
    items: h.items,
    growth: h.growth,
    tales: [...prev.tales, p.title + ' · ' + g.ending + '。' + a.outcome],
  }
}
export function journey(g: Game, p: Pack, u: Player): Journey | undefined {
  if (g.cast !== 'jianghu') return
  const n = p.nodes[g.node],
    a = u.personal
  return {
    ...journal(g, p, u),
    seals: u.seat ? g.seals : undefined,
    ward: a?.saved ? 'spent' : u.progress?.items.includes('护心玉') ? 'ready' : undefined,
    heroId: u.hero?.id,
    admission: u.admission,
    boost: (a?.edge ?? 0) > 0,
    pendingTarget: g.pending[u.seat ?? '']?.target,
    defense: g.pending[u.seat ?? '']?.defense,
    fate: a?.fate ?? (u.hero ? 'active' : undefined),
    qi: a?.qi,
    maxQi: a?.maxQi,
    chapter: n.chapter ?? '',
    goal: g.phase === 'end' ? '此行已结' : n.goal || n.prompt || '设法安全脱身。',
    moves: [
      ...(u.card?.trained ?? []).map((k) => k + ' · ' + heroRules.disciplines[k]),
      ...(p.edition ? manualMoves(u).map((m) => m.label + ' · ' + m.hint) : []),
    ],
    memories: [...(u.hero?.tales.slice(-2) ?? []), ...(a?.memories ?? [])],
    outcome: a?.outcome,
    gains: a?.gains,
  }
}
export function techniques(u: Player): Option[] {
  const a = u.personal
  if (!a || !u.progress || !u.card) return []
  const stats = activeStats(u.card, 'jianghu', u.progress.growth)
  const moves: Option[] = [
    {
      id: 'strike',
      label: '近身格斗',
      terms: ['格斗', '出拳', '击打', '踢开'],
      effect: { skill: '格斗', damage: 2 },
    },
    {
      id: 'fist',
      label: '罗汉拳 · 直拳',
      terms: ['直拳', '罗汉拳'],
      effect: { skill: '罗汉拳', damage: 3 },
    },
    {
      id: 'push',
      label: '推山式',
      hint: '2 真气 · 推开拦路者，强敌本轮停手',
      terms: ['推山式', '推开行尸'],
      effect: { skill: '罗汉拳', qi: 2, repel: true },
    },
    {
      id: 'sword',
      label: '拔剑斜劈',
      terms: ['挥剑', '拔剑', '刺剑', '剑法'],
      effect: { skill: '剑法', damage: 3 },
    },
    {
      id: 'wind',
      label: '回风剑',
      hint: '1 真气 · 令敌人露出破绽',
      terms: ['回风剑'],
      effect: { skill: '剑法', damage: 4, qi: 1, expose: true },
    },
    {
      id: 'blade',
      label: '横刀斩',
      terms: ['挥刀', '砍', '横刀', '拔刀'],
      effect: { skill: '刀法', damage: 3 },
    },
    {
      id: 'chop',
      label: '断浪刀',
      hint: '2 真气 · 重击',
      terms: ['断浪刀'],
      effect: { skill: '刀法', damage: 6, qi: 2 },
    },
    {
      id: 'flight',
      label: '踏石步',
      hint: '1 真气 · 引开敌人，掩护全队',
      terms: ['轻功', '踏石步'],
      effect: { skill: '轻功', guard: 3, qi: 1, expose: true },
    },
    {
      id: 'stone',
      label: '飞蝗石',
      terms: ['飞蝗石', '暗器'],
      effect: { skill: '暗器', damage: 2, expose: true },
    },
    {
      id: 'restore',
      label: '行气疗伤',
      hint: '2 真气 · 回春 5 点',
      terms: ['内功', '行气疗伤'],
      effect: { skill: '内功', qi: 2, heal: 5 },
    },
    {
      id: 'medicine',
      label: '敷金疮药',
      hint: '消耗一份，恢复 6 点生命',
      terms: ['金疮药'],
      effect: { use: '金疮药', heal: 6 },
    },
    {
      id: 'dart',
      label: '掷飞镖',
      hint: '消耗一枚，造成 5 点伤害',
      terms: ['飞镖'],
      effect: { use: '飞镖', damage: 5 },
    },
  ]
  return moves.filter(
    ({ id, effect: f }) =>
      (!f?.skill || stats[f.skill] > 0) &&
      (id !== 'push' || stats.罗汉拳 >= 50) &&
      (!f?.qi || a.qi >= f.qi) &&
      (!f?.use || u.progress!.items.includes(f.use)),
  )
}

// Strict declaration grammar. A model cannot transfer a player's equipment by choosing an ID.
export function handover(g: Game, seat: string, text: string) {
  if (g.cast !== 'jianghu' || g.battle || g.phase !== 'play') return
  const match =
    /^(?:我)?(?:把|将)(?:我的|随身的)?(?:一[个只枚份根瓶])?([\p{L}]{1,16}?)(?:递给|交给|送给|转交给)([\p{L}\p{N} ·•_-]{1,16})[。！!]?$/u.exec(
      text.trim(),
    )
  if (!match) return
  const [, item, name] = match
  const others = g.players.filter((u) => u.seat !== seat && u.card?.name === name)
  if (!others.length) return
  ensure(others.length === 1, '同行者重名，暂不能确定交给谁。', 422)
  const giver = g.players.find((u) => u.seat === seat)
  ensure(giver && giver.progress?.items.includes(item), '你没有这件物品，不能转交。', 422)
  ensure(!g.pending[seat] && others[0].progress?.hp, '当前不能转交，请等对方可以接手。', 409)
  return { giver, recipient: others[0], item }
}
