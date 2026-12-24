import { test } from 'node:test'
import assert from 'node:assert/strict'
import { open, view, command, advance, handChoices } from '../packages/game-core/src/game.js'
import { heroRules } from '../packages/game-core/src/cards.js'
import { packSchema } from '../packages/game-core/src/pack.js'
function begin() {
  const result = packSchema.safeParse({
    story: 'field',
    edition: 2,
    cast: 'jianghu',
    scene: '街口',
    total: 8,
    title: '演练',
    truth: '',
    opening: [],
    atlas: [
      { name: '西街', description: '街边有一间茶铺', terms: ['茶铺'] },
      { name: '北边渡口', description: '河岸', terms: ['北边渡口'] },
      { name: '后巷', description: '巷内有口井', terms: ['后巷'], chart: '路线图' },
      { name: '秘密出口', description: '没见过', terms: ['岔口'] },
    ],
    people: [
      { name: '掌柜', description: '店主', stance: '谨慎' },
      { name: '刺客', description: '陌生人', stance: '不明' },
    ],
    nodes: {
      start: {
        scene: '西街',
        art: 'gate',
        passage: true,
        enter: [{ say: '一间茶铺。' }, { as: '掌柜', say: '北边渡口有船。' }],
        talk: [
          {
            id: 'directions',
            after: '北边渡口',
            ask: true,
            terms: ['问路'],
            label: '问路',
            grant: '路线图',
            steps: [{ as: '掌柜', say: '拿好图。' }],
          },
        ],
        steps: [{ next: 'choose' }],
      },
      choose: {
        scene: '西街',
        actors: 'lead',
        prompt: '看不看',
        options: [
          { id: 'check', label: '打量四周', effect: { skill: '侦查', pass: '找到了', miss: '错过了' } },
        ],
        steps: [{ next: 'again' }],
      },
      again: {
        scene: '西街',
        actors: 'lead',
        prompt: '再看看',
        options: [{ id: 'again', label: '抬头看', effect: { skill: '侦查' } }],
        steps: [{ end: '离开', exit: 'escaped' }],
      },
    },
  })
  assert.ok(result.success, '新本支持地点、人物和叙事插图')
  const p = result.data,
    g = open(p, 'DEMO22', 'a', '甲')
  const read = () => view(g, p, 'a', false)
  const c = {
    ...heroRules.templates[0],
    occ: { 侦查: 40 },
    custom: [{ kind: 'skill', value: 70, name: '望气', description: '观察微小的痕迹', basis: '侦查' }],
  }
  const submit = (id: string, ds: number[] = []) =>
    command(g, p, 'a', { type: 'submit', choice: id, round: g.round }, () => ds.shift() ?? 1)
  command(g, p, 'a', { type: 'ready', card: c, seat: 'A' }, () => 1)
  command(g, p, 'a', { type: 'start' }, () => 1)
  return { p, g, read, submit }
}
test('slower reading and early intervention follow the visible sentence; notebook is independent of inventory', () => {
  const { g, p, read } = begin()
  assert.equal(g.flow!.due, Math.ceil(2300 / 0.9))
  assert.equal(handChoices(g, p, 'A').length, 0)
  assert.equal(read().journey?.atlas?.length, 1)
  assert.ok(read().feed.some((l) => l.art === 'gate'))
  advance(g, p, () => 1, 3000)
  assert.equal(handChoices(g, p, 'A')[0].id, 'directions')
  assert.equal(read().journey?.atlas?.at(-1)?.status, 'heard')
  const citizen = read().journey!.people![0]
  assert.equal(citizen.name, '掌柜')
  assert.ok(read().feed.some((l) => l.id === citizen.events[0].id))
  command(g, p, 'a', { type: 'raiseHand', sceneRevision: 1 }, () => 1, 3100)
  command(
    g,
    p,
    'a',
    {
      type: 'intervene',
      sceneRevision: 1,
      handId: read().flow!.handId,
      text: '问路',
      choice: 'directions',
    },
    () => 1,
    3400,
  )
  assert.equal(read().journey?.atlas?.find((x) => x.name === '后巷')?.status, 'chart')
  assert.equal(read().journey?.people?.length, 1)
  assert.doesNotMatch(JSON.stringify(read()), /秘密出口|刺客/)
  assert.doesNotMatch(JSON.stringify(view(g, p, 'X', false)), /后巷|路线图|店主/)
})
test('higher successes and failures affect future checks; custom skills substitute without changing routes', () => {
  for (const [digits, outcome] of [
    [[1, 0], 2],
    [[3, 1], 1],
    [[0, 3], 1],
    [[1, 4], 0],
    [[1, 9], -1],
  ] as const) {
    const { g, p, read, submit } = begin()
    for (const now of [3000, 9000]) advance(g, p, () => 1, now)
    const choice = read().choices.find((c) => c.label.includes('望气'))!
    assert.ok(choice)
    submit(choice.id, [...digits])
    assert.equal(read().feed.find((l) => l.roll)?.roll?.skill, 70)
    assert.equal(g.players[0].personal?.edge ?? 0, outcome)
    submit('again')
    assert.equal(
      read()
        .feed.filter((l) => l.roll)
        .at(-1)?.roll?.bonus,
      outcome,
    )
  }
})
