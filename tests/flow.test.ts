import test from 'node:test'
import assert from 'node:assert/strict'
import { open, join, command, view, advance, handChoices } from '../packages/game-core/src/game.js'
import { packSchema } from '../packages/game-core/src/pack.js'
import { seats } from '../packages/game-core/src/cards.js'

const book = {
  story: 'example',
  cast: 'travellers',
  title: '晚茶',
  scene: '店里',
  total: 2,
  truth: '谜底',
  opening: ['你来等车。'],
  nodes: {
    start: {
      passage: true,
      enter: [{ say: '店主端来茶。' }, { say: '门口响了铃。' }],
      talk: [
        {
          id: 'pour',
          label: '给客人倒茶',
          terms: ['茶'],
          steps: [{ set: 'kind', say: '他道了一声谢。' }],
        },
        {
          id: 'peek',
          label: '看清纸上的印章',
          terms: ['纸'],
          steps: [
            { check: { seat: 'self', skill: '侦查' }, to: 'self' },
            { when: 'pass', give: '蓝章', to: 'self' },
          ],
        },
      ],
      steps: [{ next: 'walk' }],
    },
    walk: {
      passage: true,
      enter: [{ when: 'kind', say: '客人替你撑开伞。' }, { say: '车到了。' }],
      steps: [{ next: 'choose' }],
    },
    choose: {
      actors: 'lead',
      focus: 'kind',
      prompt: '要走吗？',
      options: [
        { id: 'go', label: '走' },
        { id: 'stay', label: '留' },
      ],
      steps: [
        { when: 'act:go', next: 'road' },
        { end: '留在这里', say: '店里还有人。' },
      ],
    },
    road: { passage: true, enter: [{ say: '车开到桥边。' }], steps: [{ next: 'all' }] },
    all: {
      actors: 'ABCD',
      prompt: '要一起冒险吗？',
      options: [{ id: 'yes', label: '是' }],
      steps: [{ end: '天亮了', say: '你们还在路上。' }],
    },
  },
}
const d = () => 1
function play(n = 2) {
  const p = packSchema.parse(book),
    g = open(p, 'ABCDEF', 'A', '甲')
  const doIt = (seat: string, cmd: Parameters<typeof command>[3], now = 1000) =>
    command(g, p, seat, cmd, d, undefined, now)
  const read = (seat = 'A') => view(g, p, seat, false)
  for (const s of seats('travellers').slice(0, n)) {
    join(g, s.id, s.id)
    doIt(s.id, { type: 'ready', seat: s.id, card: s.card })
  }
  doIt('A', { type: 'start' })
  const run = (start = 1000) => {
    for (let now = start + 10000; now < start + 100000; now += 10000) advance(g, p, d, now)
  }
  return { p, g, doIt, read, run }
}
test('ordinary narration flows by itself to a decision without moving the clock or choosing for a player', () => {
  const { p, g, run, read, doIt } = play()
  assert.equal(read().flow?.mode, 'reading')
  assert.ok(!read().canAct && read().choices.length === 0)
  assert.equal(g.round, 0)
  assert.equal(advance(g, p, d, 1001), false)
  run()
  assert.equal(g.round, 1)
  assert.equal(g.elapsed, 0)
  assert.equal(read().flow?.mode, 'decision')
  assert.equal(read().requiredCount, 1)
  assert.ok(read().canAct && !read('B').canAct)
  assert.equal(advance(g, p, d, 1e9), false)
  assert.throws(() => doIt('B', { type: 'submit', round: 1, choice: 'go' }))
  doIt('A', { type: 'submit', round: 1, choice: 'go' }, 1e9)
  run(1e9)
  assert.equal(read().requiredCount, 2)
  for (const seat of ['A', 'B']) doIt(seat, { type: 'submit', round: 2, choice: 'yes' }, 2e9)
  assert.equal(g.phase, 'end')
})
test('a hand changes the world, a named decision and its callback, without polling the other seats', () => {
  const { g, p, doIt, read, run } = play(4)
  const r = read('B').flow!.revision
  doIt('B', { type: 'raiseHand', sceneRevision: r, anchorEventId: g.feed.at(-1)!.id })
  const hand = read('B').flow!.handId
  assert.ok(hand)
  assert.equal(read('A').flow?.handId, undefined)
  assert.equal(advance(g, p, d, 21000), false)
  assert.throws(() =>
    doIt('C', { type: 'intervene', sceneRevision: r, handId: hand, text: '倒茶', choice: 'pour' }),
  )
  doIt(
    'B',
    { type: 'intervene', sceneRevision: r, handId: hand, text: '给客人倒茶', choice: 'pour' },
    22000,
  )
  assert.equal(g.round, 0)
  run(22000)
  assert.ok(read('B').canAct)
  assert.equal(read('B').requiredCount, 1)
  assert.match(JSON.stringify(read('A').feed), /替你撑开伞/)
  assert.ok(!handChoices(g, p, 'B').some((t) => t.id === 'pour'))
  assert.throws(() => doIt('A', { type: 'raiseHand', sceneRevision: r + 1 }))
  doIt('B', { type: 'submit', round: 1, choice: 'go' }, 180000)
  assert.throws(() => doIt('A', { type: 'raiseHand', sceneRevision: r }, 181000))
})
test('hands are per seat, expire with no penalty, cannot leak private checks to a spectator', () => {
  const { g, p, doIt, read } = play()
  const sceneRevision = read().flow!.revision
  const raise = { type: 'raiseHand', sceneRevision }
  assert.throws(() => doIt('stranger', raise))
  doIt('A', raise)
  doIt('B', raise)
  const a = read().flow!.handId,
    b = read('B').flow!.handId
  doIt('A', { type: 'intervene', handId: a, sceneRevision, choice: 'peek', text: '看印章' })
  assert.match(JSON.stringify(read().clues), /蓝章/)
  assert.doesNotMatch(JSON.stringify(read('B')), /蓝章|检定/)
  assert.doesNotMatch(JSON.stringify(read('stranger')), /蓝章|检定/)
  doIt('B', { type: 'renewHand', handId: b, sceneRevision }, 40000)
  advance(g, p, d, 72000)
  assert.equal(read('B').flow?.handId, b)
  advance(g, p, d, 111000)
  assert.equal(read('B').flow?.handId, undefined)
  assert.throws(() =>
    doIt('B', { type: 'intervene', handId: b, sceneRevision, text: '继续', choice: 'pour' }, 112000),
  )
  assert.equal(g.elapsed, 0)
})
test('slow reader can use an earlier line before committing, another player cannot push past their hand', () => {
  const { g, doIt, read, run } = play(2)
  const anchor = g.feed.at(-1)!.id
  run()
  const sceneRevision = read().flow!.revision
  doIt('B', { type: 'raiseHand', anchorEventId: anchor, sceneRevision }, 121000)
  assert.throws(() => doIt('A', { type: 'submit', round: g.round, choice: 'go' }, 121100))
  doIt('B', { type: 'releaseHand', sceneRevision, handId: read('B').flow!.handId }, 123000)
  doIt('A', { type: 'submit', round: g.round, choice: 'stay' }, 124000)
  assert.equal(g.phase, 'end')
})
test('rejects unbounded auto cycles and missing destinations', () => {
  assert.equal(packSchema.safeParse(book).success, true)
  const bad = structuredClone(book)
  bad.nodes.walk.steps = [{ next: 'start' }]
  assert.equal(packSchema.safeParse(bad).success, false)
})
test('a question at a decision does not choose the fallback path, and stale topics cannot be replayed', () => {
  const { g, p, read, run } = play()
  run()
  const rev = read().flow!.revision
  command(
    g,
    p,
    'A',
    { type: 'submit', round: 1, text: '你这里还卖什么？', choice: '@roleplay' },
    d,
    '还剩半壶茶。',
    160000,
  )
  assert.equal(g.round, 1)
  assert.equal(g.phase, 'play')
  assert.equal(g.elapsed, 0)
  assert.ok(read().feed.some((x) => x.text === '还剩半壶茶。'))
  assert.equal(read().flow!.revision, rev)
})
test('a topic cannot silently intercept a decision under the same identifier', () => {
  const conflict = structuredClone(book)
  conflict.nodes.start.talk[0].id = 'go'
  assert.equal(packSchema.safeParse(conflict).success, false)
})
test('the opening is addressable, a new paragraph keeps the location and a companion cannot close the editor', () => {
  const { g, p, read, doIt, run } = play(2)
  p.nodes.walk.scene = '河边'
  const first = g.feed[0]
  assert.equal(first.id, read().flow?.fromId)
  doIt('B', { type: 'raiseHand', sceneRevision: 1, anchorEventId: first.id })
  doIt('B', { type: 'releaseHand', sceneRevision: 1, handId: read('B').flow?.handId })
  run()
  assert.equal(read().scene, '河边')
  doIt('B', { type: 'raiseHand', sceneRevision: 1 }, 100000)
  const r = read()
  assert.ok(!r.canAct && r.free && r.choices.length)
  assert.throws(() => doIt('A', { type: 'submit', round: 1, choice: 'go' }, 101000))
})
