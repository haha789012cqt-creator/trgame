import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { io } from 'socket.io-client'
import { once } from 'node:events'
import { serve } from '../apps/server/src/app.js'
import { useProvider } from './provider.js'
import type { Room, AdminPage, Hero, Home } from '../packages/contracts/src/index.js'
import { heroRules } from '../packages/game-core/src/wuxia.js'

test(
  'room administration follows the live provider permission, a spectator-only feed and a passive socket even for the host',
  { skip: process.env.TR_TEST_DB !== 'yes', timeout: 20000 },
  async (t) => {
    assert.ok(process.env.PGDATABASE?.endsWith('_test'))
    const base = 72000000 + Math.floor(Math.random() * 1000000)
    const admins = new Set<number>()
    const user = await useProvider(t, (id) =>
      admins.has(id) ? ['vocab.read', 'admin.access'] : ['admin', 'vocab.read'],
    )
    const cookie = (who: number) => (who < 0 ? '' : user(base + who))
    const app = await serve(0, false, async () => '{"allow":true,"reason":"准许入场"}')
    t.after(() => app.close())
    async function req<T = Room>(i: number, path: string, data?: object, status = 200) {
      const response = await fetch(app.url + '/api/' + path, {
        method: data ? 'POST' : 'GET',
        headers: { origin: app.url, cookie: cookie(i), 'content-type': 'application/json' },
        body: data ? JSON.stringify({ requestId: randomUUID(), ...data }) : undefined,
      })
      const body = await response.json()
      assert.equal(response.status, status, path + ' ' + body.message)
      return body as T
    }
    const room = await req(0, 'rooms', { story: 'city2', nick: '只属于测试的昵称' })
    const code = room.code
    const list = 'admin/rooms',
      watch = list + '/' + code,
      cmd = 'rooms/' + code + '/command'
    await req(-1, list, undefined, 401)
    await req(0, list, undefined, 403)
    admins.add(base + 1)
    await req(1, list + '?admin=true', undefined, 403)
    await req(1, watch, undefined, 403)
    assert.ok(!(await req<Home>(1, 'home')).admin)
    assert.ok((await req<Home>(0, 'home')).admin)
    const directory = (phase: string) => req<AdminPage>(0, list + '?phase=' + phase + '&q=' + code)
    const lobby = await directory('lobby')
    assert.equal(lobby.entries.length, 1)
    assert.equal(lobby.entries[0].online, 0)
    assert.equal((await req(0, watch)).spectator, true)
    await req(1, 'rooms/' + code, undefined, 403)
    const observe = (i: number) =>
      io(app.url, {
        auth: { adminWatch: code, code },
        transports: ['websocket'],
        extraHeaders: { origin: app.url, cookie: cookie(i) },
        forceNew: true,
        reconnection: false,
      })
    const wrong = observe(1)
    t.after(() => {
      wrong.close()
    })
    await once(wrong, 'connect_error')
    const admin = observe(0)
    t.after(() => {
      admin.close()
    })
    await once(admin, 'connect')
    const hero = await req<Hero>(0, 'heroes', {
      card: { ...heroRules.templates[0], bio: '不能出现在管理面板里的身世' },
    })
    const changed = once(admin, 'changed')
    await req(0, cmd, { type: 'ready', heroId: hero.id, revision: hero.revision })
    await changed
    await req(0, cmd, { type: 'chat', text: '不能转发给观众的聊天' })
    const playing = await req(0, cmd, { type: 'start' })
    assert.equal((await directory('play')).entries[0].online, 0)
    assert.equal((await directory('end')).entries.length, 0)
    const publicBoard = await req(0, watch + '?playback=poll')
    assert.equal(publicBoard.version, playing.version)
    assert.ok(
      publicBoard.spectator &&
        !publicBoard.me &&
        !publicBoard.canAct &&
        !publicBoard.prompt &&
        !publicBoard.choices.length,
    )
    assert.ok(publicBoard.feed.every((x) => !x.mine && !x.private))
    assert.doesNotMatch(
      JSON.stringify([publicBoard, lobby]),
      /只属于测试的昵称|不能出现在|不能转发给|heroId|busyCode|identity|角色来历/,
    )
    assert.equal((await req(0, 'rooms/' + code)).version, playing.version)
    await req(0, watch + '/command', { type: 'submit' }, 404)
    await req(0, cmd, { type: 'submit', choice: 'cross', round: playing.round })
    const ended = await directory('end')
    assert.ok(ended.entries[0].ending)
    assert.equal((await req(0, watch)).phase, 'end')
    assert.ok(!(await req(0, watch)).journey?.outcome)
    assert.ok(ended.counts.end >= 1)
    const regular = io(app.url, {
      auth: { code },
      transports: ['websocket'],
      extraHeaders: { origin: app.url, cookie: cookie(0) },
      forceNew: true,
      reconnection: false,
    })
    t.after(() => {
      regular.close()
    })
    await once(regular, 'connect')
    for (let i = 0; i < 30 && !(await directory('end')).entries[0].online; i++)
      await new Promise((r) => setTimeout(r, 20))
    assert.equal((await directory('end')).entries[0].online, 1)
    for (let i = 0; i < 21; i++) await req(1, 'rooms', { story: 'city2', nick: '分页测试' })
    const page = await req<AdminPage>(0, list + '?phase=lobby')
    assert.equal(page.entries.length, 20)
    assert.ok(page.next)
    const more = await req<AdminPage>(0, list + '?phase=lobby&cursor=' + encodeURIComponent(page.next))
    assert.ok(more.entries.length > 0)
    assert.ok(more.entries.every((entry) => !page.entries.some((other) => other.code === entry.code)))
    await req(0, list + '?phase=everything', undefined, 400)
    await req(0, list + '?cursor=xyz', undefined, 400)
    admins.delete(base + 1)
    admins.add(base + 2)
    assert.equal((await req(1, watch)).spectator, true)
    assert.ok(!(await req<Home>(0, 'home')).admin)
    await req(0, watch, undefined, 403)
  },
)
