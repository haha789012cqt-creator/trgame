import { useProvider } from './provider.js'
import { serve } from '../apps/server/src/app.js'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { setTimeout as delay } from 'node:timers/promises'
import { io } from 'socket.io-client'
import type { Room } from '../packages/contracts/src/index.js'

test(
  'authenticated server narration, voluntary pause, resume after restart, no spectator turns',
  { skip: process.env.TR_TEST_DB !== 'yes', timeout: 26000 },
  async (t) => {
    assert.ok(process.env.PGDATABASE?.endsWith('_test'))
    const cookie = await useProvider(t)
    let server = await serve(0, true)
    t.after(async () => server.close())
    async function request(path: string, data?: object, id = 0, expected = 200) {
      const res = await fetch(server.url + '/api/' + path, {
        method: data ? 'POST' : 'GET',
        headers: { 'content-type': 'application/json', origin: server.url, cookie: cookie(id) },
        body: data ? JSON.stringify({ requestId: randomUUID(), ...data }) : undefined,
      })
      const result = await res.json()
      assert.equal(res.status, expected, JSON.stringify(result).slice(0, 120))
      return result as Room
    }
    const room = await request('rooms', { story: 'pier', nick: '旅人' })
    const url = 'rooms/' + room.code,
      cmd = url + '/command'
    await request(cmd, { type: 'ready', seat: 'B', card: room.seats[1].card })
    let r = await request(cmd, { type: 'start' })
    assert.equal(r.flow?.mode, 'reading')
    const sceneRevision = r.flow!.revision
    const connect = async () => {
      const s = io(server.url, {
        auth: { code: room.code },
        extraHeaders: { Cookie: cookie(0), Origin: server.url },
        transports: ['websocket'],
      })
      await new Promise<void>((ok, no) => s.once('connect', ok).once('connect_error', no))
      t.after(() => {
        s.close()
      })
      return s
    }
    let s = await connect()
    await request(cmd, { type: 'raiseHand', sceneRevision }, 1, 403)
    const hand = { type: 'raiseHand', requestId: randomUUID(), sceneRevision }
    r = await request(cmd, hand)
    assert.ok(r.flow?.handId)
    assert.equal((await request(cmd, hand)).flow?.handId, r.flow.handId)
    const id = r.flow.handId
    await delay(3100)
    assert.equal((await request(url)).feed.length, r.feed.length)
    await request(cmd, { type: 'intervene', sceneRevision, handId: id, text: '问路' }, 1, 403)
    const say = { type: 'intervene', requestId: randomUUID(), sceneRevision, handId: id, text: '问路' }
    await request(cmd, { ...say, choice: 'map' }, 0, 400)
    const [first, duplicate] = await Promise.all([request(cmd, say), request(cmd, say)])
    assert.deepEqual(duplicate.feed, first.feed)
    assert.ok(first.feed.some((l) => l.text.includes('方向')))
    assert.equal((await request(cmd, say)).feed.length, first.feed.length)
    s.close()
    await server.close()
    await delay(3300)
    server = await serve(0, true)
    const watch = await request(url + '?playback=poll', undefined, 1)
    assert.equal(watch.feed.length, first.feed.length)
    assert.equal(watch.flow?.canRaise, false)
    s = await connect()
    for (let i = 0; i < 48; i++) {
      r = await request(url)
      if (r.flow?.mode === 'decision') break
      await delay(225)
    }
    assert.equal(r.round, 1)
    assert.ok(r.canAct)
    const spectator = await request(url, undefined, 1)
    assert.ok(
      !spectator.prompt && !spectator.choices.length && !spectator.feed.some((l) => l.text === r.prompt),
    )
    const chat = await request(cmd, { type: 'submit', round: 1, text: '上车以后能在中途下车吗？' })
    assert.ok(chat.canAct && chat.phase === 'play' && !chat.pending)
    assert.equal(chat.round, 1)
    const ended = await request(cmd, { type: 'submit', round: 1, choice: 'home' })
    assert.equal(ended.phase, 'end')
    assert.equal(ended.ending, '抵达')
    s.close()
  },
)
