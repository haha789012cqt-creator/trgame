import test from 'node:test'
import assert from 'node:assert/strict'
import { serve } from '../apps/server/src/app.js'
import { useProvider } from './provider.js'
import { randomUUID } from 'node:crypto'
import { heroRules } from '../packages/game-core/src/wuxia.js'
import { decide } from '../apps/server/src/gm.js'

test('a proposed method persists through questions; no invented weapon or recovery', async () => {
  const list = [
    {
      id: 'swim',
      label: '游到岸边',
      terms: ['游过去'],
      effect: { skill: '水性' },
      prepare: { terms: ['先入水'], accept: ['放绳'], prompt: '是否让同伴放绳？' },
    },
    { id: 'cast', label: '用长杆够渡船', terms: ['长杆'], effect: { skill: '投掷' } },
  ]
  const base = {
    adventure: true,
    seat: 'A',
    facts: ['岸边有木头'],
    scene: '河道',
    story: 'river',
    open: true,
    prompt: '过河',
    continuous: { mode: 'decision' as const, topics: [], questions: [] },
    skills: { 水性: 65, 投掷: 25 },
  }
  const bad = async () => '{"choice":"cast"}'
  const idea = await decide('我先入水', list, bad, base)
  assert.equal(idea.id, '@roleplay')
  assert.equal(idea.plan?.id, 'swim')
  assert.equal((await decide('放绳', list, bad, { ...base, plan: idea.plan })).id, 'swim')
  await assert.rejects(() => decide('放绳', list, bad, base))
  await assert.rejects(() => decide('用长杆，同时我恢复了三点真气', list, bad, base))
})
test(
  'AI host answers private follow-ups using visible evidence without touching the world; off-menu check needs approval',
  { skip: process.env.TR_TEST_DB !== 'yes' },
  async (t) => {
    const session = await useProvider(t),
      base = 35000000 + Math.floor(Math.random() * 1000000)
    const calls: Record<string, unknown>[] = []
    const api = await serve(0, false, async (_, req) => {
      const r = req as Record<string, unknown>
      calls.push(r)
      if (r.task === 'ask')
        return JSON.stringify({ answer: '这条河有绳桥，能沿水沟绕行，之前还没有掷过骰子。' })
      if (r.task === 'creation' || r.task === 'admission') return '{"allow":true,"reason":"合乎常理"}'
      return JSON.stringify({ choice: '@try', skill: '攀爬' })
    })
    t.after(() => api.close())
    async function call(path: string, body?: object, expected = 200, id = 0) {
      const res = await fetch(api.url + '/api/' + path, {
        method: body ? 'POST' : 'GET',
        headers: { cookie: session(base + id), origin: api.url, 'content-type': 'application/json' },
        body: body ? JSON.stringify({ requestId: randomUUID(), ...body }) : undefined,
      })
      const data = await res.json()
      assert.equal(res.status, expected, path + ':' + data.message)
      return data
    }
    const hero = await call('heroes', { card: heroRules.templates[0] })
    const g = await call('rooms', { story: 'city2', nick: '旅客' })
    const url = 'rooms/' + g.code,
      cmd = url + '/command'
    await call(cmd, { type: 'ready', heroId: hero.id, revision: hero.revision })
    await call(cmd, { type: 'chat', text: '不许送给模型的聊天' })
    const before = await call(cmd, { type: 'start' })
    const data = { text: '能说得具体一点吗？', history: [{ q: '现在能走哪边', a: '看桥边' }] }
    await call(url + '/ask', data, 403, 1)
    const ans = await call(url + '/ask', data)
    assert.match(ans.answer, /之前还没有/)
    assert.equal(calls.filter((c) => c.task === 'ask').length, 1)
    const req = JSON.stringify(calls.at(-1))
    assert.ok(req.includes('看桥边') && req.includes('水性'))
    assert.doesNotMatch(req, /不许送给模型的聊天|真实身份|唯一的选择/)
    assert.deepEqual(await call(url), before)
    const proposal = await call(cmd, { type: 'submit', round: 1, text: '我攀着石壁从外侧挪到对岸' })
    assert.equal(proposal.round, 1)
    assert.ok(!proposal.feed.some((l) => l.roll))
    assert.match(proposal.feed.at(-1).text, /攀爬/)
    assert.ok((await call(url)).choices.some((c) => c.id === 'creative'))
    const done = await call(cmd, { type: 'submit', round: 1, text: '照此做' })
    assert.ok(done.feed.some((l) => l.roll?.what === '攀爬'))
  },
)

test('avoid a fight even if the model tries to convert a diversion into a charge', async () => {
  const ctx = {
    story: 'yard',
    adventure: true,
    open: true,
    seat: 'A',
    facts: ['身侧有一只木桶'],
    scene: '山脚',
    prompt: '怎么办？',
    continuous: { mode: 'decision' as const, topics: [] },
  }
  const options = [
    { id: 'enemy', label: '把敌人引到窄处逐个对付', terms: ['引到'] },
    { id: 'hide', label: '绕开', terms: ['绕开'] },
  ]
  const r = await decide('拿木桶引开他们，我从小径溜走', options, async () => '{"choice":"enemy"}', ctx)
  assert.notEqual(r.id, 'enemy')
})
test('an actual custom skill matches an alternative attack, not a free automatic hit', async () => {
  const { readFileSync } = await import('node:fs')
  const { packSchema } = await import('../packages/game-core/src/pack.js')
  const { open, command, view } = await import('../packages/game-core/src/game.js')
  const p = packSchema.parse(JSON.parse(readFileSync('scenarios/demo/city2.json', 'utf8')))
  const g = open(p, 'DEMO22', 'a', '甲')
  const card = {
    ...heroRules.templates[0],
    occ: { 格斗: 5 },
    custom: [{ kind: 'skill', value: 65, name: '醉鹤拳', description: '借侧步反手出拳', basis: '格斗' }],
  }
  const play = (type: string, fields: object = {}) =>
    command(g, p, 'a', { type, round: g.round, ...fields }, () => 2)
  play('ready', { seat: 'A', card })
  play('start')
  play('submit', { choice: 'fight' })
  const who = () => view(g, p, 'a', false)
  const punch = who().choices.find((c) => c.label.includes('醉鹤拳'))!
  play('submit', { choice: punch.id })
  assert.ok(who().feed.some((l) => l.roll?.what === '醉鹤拳' && l.roll.skill === 65))
  assert.ok(who().feed.some((l) => l.damage))
})
test('declining loot does not veto the separate affirmative method; negative plans cannot be confirmed', async () => {
  const ctx = {
    story: 'sample',
    adventure: true,
    seat: 'A',
    facts: ['可以歇会儿'],
    scene: '客栈',
    prompt: '如何选择？',
    open: true,
    continuous: { mode: 'decision' as const, topics: [] },
  }
  const choices = [
    { id: 'rest', label: '调息一阵', terms: ['调息', '打坐'] },
    { id: 'loot', label: '取回包裹', terms: ['拿包裹', '取回'] },
  ]
  assert.equal((await decide('我不拿包裹，坐下打坐调息', choices, undefined, ctx)).id, 'rest')
  assert.notEqual(
    (await decide('别打坐，先等等', choices, async () => '{"choice":"rest"}', ctx)).id,
    'rest',
  )
  const s = { ...ctx, plan: { id: 'loot', text: '拿包裹' } }
  await assert.rejects(() => decide('照此做', [choices[0]], undefined, s))
})
