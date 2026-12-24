import { test } from 'node:test'
import assert from 'node:assert/strict'
import { open, view, command } from '../packages/game-core/src/game.js'
import { packSchema } from '../packages/game-core/src/pack.js'
import { heroRules } from '../packages/game-core/src/wuxia.js'
const foe = { name: '木人', hp: 12, attack: 50, dodge: 30, dex: 30, armor: 0 }
function duel(overrides = {}, count = 1) {
  const book = {
    story: 'yard',
    cast: 'jianghu',
    edition: 2,
    total: 10,
    title: '演练',
    scene: '演武场',
    truth: '',
    opening: [],
    nodes: {
      start: {
        actors: 'ABCD',
        cost: 1,
        prompt: '出招',
        encounter: {
          name: '试练',
          hp: 10,
          extra: 1,
          moves: [{ text: '冲撞', damage: 2 }],
          foes: Array.from({ length: count }, () => ({ ...foe, ...overrides })),
        },
        options: [{ id: 'guard', label: '格挡', effect: { guard: 2 } }],
        steps: [{ end: '过关', exit: 'escaped' }],
      },
    },
  }
  const result = packSchema.safeParse(book)
  assert.ok(result.success, '第二版应支持具备攻防与护甲的敌人')
  const p = result.data,
    g = open(p, 'ABCDEF', 'a', '甲')
  const play = (type: string, fields = {}, numbers: number[] = []) =>
    command(g, p, 'a', { type, round: g.round, ...fields }, () => numbers.shift() ?? 7)
  play('ready', { seat: 'A', card: heroRules.templates[2] })
  play('start', {}, [1, 1, 1])
  const get = () => view(g, p, 'a', false)
  return { get, play, g }
}
test('each side rolls, dodge wins ties, real damage includes armor and is replayable', () => {
  const { get, play } = duel({ armor: 1 })
  play('submit', { choice: 'strike' }, [0, 4, 0, 2, 0, 4, 0, 4])
  assert.equal(get().battle!.hp, 12)
  assert.equal(get().hp, get().maxHp)
  assert.equal(get().feed.filter((x) => x.roll).length, 4)
  play('submit', { choice: 'blade' }, [1, 4, 0, 7, 3, 8, 8])
  const d = get().feed.find((l) => l.damage)?.damage
  assert.ok(d)
  assert.match(d.formula, /1D6/)
  assert.equal(d.armor, 1)
  assert.equal(d.loss, d.total - 1)
  assert.equal(get().battle!.hp, 12 - d.loss)
  assert.deepEqual(get().feed.find((l) => l.damage)?.damage, d)
})
test('opponent initiative, target selection, counter tie, no attacks without a weapon', () => {
  const { get, play, g } = duel({ dex: 90 }, 2)
  const list = get().battle!.foes!
  assert.equal(list.length, 2)
  assert.throws(() => play('submit', { choice: 'blade', target: 'unknown' }))
  play(
    'submit',
    { choice: 'blade', defense: 'counter', target: list[1].id },
    [0, 4, 0, 4, 1, 9, 8, 2, 3, 0, 7, 3],
  )
  const dice = get().feed.filter((x) => x.roll)
  assert.match(dice[0].who, /木人/)
  assert.ok(get().hp! < get().maxHp!)
  g.players[0].progress!.items = []
  assert.ok(!get().choices.some((c) => ['blade', 'chop'].includes(c.id)))
})
test('successful counter can stop an enemy before its next strike; defeated characters require explicit death', () => {
  const { play, get, g } = duel({ dex: 90, hp: 1 })
  play('submit', { choice: 'guard', defense: 'counter' }, [1, 4, 1, 0, 1])
  assert.equal(g.phase, 'end')
  assert.equal(get().hp, get().maxHp)
  assert.ok(get().feed.some((l) => l.damage && l.mine))
})
test('unarmed ordinary and hard damage have separate formulas, critical dodge grants a real opening', () => {
  const regular = duel(),
    hard = duel()
  regular.play('submit', { choice: 'strike' }, [0, 4, 0, 7, 1, 0, 4, 1, 0])
  hard.play('submit', { choice: 'strike' }, [0, 2, 0, 7, 1, 0, 4, 1, 0])
  assert.match(regular.get().feed.find((x) => x.damage)!.damage!.formula, /1D3/)
  assert.match(hard.get().feed.find((x) => x.damage)!.damage!.formula, /1D4/)
  assert.equal(hard.get().journey?.boost, true)
})

test('a trained alternative for dodging can be used in defence without stacking both chances', () => {
  const { g, play, get } = duel({ dex: 90 })
  g.players[0].card!.custom = [
    { name: '折柳步', kind: 'skill', basis: '闪避', description: '斜移一步避开正面冲撞', value: 70 },
  ]
  play('submit', { choice: 'guard' }, [1, 4, 2, 2])
  const roll = get().feed.find((x) => x.mine && x.roll)?.roll
  assert.equal(roll?.what, '折柳步')
  assert.equal(roll?.skill, 70)
})
