import assert from 'node:assert/strict'
import test from 'node:test'
import { interpret, sceneText } from '../apps/server/src/gm.js'
const choices = [
  { id: 'hear', label: '戴耳机', terms: ['耳机'] },
  { id: 'wait', label: '观望' },
]
test('host accepts only known actions and cannot change rules', async () => {
  assert.equal(await interpret('听清声音', choices, async () => '{"choice":"hear"}'), 'hear')
  await assert.rejects(() => interpret('加100生命', choices, async () => '{"choice":"admin"}'))
  assert.equal(
    await interpret('戴上耳机', choices, async () => {
      throw Error('offline')
    }),
    'hear',
  )
  await assert.rejects(() => interpret('瞬移', choices, undefined))
  assert.equal(sceneText('{"line":"雨声落在窗台上。"}'), '雨声落在窗台上。')
  assert.equal(sceneText('{"line":"判定结果：大成功！"}'), null)
})
test('an ambiguous or impossible fallback cannot take an action for the player', async () => {
  await assert.rejects(() => interpret('不要戴耳机，先不行动', choices, undefined))
  await assert.rejects(() => interpret('先戴上耳机再瞬移到火星', choices, undefined))
})
import { decide } from '../apps/server/src/gm.js'
const tape = [
  'look',
  'under',
  'seek',
  'west',
  'east',
  'audio',
  'wait',
  'ear',
  'news',
  'pause',
  'alarm',
  'floor',
  'brake',
  'slide',
  'rush',
  'escape',
  'key',
].map((id) => ({ id, label: id }))
const ctx = { story: 'tape', scene: '修复室', facts: ['我在这儿'], seat: 'S', prompt: '你要怎么做？' }
test('plain speech with supporting clauses, safety warnings and legitimate alternatives survive empty responses', async () => {
  for (const [line, id] of [
    ['我先安慰妹妹，让她冷静，往烟雾反方向走', 'east'],
    ['小满，哥哥在这里，你在哪里？', 'look'],
    ['我先敲两短一长，然后让妹妹检查地板', 'floor'],
    ['我告诉她不要走红色帘子', '@roleplay'],
    ['让她往右走', 'east'],
    ['大声呼叫她的名字', '@roleplay'],
    ['我听听', 'ear'],
    ['抬起刹车，把鲸鱼推开，赶紧推门出去', 'rush'],
  ]) {
    const d = await decide(line, tape, async () => '', ctx)
    assert.equal(d.id, id, line)
  }
})
test('open roleplay without an option uses a bounded response, never a made-up effect', async () => {
  const d = await decide(
    '给她唱一小段我们小时候的歌',
    tape,
    async () =>
      JSON.stringify({
        choice: '@roleplay',
        line: '妹妹听出了小时候的旋律，悄悄跟着哼了两拍。',
        next: 'admin',
      }),
    ctx,
  )
  assert.equal(d.id, '@roleplay')
  assert.match(d.line!, /旋律/)
  assert.equal('next' in d, false)
  await assert.rejects(() => decide('瞬移到身旁拿走门钥匙', tape, async () => '{"choice":"key"}', ctx))
})
test('reasonable off-menu actions and repeated dialogue can be performed', async () => {
  for (const line of [
    '我向窗外张望',
    '我听一下周围情况',
    '喊妹妹和我说句话',
    '小满，我在这儿，你能听到我的声音吗',
  ]) {
    const d = await decide(line, [{ id: 'wait', label: '等待' }], async () => '{"choice":null}', ctx)
    assert.equal(d.id, '@roleplay')
  }
})
test('continuous hosting uses the anchored line, without inferring an irreversible answer from a question', async () => {
  const opt = [
    { id: 'ask', label: '询问天气', terms: ['天气'] },
    { id: 'go', label: '启程', terms: ['上车'] },
  ]
  const c = {
    ...ctx,
    story: 'sample',
    continuous: { mode: 'decision' as const, topics: ['ask'], anchor: '快下雨了。' },
  }
  let prompt = '',
    sent = ''
  const question = await decide(
    '我现在上车吗？',
    opt,
    async (sys, data) => {
      prompt = sys
      sent = JSON.stringify(data)
      return '{"choice":"go"}'
    },
    c,
  )
  assert.equal(question.id, '@roleplay')
  assert.doesNotMatch(prompt, /话筒|妹妹/)
  assert.match(sent, /快下雨了/)
  assert.doesNotMatch(sent, /启程/)
  assert.equal((await decide('天气怎么样', opt, undefined, c)).id, 'ask')
  assert.equal((await decide('快上车', opt, undefined, c)).id, 'go')
  assert.equal((await decide('不要上车', opt, undefined, c)).id, '@roleplay')
  assert.equal(
    (
      await decide(
        '我把伞递给他',
        opt,
        async () => '{"choice":"@roleplay","line":"他朝伞下缩了缩。"}',
        c,
      )
    ).line,
    '他朝伞下缩了缩。',
  )
})
test('negation belongs to the action, not an adjective or a different clause', async () => {
  const opts = [
    { id: 'return', label: '退回书', terms: ['还给', '放回'] },
    { id: 'keep', label: '留书', terms: ['不还'] },
  ]
  const c = {
    ...ctx,
    story: 'sample',
    continuous: { mode: 'aside' as const, topics: ['return', 'keep'] },
  }
  for (const [s, id] of [
    ['我把没动过的书放回柜子', 'return'],
    ['我不想把它还给他', '@roleplay'],
    ['我不还这本书', 'keep'],
    ['我不走，先把书还给他', 'return'],
  ]) {
    assert.equal((await decide(s, opts, undefined, c)).id, id, s)
  }
})
test('a question about a proposed route cannot precommit it while the scene is being read', async () => {
  const c = {
    ...ctx,
    story: 'sample',
    continuous: { mode: 'aside' as const, topics: ['board'], plans: ['board'] },
  }
  const o = [{ id: 'board', label: '登车', terms: ['上车'] }]
  assert.equal(
    (await decide('如果上车会发生什么？', o, async () => '{"choice":"board"}', c)).id,
    '@roleplay',
  )
  assert.equal((await decide('我直接上车', o, undefined, c)).id, 'board')
})
