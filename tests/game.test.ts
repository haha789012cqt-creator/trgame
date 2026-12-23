import test from 'node:test'
import assert from 'node:assert/strict'
import { open, join, command, view } from '../packages/game-core/src/game.js'
import { seats } from '../packages/game-core/src/cards.js'
import { packSchema } from '../packages/game-core/src/pack.js'
const pack = packSchema.parse({
  story: 'train',
  title: '测试车站',
  scene: '大厅',
  total: 2,
  opening: ['上车'],
  truth: '复盘文字',
  nodes: {
    start: {
      actors: 'ABCD',
      prompt: '做什么',
      cost: 1,
      options: [{ id: 'look', label: '查看' }],
      steps: [{ give: '车票', to: 'A' }, { next: 'call' }],
    },
    call: {
      actors: 'A',
      private: true,
      prompt: '私人问话',
      options: [{ id: 'secret', label: '接通' }],
      steps: [{ say: '保密的回答' }, { next: 'last' }],
    },
    last: {
      actors: 'A',
      prompt: '决定',
      options: [{ id: 'go', label: '发车', confirm: true }],
      steps: [{ end: '离开', say: '列车出发了' }],
    },
  },
})
function setup() {
  const r = open(pack, 'ABCDEF', 'uA', 'A')
  for (const s of seats('train')) {
    if (s.id !== 'A') join(r, 'u' + s.id, s.id)
    command(r, pack, 'u' + s.id, { type: 'ready', seat: s.id, card: s.card }, () => 0)
  }
  command(r, pack, 'uA', { type: 'start' }, () => 0)
  return r
}
test('a private room view never returns secrets to a spectator', () => {
  const r = setup()
  const act = (s: string) =>
    command(r, pack, 'u' + s, { type: 'submit', round: 1, choice: 'look' }, () => 0)
  act('A')
  act('A')
  act('B')
  act('C')
  assert.equal(r.round, 1)
  assert.equal(view(r, pack, 'uA', false).submittedCount, 3)
  command(r, pack, 'uC', { type: 'withdraw', round: 1 }, () => 0)
  act('D')
  assert.equal(r.round, 1)
  act('C')
  assert.equal(r.round, 2)
  assert.throws(() => act('D'))
  const v = view(r, pack, 'uB', false)
  assert.equal(v.canAct, false)
  assert.doesNotMatch(JSON.stringify(v), /私人问话|车票|复盘文字|接通/)
  assert.equal(view(r, pack, 'uA', false).clues[0].text, '车票')
  command(r, pack, 'uA', { type: 'submit', round: 2, choice: 'secret' }, () => 0)
  assert.doesNotMatch(JSON.stringify(view(r, pack, 'uC', false)), /保密的回答/)
  const go = { type: 'submit', round: 3, choice: 'go' }
  assert.throws(() => command(r, pack, 'uA', go, () => 0))
  command(r, pack, 'uA', { ...go, confirmed: true }, () => 0)
  assert.equal(view(r, pack, 'uC', false).ending, '离开')
  for (const id of ['uA', 'uB', 'uC', 'uD']) command(r, pack, id, { type: 'vote' }, () => 0)
  assert.equal(view(r, pack, 'uD', false).reveal, '复盘文字')
})
test('only addressed players see whispers, only members can read', () => {
  const r = setup()
  const to = view(r, pack, 'uA', false).members[1].id
  command(r, pack, 'uA', { type: 'chat', text: '蓝花', to }, () => 0)
  assert.equal(view(r, pack, 'uB', false).chat[0].text, '蓝花')
  assert.equal(view(r, pack, 'uC', false).chat.length, 0)
  assert.equal(view(r, pack, 'other', false).chat.length, 0)
})
test('a new text-only story needs no client ID or visual resource', () => {
  const p = packSchema.parse({
    ...pack,
    story: 'platform-7',
    cast: 'train',
    info: { genre: '城市', intro: ['试试。'] },
  })
  const g = open(p, 'STORY7', 'a', '甲')
  assert.equal(view(g, p, 'a', false).capacity, 4)
  assert.equal(view(g, p, 'a', false).story, 'platform-7')
})

test('a broadcast to everyone is a public line, private delivery is distinct', () => {
  const r = setup()
  const group = structuredClone(pack)
  group.nodes.start.steps = [
    { to: 'ABCD', say: '广播台词' },
    { to: 'AB', say: '只给两个席位' },
    { next: 'last' },
  ]
  for (const id of 'ABCD')
    command(r, group, 'u' + id, { type: 'submit', round: 1, choice: 'look' }, () => 0)
  const a = view(r, group, 'uA', false).feed,
    c = view(r, group, 'uC', false).feed
  assert.equal(a.find((x) => x.text === '广播台词')?.private, false)
  assert.equal(a.find((x) => x.text === '只给两个席位')?.private, true)
  assert.equal(
    c.some((x) => x.text === '只给两个席位'),
    false,
  )
})
test('actor ids, actions and non-cost nodes are validated at publish time', () => {
  assert.equal(
    packSchema.safeParse({
      ...pack,
      nodes: {
        start: { actors: 'AB', private: true, prompt: 'test', options: [], steps: [{ next: 'start' }] },
      },
    }).success,
    false,
  )
  assert.equal(
    packSchema.safeParse({
      ...pack,
      nodes: {
        start: {
          actors: 'AB',
          prompt: 'test',
          options: [{ id: 'act', label: 'x' }],
          steps: [{ next: 'other' }],
        },
      },
    }).success,
    false,
  )
})
test('only a server-reviewed reaction can advance a free action', () => {
  const g = setup()
  const cmd = { type: 'submit', choice: '@roleplay', text: '我唱了一句歌', round: g.round }
  assert.throws(() => command(g, pack, 'uB', cmd, () => 0))
  assert.equal(g.elapsed, 0)
  command(g, pack, 'uB', cmd, () => 0, '车里响起小小的哼唱声。')
  for (const n of 'ACD') command(g, pack, 'u' + n, { type: 'submit', choice: 'look', round: 1 }, () => 0)
  assert.equal(g.elapsed, 1)
  assert.equal(g.feed.filter((l) => l.text.includes('哼唱声')).length, 1)
})
test('spectating requires a full or started room and never returns private state or spoilers', () => {
  const g = open(pack, 'ABCDEF', 'a', 'a')
  assert.throws(() => view(g, pack, 'observer', false))
  const r = setup()
  command(r, pack, 'uA', { type: 'chat', text: '私人讨论' }, () => 0)
  for (const s of 'ABCD')
    command(r, pack, 'u' + s, { type: 'submit', round: r.round, choice: 'look' }, () => 0)
  const seen = view(r, pack, 'observer', false)
  assert.equal(seen.spectator, true)
  assert.equal(seen.members.length, 4)
  assert.equal(seen.canAct, false)
  assert.equal(seen.choices.length, 0)
  assert.equal(seen.chat.length, 0)
  assert.doesNotMatch(JSON.stringify(seen), /私人讨论|私人问话|车票|复盘文字|接通|uA/)
  assert.throws(() =>
    command(r, pack, 'observer', { type: 'submit', choice: 'secret', round: r.round }, () => 0),
  )
  command(r, pack, 'uA', { type: 'submit', round: 2, choice: 'secret' }, () => 0)
  command(r, pack, 'uA', { type: 'submit', round: 3, choice: 'go', confirmed: true }, () => 0)
  for (const id of ['uA', 'uB', 'uC', 'uD']) command(r, pack, id, { type: 'vote' }, () => 0)
  const last = view(r, pack, 'observer', false)
  assert.equal(last.ending, '离开')
  assert.equal(last.reveal, undefined)
  assert.doesNotMatch(JSON.stringify(last), /保密的回答|私人问话/)
  assert.throws(() => command(r, pack, 'observer', { type: 'vote' }, () => 0))
})
