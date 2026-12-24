import { useProvider } from './provider.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { io } from 'socket.io-client'
import { randomUUID } from 'node:crypto'
import { serve } from '../apps/server/src/app.js'
import type { Room } from '../packages/contracts/src/index.js'
test(
  'live PG, member-scoped HTTP, socket, idempotence and saved progress',
  { skip: process.env.TR_TEST_DB !== 'yes', timeout: 25000 },
  async (t) => {
    assert.ok(process.env.PGDATABASE?.endsWith('_test'))
    const login = await useProvider(t)
    let server = await serve(0, true)
    t.after(async () => server.close())
    const next = () => randomUUID()
    const cookies: string[] = []
    async function call(i: number, path: string, body?: object, expected = 200, origin?: string) {
      const r = await fetch(server.url + '/api/' + path, {
        method: body ? 'POST' : 'GET',
        headers: {
          Origin: origin ?? server.url,
          'content-type': 'application/json',
          cookie: cookies[i] || '',
        },
        body: body ? JSON.stringify({ requestId: next(), ...body }) : undefined,
      })
      if (r.headers.get('set-cookie')) cookies[i] = r.headers.get('set-cookie')!.split(';')[0]
      const obj = await r.json()
      assert.equal(r.status, expected, JSON.stringify(obj).slice(0, 180))
      return obj as Room
    }
    await call(0, 'rooms', { nick: 'test', story: 'train' }, 403, 'https://wrong.invalid')
    const oldGuest = 'trgame_guest=' + 'a'.repeat(64)
    cookies[5] = oldGuest
    for (const i of [5, 6]) {
      await call(i, 'rooms', { nick: 'guest', story: 'tape' }, 401)
      await call(i, 'join', { code: 'ABCDEF', nick: 'guest' }, 401)
      await call(i, 'rooms/ABCDEF', undefined, 401)
      await call(i, 'rooms/ABCDEF/command', { type: 'submit', round: 1, text: '观察' }, 401)
    }
    const anon = io(server.url, {
      extraHeaders: { Origin: server.url, Cookie: oldGuest },
      transports: ['websocket'],
      reconnection: false,
    })
    await new Promise<void>((resolve, reject) =>
      anon.once('connect', () => reject(Error('guest accepted'))).once('connect_error', () => resolve()),
    )
    anon.close()
    for (let i = 0; i < 5; i++) cookies[i] = login(i)
    const cmd = { requestId: next(), story: 'train', nick: 'test' }
    const first = await call(0, 'rooms', cmd)
    const { code } = first
    assert.equal((await call(0, 'rooms', cmd)).code, code)
    await call(0, 'rooms', { ...cmd, nick: 'x' }, 409)
    const path = 'rooms/' + code,
      action = path + '/command'
    await call(1, path, undefined, 403)
    for (let i = 1; i < 4; i++) await call(i, 'join', { code, nick: 'test' + i })
    await call(4, 'join', { code, nick: 'other' }, 409)
    const screen = await call(4, path)
    assert.equal(screen.spectator, true)
    assert.equal(screen.members.length, 4)
    await call(4, action, { type: 'chat', text: 'test' }, 403)
    const observer = io(server.url, {
      extraHeaders: { Origin: server.url, Cookie: cookies[4] },
      transports: ['websocket'],
    })
    t.after(() => {
      observer.close()
    })
    await new Promise<void>((resolve, reject) =>
      observer.on('connect', resolve).on('connect_error', reject),
    )
    await new Promise<void>((resolve, reject) =>
      observer
        .timeout(3000)
        .emit('watch', code, (err: Error | null, ok: boolean) =>
          ok ? resolve() : reject(err || new Error('spectator denied')),
        ),
    )
    const watching = new Promise<void>((resolve) => observer.once('changed', resolve))
    const socket = io(server.url, {
      extraHeaders: { Origin: server.url, Cookie: cookies[0] },
      transports: ['websocket'],
    })
    t.after(() => {
      socket.close()
    })
    await new Promise<void>((resolve, reject) => socket.on('connect', resolve).on('connect_error', reject))
    const event = new Promise<void>((resolve) => socket.once('changed', resolve))
    const ready = first.seats.map((s) => ({ type: 'ready', seat: s.id, card: s.card }))
    await call(0, action, ready[0])
    await event
    await watching
    observer.close()
    await call(1, action, ready[0], 409)
    await Promise.all([1, 2, 3].map((i) => call(i, action, ready[i])))
    await call(1, action, { type: 'start' }, 400)
    await call(0, action, { type: 'start' })
    const views = await Promise.all([0, 1, 2, 3].map((i) => call(i, path)))
    const sub = views.map((v) => ({
      type: 'submit',
      requestId: next(),
      round: v.round,
      choice: v.choices[0].id,
    }))
    await Promise.all([0, 1, 2, 3, 2].map((i) => call(i, action, sub[i])))
    const after = await call(0, path)
    assert.equal(after.round, 2)
    assert.equal(after.left, after.total - 1)
    await call(3, action, { ...sub[3], requestId: next() }, 409)
    await call(0, action, { type: 'chat', text: '悄悄话', to: views[1].me })
    assert.ok(JSON.stringify(await call(1, path)).includes('悄悄话'))
    assert.ok(!JSON.stringify(await call(3, path)).includes('悄悄话'))
    socket.close()
    await server.close()
    server = await serve(0, true)
    assert.deepEqual((await call(0, path)).feed, after.feed)
  },
)
test(
  'invalid actions include a reference without copying player input',
  { skip: process.env.TR_TEST_DB !== 'yes' },
  async (t) => {
    const login = await useProvider(t)
    const app = await serve(0, true)
    t.after(() => app.close())
    const res = await fetch(app.url + '/api/rooms/BAD/command', {
      method: 'POST',
      headers: { cookie: login(0), origin: app.url, 'content-type': 'application/json' },
      body: JSON.stringify({ text: '玩家隐私不写进日志' }),
    })
    assert.equal(res.status, 400)
    const body = await res.json()
    assert.match(body.trace, /^[A-F0-9]{10}$/)
    assert.equal(body.trace, res.headers.get('x-request-id'))
    assert.doesNotMatch(JSON.stringify(body), /玩家隐私/)
  },
)
