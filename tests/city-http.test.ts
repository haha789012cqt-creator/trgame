import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { randomUUID } from 'node:crypto'
import { serve } from '../apps/server/src/app.js'
import { useProvider } from './provider.js'
import type { Hero, Home, Room, Roster, HistoryPage, Chronicle } from '../packages/contracts/src/index.js'

test(
  'heroes, current and archived journeys are account-scoped and transferable once',
  { skip: process.env.TR_TEST_DB !== 'yes' },
  async (t) => {
    assert.ok(process.env.PGDATABASE?.endsWith('_test'))
    const provider = await useProvider(t)
    const base = Math.floor(Math.random() * 1000000) + 100,
      app = await serve(0, false, async (_, input) =>
        JSON.stringify(
          (input as { task?: string }).task === 'life'
            ? {
                verdict: 'escaped',
                text: '侠客把水让给了摆渡人，平安渡河。',
                reason: '已经抵达对岸。',
                evidence: ['ending'],
              }
            : { allow: true, reason: '符合设定' },
        ),
      )
    t.after(() => app.close())
    async function call<T = Room>(i: number, path: string, body?: object, expected = 200): Promise<T> {
      const r = await fetch(app.url + '/api/' + path, {
        method: body ? 'POST' : 'GET',
        headers: {
          'content-type': 'application/json',
          origin: app.url,
          cookie: i < 0 ? '' : provider(base + i),
        },
        body: body ? JSON.stringify({ requestId: randomUUID(), ...body }) : undefined,
      })
      const data = await r.json()
      assert.equal(r.status, expected, path + ' ' + data.message)
      return data as T
    }
    for (const path of ['heroes', 'history', 'history/AAAAAA/export']) await call(-1, path, undefined, 401)
    const home = await call<Home>(0, 'home')
    assert.deepEqual(Object.keys(home.catalog), ['wushen', 'city2'])
    await call(0, 'rooms', { story: 'city', nick: '旧' }, 404)
    await call(0, 'rooms', { story: 'pier', nick: '旧' }, 404)
    const { rules } = await call<Roster>(0, 'heroes')
    const data = { requestId: randomUUID(), card: rules.templates[0] }
    const hero = await call<Hero>(0, 'heroes', data)
    assert.equal((await call<Hero>(0, 'heroes', data)).id, hero.id)
    assert.equal((await call<Roster>(1, 'heroes')).heroes.length, 0)
    const update = { id: hero.id, card: { ...hero.card, name: '燕如故' }, revision: hero.revision }
    await call(1, 'heroes', update, 404)
    const edit = await call<Hero>(0, 'heroes', update)
    await call(0, 'heroes', update, 409)
    const make = async (i = 0) => call(i, 'rooms', { story: 'city2', nick: '客' })
    const x = await make(),
      y = await make()
    const url = 'rooms/' + x.code,
      cmd = url + '/command'
    const prepare = { type: 'ready', heroId: edit.id, revision: edit.revision }
    await call(0, cmd, { type: 'ready', seat: 'A', card: data.card }, 400)
    await call(1, 'rooms/' + (await make(1)).code + '/command', prepare, 404)
    await call(0, cmd, prepare)
    await call(0, 'rooms/' + y.code + '/command', prepare, 409)
    await call(0, 'heroes', { ...update, revision: edit.revision }, 409)
    await call(0, cmd, { type: 'unready' })
    await call(0, cmd, prepare)
    const game = await call(0, cmd, { type: 'start' })
    assert.ok(game.journey?.heroId === hero.id)
    assert.ok(game.flow)
    const ask = url + '/ask'
    await call(1, ask, { text: '查看现况' }, 403)
    await call(1, 'history/' + x.code + '/export', undefined, 403)
    const reply = await call<{ answer: string }>(0, ask, { text: '我要成为神' })
    assert.match(reply.answer, /成神|凡人/)
    assert.deepEqual(await call(0, url), game)
    for (const s of ['？？？', '我要成为神', '我能喝水吗', '发生什么了'])
      await call(0, cmd, { type: 'submit', text: s, round: game.round }, 422)
    const alone = await call<{ message: string; kind: string }>(
      0,
      cmd,
      { type: 'submit', text: '不是，刚才什么情况，解释一下', round: game.round },
      422,
    )
    assert.equal(alone.kind, 'question')
    assert.match(alone.message, /断桥/)
    assert.equal((await call(0, url)).version, game.version)
    const talk = await call(0, cmd, { type: 'submit', text: '我把水袋递给小舟', round: game.round })
    assert.equal(talk.round, game.round)
    assert.ok(!talk.inventory?.includes('水袋'))
    assert.ok(talk.journey?.memories.length)
    const last = { requestId: randomUUID(), type: 'submit', round: game.round, choice: 'cross' }
    const done = await call(0, cmd, last)
    assert.equal(done.phase, 'end')
    assert.equal((await call(0, cmd, last)).phase, 'end')
    assert.ok(done.journey?.outcome)
    assert.equal(done.journey?.fate, 'pending')
    await call(0, 'heroes/' + hero.id + '/resolve', {})
    const next = (await call<Roster>(0, 'heroes')).heroes[0]
    assert.equal(next.revision, edit.revision + 2)
    assert.ok(!next.busyCode && !next.lost && next.tales.length)
    assert.ok(!next.items.includes('水袋'))
    const archive = await call<HistoryPage>(0, 'history?phase=end&q=' + encodeURIComponent('燕如故'))
    assert.equal(archive.entries[0].role, edit.card.name)
    const pub = await call<Chronicle>(0, 'history/' + x.code + '/export?scope=public')
    const mine = await call<Chronicle>(0, 'history/' + x.code + '/export?scope=personal')
    assert.ok(mine.outcome && !pub.outcome)
    assert.ok(!JSON.stringify(pub).includes(hero.id))
    assert.ok(!JSON.stringify(pub).includes(x.code))
    await call(0, 'rooms/' + y.code + '/command', { ...prepare, revision: next.revision })
    const continued = await call(0, 'rooms/' + y.code + '/command', { type: 'start' })
    assert.equal(continued.card?.name, edit.card.name)
    assert.ok(continued.journey?.memories.length)
    assert.ok(!continued.inventory?.includes('水袋'))
  },
)

test(
  'archive pagination goes past 24 rooms and only surfaces the logged in account’s legacy runs',
  { skip: process.env.TR_TEST_DB !== 'yes' },
  async (t) => {
    assert.ok(process.env.PGDATABASE?.endsWith('_test'))
    const cookie = (await useProvider(t))(Math.floor(Math.random() * 1000000) + 27000000)
    const app = await serve(0, true)
    t.after(() => app.close())
    async function ask(path: string, story?: string, status = 200) {
      const r = await fetch(app.url + '/api/' + path, {
        method: story ? 'POST' : 'GET',
        headers: { cookie, origin: app.url, 'content-type': 'application/json' },
        body: story ? JSON.stringify({ story, nick: '归客', requestId: randomUUID() }) : undefined,
      })
      assert.equal(r.status, status)
      return r.json()
    }
    const first = await ask('rooms', 'train')
    await Promise.all(Array.from({ length: 25 }, () => ask('rooms', 'city2')))
    const list = []
    let page = await ask('history')
    for (let i = 0; i < 4; i++) {
      list.push(...page.entries)
      if (!page.next) break
      page = await ask('history?cursor=' + encodeURIComponent(page.next))
    }
    assert.equal(new Set(list.map((e) => e.code)).size, 26)
    assert.equal(list.at(-1).code, first.code)
    assert.equal((await ask('history?q=' + encodeURIComponent('零号站'))).entries.length, 1)
    await ask('history?cursor=1111%7CAAAAAA', undefined, 400)
  },
)
