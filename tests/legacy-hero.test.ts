import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { serve } from '../apps/server/src/app.js'
import { useProvider } from './provider.js'
import { heroRules, validateHero } from '../packages/game-core/src/wuxia.js'

const newCard = {
  ...structuredClone(heroRules.templates[0]),
  name: '王小锤',
  bio: '想去找走失的马',
  occ: { 格斗: 25, 闪避: 20 },
  custom: [
    { name: '醉鹤拳', kind: 'skill', description: '用摇晃身形躲让后近身出拳', basis: '格斗', value: 65 },
  ],
}
test('invented capabilities share real budgets and cannot impersonate built-ins', () => {
  assert.deepEqual(validateHero(newCard).custom, newCard.custom)
  for (const extra of [
    { name: '格斗' },
    { value: 95 },
    { name: '__proto__' },
    { basis: '刀法' },
    { kind: 'attribute', basis: '力量' },
  ]) {
    assert.throws(() => validateHero({ ...newCard, custom: [{ ...newCard.custom[0], ...extra }] }))
  }
  assert.throws(() => validateHero({ ...newCard, occ: heroRules.templates[0].occ }))
  const custom = [{ ...newCard.custom[0], kind: 'attribute', basis: '敏捷', name: '身法', value: 50 }]
  assert.deepEqual(validateHero({ ...newCard, attr: Array(9).fill(50), custom }).custom, custom)
})
test(
  'create, admission, reservation, pending GM decision, personal life, permission, no resurrection',
  { skip: process.env.TR_TEST_DB !== 'yes' },
  async (t) => {
    assert.ok(process.env.PGDATABASE?.endsWith('_test'))
    const cookie = await useProvider(t),
      base = 40000000 + Math.floor(Math.random() * 1000000)
    const calls: string[] = []
    let allow = true,
      verdict = 'missing'
    const app = await serve(0, false, async (_system: string, data: unknown) => {
      const x = data as { task: string }
      calls.push(x.task)
      if (x.task === 'life')
        return verdict === 'missing'
          ? '{}'
          : JSON.stringify({
              verdict,
              reason: '在桥上最后有目击，渡河记录可查。',
              text: '王小锤以水袋解人之急，在桥头闯出了一条路。',
              evidence: ['ending'],
            })
      return JSON.stringify({ allow, reason: allow ? '符合江湖常理' : '能力超出本次冒险范围' })
    })
    t.after(() => app.close())
    async function call(path: string, data?: object, status = 200, player = 0) {
      const response = await fetch(app.url + '/api/' + path, {
        method: data ? 'POST' : 'GET',
        headers: {
          'content-type': 'application/json',
          origin: app.url,
          cookie: player < 0 ? '' : cookie(base + player),
        },
        body: data ? JSON.stringify({ requestId: randomUUID(), ...data }) : undefined,
      })
      const r = await response.json()
      assert.equal(response.status, status, r.message ?? path)
      return r
    }
    allow = false
    await call('heroes', { card: newCard }, 422)
    assert.deepEqual(calls, ['creation'])
    allow = true
    const input = { requestId: randomUUID(), card: newCard }
    const h = await call('heroes', input)
    assert.ok(h.review)
    assert.equal((await call('heroes', input)).id, h.id)
    assert.equal(calls.length, 2)
    await call('heroes', { card: newCard }, 409)
    const open = async () =>
      'rooms/' + (await call('rooms', { story: 'city', nick: '练习' })).code + '/command'
    const a = await open(),
      b = await open()
    const ready = { type: 'ready', heroId: h.id, revision: h.revision }
    allow = false
    await call(a, ready, 422)
    assert.equal(calls.at(-1), 'admission')
    assert.ok(!(await call('heroes')).heroes[0].busyCode)
    allow = true
    const active = await call(a, ready)
    assert.ok(active.journey.admission)
    await call(b, ready, 409)
    await call(a, { type: 'start' })
    await call(a, { type: 'submit', round: 1, text: '我把水袋递给小舟' })
    const end = await call(a, { type: 'submit', round: 1, choice: 'cross' })
    assert.equal(end.journey.fate, 'pending')
    const resolve = 'heroes/' + h.id + '/resolve'
    await call(resolve, {}, 401, -1)
    await call(resolve, {}, 404, 1)
    await call(resolve, {}, 503)
    const pending = (await call('heroes')).heroes[0]
    assert.equal(pending.fate, 'pending')
    await call(b, { ...ready, revision: pending.revision }, 409)
    verdict = 'escaped'
    const [f, s] = await Promise.all([call(resolve, {}), call(resolve, {})])
    assert.equal(f.life.length, 1)
    assert.equal(f.life[0].text, s.life[0].text)
    assert.equal(f.fate, 'escaped')
    assert.equal(f.card.bio, newCard.bio)
    assert.equal(f.life[0].pending, false)
    assert.equal((await call(resolve, {})).revision, f.revision)
    assert.equal(calls.filter((x) => x === 'life').length, 2)
    await call(b, { ...ready, revision: f.revision })
    await call(b, { type: 'start' })
    await call(b, { type: 'submit', round: 1, choice: 'cross' })
    verdict = 'stranded'
    const denied = await call(resolve, {})
    assert.equal(denied.fate, 'stranded')
    assert.equal(denied.life.length, 2)
    await call(await open(), { ...ready, revision: denied.revision }, 409)
  },
)
test('a fact of death cannot be undone by a GM or by winning the team ending', async () => {
  const { packSchema } = await import('../packages/game-core/src/pack.js')
  const { open, command } = await import('../packages/game-core/src/game.js')
  const { leavingHero } = await import('../packages/game-core/src/journey.js')
  const { conclude } = await import('../apps/server/src/referee.js')
  const p = packSchema.parse({
    edition: 2,
    story: 'trial',
    cast: 'jianghu',
    title: '公开演练',
    scene: '河边',
    total: 2,
    truth: '',
    opening: [],
    nodes: {
      start: {
        actors: 'lead',
        prompt: '往哪去',
        options: [{ id: 'stay', label: '留下', effect: { death: true } }],
        steps: [{ end: '同伴获救', exit: 'escaped' }],
      },
    },
  })
  const g = open(p, 'ABCDEF', 'u', '客')
  const pc = g.players[0]
  pc.hero = {
    id: 'demo',
    revision: 1,
    card: heroRules.templates[0],
    growth: {},
    items: [],
    tales: [],
    lost: false,
  }
  for (const c of [
    { type: 'ready', seat: 'A', card: pc.hero.card },
    { type: 'start' },
    { type: 'submit', round: 1, choice: 'stay' },
  ])
    command(g, p, 'u', c, () => 1)
  const h = leavingHero(pc, p, g, new Date().toISOString())
  assert.equal(h.fate, 'dead')
  assert.ok(h.lost)
  await assert.rejects(() =>
    conclude(
      async () =>
        JSON.stringify({
          verdict: 'escaped',
          text: '他和同伴一起踏上归途。',
          reason: '同伴获救',
          evidence: ['ending'],
        }),
      h,
      g,
      pc,
    ),
  )
  assert.equal(
    (
      await conclude(
        async () =>
          JSON.stringify({
            verdict: 'dead',
            text: '他留在河边，同伴得以渡河。',
            reason: '未能生还。',
            evidence: ['ending'],
          }),
        h,
        g,
        pc,
      )
    ).fate,
    'dead',
  )
})
