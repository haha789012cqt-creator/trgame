import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { command, open, view, join, advance } from '../packages/game-core/src/game.js'
import { packSchema } from '../packages/game-core/src/pack.js'
import { heroRules } from '../packages/game-core/src/cards.js'
function setup(n = 1) {
  const file = 'scenarios/demo/city.json'
  assert.ok(existsSync(file))
  const p = packSchema.parse(JSON.parse(readFileSync(file, 'utf8')))
  // Legacy encounters in existing snapshots retain their original settlement rules.
  delete p.edition
  const g = open(p, 'ABCDEF', 'A', '甲')
  const go = (seat: string, type: string, choice?: string, digit = 1) =>
    command(g, p, seat, { type, choice, round: g.round, seat, card: heroRules.templates[0] }, () => digit)
  for (const m of 'ABCD'.slice(0, n)) {
    if (m !== 'A') join(g, m, m)
    go(m, 'ready')
  }
  go('A', 'start')
  const read = (id = 'A') => view(g, p, id, false)
  return { p, g, go, read }
}
test('a narrative decision can lead into combat and back to an unskippable choice', () => {
  const { p, g, go, read } = setup()
  assert.equal(read().journey?.qi, 6)
  go('A', 'submit', 'fight')
  assert.ok(read().battle)
  assert.ok(!read('X').journey?.heroId && !read('X').inventory)
  const hp = read().hp
  go('A', 'submit', 'push')
  assert.equal(read().journey?.qi, 4)
  assert.equal(read().hp, hp)
  assert.ok(!read().battle)
  assert.equal(read().flow.mode, 'reading')
  for (let i = 1; i < 10; i++) advance(g, p, () => 1, i * 10000)
  assert.ok(read().canAct)
  assert.equal(read().phase, 'play')
  go('A', 'submit', 'out')
  assert.equal(g.phase, 'end')
  assert.ok(read().journey?.outcome)
  assert.ok(!read('X').journey?.outcome)
})
test('multi-party actions settle once, failed push costs qi, exhausted skill is unavailable', () => {
  const { g, go, read } = setup(3)
  assert.equal(read().requiredCount, 1)
  go('A', 'submit', 'fight')
  assert.equal(read().requiredCount, 3)
  go('A', 'submit', 'push', 9)
  assert.equal(read().journey?.qi, 6)
  go('A', 'withdraw')
  for (let i = 0; i < 3; i++) for (const m of 'ABC') go(m, 'submit', 'push', 9)
  assert.equal(read().journey?.qi, 0)
  assert.ok(!read().choices.some((c) => c.id === 'push'))
  assert.throws(() => go('A', 'submit', 'push'))
  assert.ok(g.phase === 'play')
})

test('each player keeps a separate fate, tired party members cannot spend other people’s gear', () => {
  const { g, p, read, go } = setup(2)
  const n = p.nodes.start
  n.actors = 'ABCD'
  delete g.flow!.lead
  n.options.push({ id: 'stay', label: '留在城中', effect: { strand: true } })
  go('A', 'submit', 'cross')
  go('B', 'submit', 'stay')
  assert.equal(g.phase, 'end')
  assert.match(read('A').journey!.outcome!, /平安/)
  assert.match(read('B').journey!.outcome!, /困在/)
  assert.ok(!JSON.stringify(read('A')).includes('暂不可再出发'))
})

test('a new martial hero rolls physical attributes without turning them into trained skills', () => {
  const { g, p, go, read } = setup()
  p.nodes.start.options[0].effect = { skill: '力量', pass: '移开障碍' }
  assert.ok(read().choices.some((o) => o.id === 'cross'))
  go('A', 'submit', 'cross')
  assert.equal(g.feed.find((l) => l.roll)?.roll?.skill, 65)
  assert.ok(!g.players[0].personal?.marks.includes('力量'))
})
test('an explicit handover moves exactly one item and does not charge or replace the waiting actor', () => {
  const { g, p, read } = setup(2)
  g.players[1].card!.name = '巫青'
  const c = { type: 'submit', text: '我把水袋递给巫青', round: g.round }
  command(g, p, 'A', c, () => 1)
  assert.equal(read('B').inventory!.filter((x) => x === '水袋').length, 2)
  assert.ok(!read('A').inventory!.includes('水袋'))
  assert.match(read('B').journey!.memories.join(''), /水袋/)
  assert.equal(g.round, 1)
  assert.throws(() => command(g, p, 'A', c, () => 1))
  assert.ok(!JSON.stringify(read('X')).includes('见闻与交情'))
})
