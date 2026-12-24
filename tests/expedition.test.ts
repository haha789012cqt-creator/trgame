import { test } from 'node:test'
import assert from 'node:assert/strict'
import { open, view, command } from '../packages/game-core/src/game.js'
import { packSchema } from '../packages/game-core/src/pack.js'
import { heroRules } from '../packages/game-core/src/wuxia.js'
import { leavingHero } from '../packages/game-core/src/journey.js'
import type { Hero } from '../packages/contracts/src/index.js'
const card = heroRules.templates[0]
function setup(hero?: Hero) {
  const p = packSchema.parse({
    story: 'cliff',
    edition: 2,
    cast: 'jianghu',
    title: '试武',
    scene: '崖口',
    opening: [],
    truth: '',
    total: 10,
    atlas: ['崖口', '东', '西', '暗室'].map((name) => ({
      name,
      description: '路口的石头',
      terms: [],
      region: '山上',
    })),
    nodes: {
      start: {
        scene: '崖口',
        actors: 'lead',
        prompt: '去哪里',
        options: [
          { id: 'trace', label: '拓印', effect: { learn: '透石劲' } },
          { id: 'west', label: '向西' },
        ],
        steps: [{ when: 'act:trace', next: 'east' }, { next: 'west' }],
      },
      east: {
        scene: '东',
        actors: 'lead',
        prompt: '歇脚',
        options: [{ id: 'rest', label: '休息' }],
        steps: [{ camp: { hp: 4, qi: 2 }, next: 'start' }],
      },
      west: {
        scene: '西',
        actors: 'ABCD',
        cost: 1,
        prompt: '比武',
        encounter: {
          name: '石狮',
          hp: 4,
          extra: 1,
          moves: [{ text: '扑', damage: 3 }],
          foes: [{ name: '石狮', attack: 55, dodge: 10, armor: 2, hp: 4, dex: 20 }],
        },
        options: [{ id: 'breathe', label: '调息', effect: { guard: 1, recover: 2 } }],
        steps: [{ end: '风清', exit: 'escaped' }],
      },
    },
  })
  const g = open(p, 'ABCDEF', 'a', '演练')
  const get = () => view(g, p, 'a', false)
  const move = (choice: string, nums: number[] = []) =>
    command(g, p, 'a', { type: 'submit', choice, round: g.round }, () => nums.shift() ?? 6)
  command(g, p, 'a', { type: 'ready', seat: 'A', card }, () => 1)
  g.players[0].hero = hero ?? {
    card,
    id: 'sample',
    revision: 1,
    items: [],
    growth: {},
    lost: false,
    tales: [],
  }
  command(g, p, 'a', { type: 'start' }, () => 1)
  return { g, p, get, move, u: g.players[0] }
}
test('a circuit keeps both real connections, not a shortcut through fog or two disconnected wings', () => {
  const { move, get, u, g, p } = setup()
  move('trace')
  u.progress!.hp = 2
  u.personal!.qi = 1
  move('rest')
  assert.equal(get().hp, 6)
  assert.equal(get().journey!.qi, 3)
  move('west')
  const map = get().journey!.atlas!
  assert.deepEqual(map.find((x) => x.name === '崖口')?.links, ['东', '西'])
  assert.deepEqual(map.find((x) => x.name === '西')?.links, ['崖口'])
  assert.equal(map.find((x) => x.name === '西')?.region, '山上')
  assert.ok(!map.some((x) => x.name === '暗室'))
  assert.ok(!view(g, p, 'visitor', false).journey?.atlas)
})
test('a learned technique is personal and persistent, costs qi, pierces armor and cannot be forged', () => {
  const other = setup()
  other.move('west')
  assert.throws(() => other.move('artPierce'))
  const { move, u, p, g, get } = setup()
  move('trace')
  move('rest')
  move('trace')
  move('rest')
  move('west')
  assert.equal(get().choices.filter((c) => c.id === 'artPierce').length, 1)
  const qi = get().journey!.qi!
  move('artPierce', [1, 4, 9, 9, 5])
  assert.equal(get().feed.find((l) => l.damage)?.damage?.armor, 0)
  assert.equal(get().journey!.qi, qi - 1)
  assert.equal(g.phase, 'end')
  const h = leavingHero(u, p, g, 'test')
  assert.deepEqual(h.life?.at(-1)?.learned, ['透石劲'])
  const next = setup({
    ...h,
    lost: false,
    fate: 'escaped',
    life: h.life!.map((e) => ({ ...e, pending: false, fate: 'escaped' })),
  })
  next.move('west')
  assert.ok(next.get().choices.some((x) => x.id === 'artPierce'))
  assert.ok(next.get().journey!.moves.some((x) => x.includes('透石劲')))
})
test('battle breathing is capped, and a carried lifesaving treasure breaks only on a lethal hit', () => {
  const { move, u, get } = setup()
  move('west')
  u.personal!.qi = 0
  u.progress!.items.push('护心玉')
  u.progress!.hp = 1
  move('breathe', [0, 2, 8, 8, 8, 5])
  assert.equal(get().journey!.qi, 2)
  assert.equal(get().hp, 1)
  assert.ok(!get().inventory!.includes('护心玉'))
  move('breathe', [0, 2, 8, 8, 8, 5])
  assert.equal(get().phase, 'end')
})
test('a telegraphed heavy attack can be disarmed by guarding, with one lifesaving charm per expedition', () => {
  const setupCharge = (guard: boolean) => {
    const { g, p, move, u, get } = setup()
    p.nodes.west.encounter!.moves[0].heavy = true
    u.progress!.items.push('护心玉', '护心玉')
    move('west')
    assert.match(get().battle!.intent, /蓄力/)
    u.progress!.hp = 1
    move(guard ? 'breathe' : 'strike', guard ? [0, 2, 8, 8, 8, 5] : [8, 8, 8, 8, 0, 2, 2, 8, 8, 5])
    const r = get().feed.find((x) => x.who === '石狮' && x.roll?.what === '扑')
    assert.equal(r?.roll?.bonus, guard ? 0 : 1)
    assert.equal(get().feed.find((x) => x.who === '石狮' && x.damage)?.damage?.modifier, guard ? 1 : 3)
    assert.deepEqual(get().inventory, ['护心玉'])
    move('breathe', [0, 2, 8, 8, 8, 5])
    assert.equal(g.phase, 'end')
    assert.deepEqual(get().inventory, ['护心玉'])
  }
  setupCharge(true)
  setupCharge(false)
})
test('marks are recorded once per party only when earned, and a broken charm is visible to its owner', () => {
  const { move, get, p, g, u } = setup()
  p.nodes.east.steps[0].seal = '石印'
  assert.equal(get().journey?.seals?.length ?? 0, 0)
  move('trace')
  move('rest')
  move('trace')
  move('rest')
  assert.deepEqual(get().journey!.seals, ['石印'])
  assert.equal(view(g, p, 'observer', false).journey?.seals, undefined)
  u.progress!.items.push('护心玉')
  move('west')
  assert.equal(get().journey!.ward, 'ready')
  u.progress!.hp = 1
  move('breathe', [0, 2, 8, 8, 8, 5])
  assert.equal(get().journey!.ward, 'spent')
  assert.equal(view(g, p, 'observer', false).journey?.ward, undefined)
})
test('a region enters the travelled circuit on first visit, not when heard about', () => {
  const { move, get, g } = setup()
  g.feed.push({ id: String(++g.seq), who: '主持', text: '去西方' })
  const p = setup().p
  p.atlas!.find((a) => a.name === '西')!.terms = ['西方']
  assert.equal(view(g, p, 'a', false).journey!.atlas![1].status, 'heard')
  move('trace')
  move('rest')
  move('west')
  assert.deepEqual(
    view(g, p, 'a', false).journey!.atlas!.map((l) => l.name),
    ['崖口', '东', '西'],
  )
  assert.equal(get().journey!.atlas!.length, 3)
})
test('expedition questions do not summon a different story or spend an unlearned technique', async () => {
  const { decide } = await import('../apps/server/src/gm.js')
  const { consult } = await import('../apps/server/src/consult.js')
  const { move, get, p, u } = setup()
  u.progress!.items.push('水袋')
  assert.doesNotMatch(await consult(get(), '水袋怎么用', [], []), /小舟/)
  const scene = {
    adventure: true,
    story: 'cliff',
    seat: 'A',
    facts: [],
    scene: '山口',
    prompt: '出招',
    continuous: { mode: 'decision' as const, topics: [] },
  }
  const bad = async () => '{"choice":"strike"}'
  await assert.rejects(
    () => decide('我使出叩天门', [{ id: 'strike', label: '格斗' }], bad, scene),
    /用不了/,
  )
  const invented = async () => '{"answer":"你有九枚印，也能使用护心玉。"}'
  assert.match(await consult(get(), '我们取得了几枚印？', [], [], invented), /尚未取得/)
  p.nodes.east.steps[0].seal = '石印'
  move('trace')
  move('rest')
  assert.match(await consult(get(), '我拿了几枚印？', [], [], invented), /1 枚印/)
  assert.match(await consult(get(), '护心玉还在吗？', [], [], invented), /没有护心玉/)
})
