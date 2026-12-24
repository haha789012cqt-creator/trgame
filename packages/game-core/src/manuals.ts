import type { Player } from './game.js'
import type { Option } from './pack.js'
import type { Form } from '../../contracts/src/index.js'

const forms: Record<Form, { id: string; hint: string; effect: NonNullable<Option['effect']> }> = {
  透石劲: {
    id: 'artPierce',
    hint: '力量 · 1 真气 · 无视护甲',
    effect: { skill: '力量', qi: 1, damage: 4 },
  },
  掠影步: {
    id: 'artSlip',
    hint: '敏捷 · 1 真气 · 抢先轻击并掩护全队',
    effect: { skill: '敏捷', qi: 1, damage: 2, guard: 2 },
  },
  回澜掌: {
    id: 'artTide',
    hint: '内力 · 掌击命中后回 1 真气',
    effect: { skill: '内力', damage: 2, recover: 1 },
  },
  七曜指: {
    id: 'artStar',
    hint: '智力 · 2 真气 · 重击并令敌人下轮露出破绽',
    effect: { skill: '智力', damage: 6, qi: 2, expose: true },
  },
  坐忘经: {
    id: 'artMend',
    hint: '意志 · 1 真气 · 为伤势最重者疗伤 4 点',
    effect: { skill: '意志', qi: 1, heal: 4 },
  },
  叩天门: { id: 'artSky', hint: '内力 · 3 真气 · 破甲重击', effect: { skill: '内力', qi: 3, damage: 8 } },
}
export function learned(pc: Player) {
  return new Set([
    ...(pc.hero?.life ?? []).flatMap((e) => (e.fate === 'escaped' && !e.pending ? (e.learned ?? []) : [])),
    ...(pc.personal?.learned ?? []),
  ])
}
export function manualMoves(pc: Player): Option[] {
  return Array.from(learned(pc), (name) => ({ ...forms[name], label: name, terms: [name] }))
}
export function learn(pc: Player, name: Form) {
  if (!pc.personal || learned(pc).has(name)) return false
  ;(pc.personal.learned ??= []).push(name)
  return true
}
