import test from 'node:test'
import assert from 'node:assert/strict'
import { packSchema } from '../packages/game-core/src/pack.js'
import { open, join, command, view } from '../packages/game-core/src/game.js'
import { seats, skills, validate } from '../packages/game-core/src/cards.js'

const adventure = () =>
  packSchema.parse({
    story: 'hunt',
    cast: 'watch',
    title: '训练场',
    total: 20,
    opening: ['出发'],
    scene: '码头',
    truth: '谜底',
    nodes: {
      start: {
        actors: 'ABCD',
        cost: 1,
        prompt: '准备',
        options: [
          {
            id: 'search',
            label: '搜寻',
            effect: { skill: '侦查', grant: '焰筒', growth: 5, flag: 'alarm' },
          },
          { id: 'supply', label: '补给', effect: { grant: '急救包' } },
        ],
        steps: [{ when: 'alarm', say: '警钟亮起' }, { next: 'fight' }],
      },
      fight: {
        actors: 'ABCD',
        cost: 1,
        prompt: '出战',
        encounter: { name: '雾怪', hp: 5, extra: 4, moves: [{ text: '扑击', damage: 4, all: false }] },
        options: [
          { id: 'fire', label: '点火', effect: { use: '焰筒', damage: 5 } },
          { id: 'attack', label: '冲锋', effect: { skill: '格斗', damage: 3 } },
          { id: 'aid', label: '救治', effect: { use: '急救包', heal: 5 } },
          { id: 'guard', label: '防护', effect: { guard: 3 } },
          { id: 'wait', label: '等待' },
        ],
        steps: [{ when: 'won', end: '守住了', say: '胜利' }],
      },
    },
  })
function begin(count: number) {
  const p = adventure()
  const team = seats('watch').slice(-count)
  const g = open(p, 'ABCDEF', team[0].id, '房主')
  for (const s of team) {
    if (s !== team[0]) join(g, s.id, s.id)
    command(g, p, s.id, { type: 'ready', seat: s.id, card: s.card }, () => 0)
  }
  const me = team[0].id
  command(g, p, me, { type: 'start' }, () => 0)
  const see = (id = me) => view(g, p, id, false)
  const move = (id: string, choice: string, d = 0) =>
    command(g, p, id, { type: 'submit', choice, round: g.round }, () => d)
  return { g, p, me, team, move, see }
}
test('all four seats validate, numbers never change on presets', () => {
  const cs = seats('watch')
  assert.equal(cs.length, 4)
  for (const c of cs) assert.equal(validate('watch', c.id, c.card).name, c.card.name)
})
for (const n of [1, 2, 3, 4])
  test('adapts the fight and clock to ' + n + ' active players', () => {
    const { g, team, move, see, me } = begin(n)
    assert.equal(see().minPlayers, 1)
    assert.equal(see().requiredCount, n)
    const skill = see().skills!.侦查
    for (const m of team) move(m.id, 'search', 1)
    assert.match(
      see()
        .feed.map((l) => l.text)
        .join(''),
      /警钟/,
    )
    assert.equal(see().battle?.maxHp, 5 + 4 * (n - 1))
    assert.deepEqual(see().inventory, ['焰筒'])
    assert.equal(see().skills!.侦查, skill + 5)
    assert.equal(skills(team[0].card).侦查, skill)
    const publicView = see('观众')
    assert.equal(publicView.battle?.hp, 5 + 4 * (n - 1))
    assert.ok(!publicView.inventory?.length && !publicView.growth)
    assert.throws(() => move('观众', 'attack'))
    for (const m of team) move(m.id, 'fire')
    assert.equal(g.elapsed, 2)
    assert.equal(g.ending, '守住了')
    assert.equal(see(me).inventory!.length, 0)
    assert.equal(see().battle, undefined)
  })
test('failed check grants no item, unavailable item cannot be spent; defeat stops the clock', () => {
  const { g, move, see, me } = begin(1)
  move(me, 'search', 9)
  assert.ok(!see().choices.some((x) => x.id === 'fire'))
  assert.throws(() => move(me, 'fire'))
  assert.equal(g.elapsed, 1)
  for (let i = 0; i < 5 && g.phase === 'play'; i++) move(me, 'wait', 9)
  assert.equal(g.phase, 'end')
  assert.equal(see().hp, 0)
  assert.equal(see().canAct, false)
})
test('each team member can use only their own item and revive an ally', () => {
  const { move, see, team } = begin(2)
  const [x, y] = team.map((c) => c.id)
  move(x, 'search', 2)
  move(y, 'supply', 2)
  assert.throws(() => move(x, 'aid'))
  const full = see(x).hp!
  move(x, 'wait', 9)
  move(y, 'wait', 9)
  assert.equal(see(x).hp, full - 4)
  move(x, 'guard', 9)
  move(y, 'aid', 9)
  assert.equal(see(x).hp, full)
  assert.equal(see(y).inventory!.length, 0)
})
test('knockout removes a seat from the next round; healing puts them back the round after', () => {
  const { g, move, see, team } = begin(2)
  const [x, y] = team.map((c) => c.id)
  move(x, 'search', 2)
  move(y, 'supply', 2)
  g.players[0].progress!.hp = 2
  move(x, 'wait', 9)
  move(y, 'wait', 9)
  assert.equal(see(x).canAct, false)
  assert.equal(see(y).requiredCount, 1)
  assert.throws(() => move(x, 'attack'))
  move(y, 'aid', 1)
  assert.equal(see(x).hp, 5)
  assert.equal(see(x).canAct, true)
  assert.equal(see(x).requiredCount, 2)
})
test('the party cannot start with a present member still choosing a card', () => {
  const p = adventure(),
    g = open(p, 'ABCDED', 'A', 'A')
  join(g, 'B', 'B')
  command(g, p, 'A', { type: 'ready', seat: 'A', card: seats('watch')[0].card }, () => 0)
  assert.throws(() => command(g, p, 'A', { type: 'start' }, () => 0))
})
