import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { randomBytes } from 'node:crypto'
import { serve } from '../apps/server/src/app.js'

test(
  'alias and phone login use the provider, reject invalid attempts, never disclose identity mapping',
  { skip: process.env.TR_TEST_DB !== 'yes' },
  async (t) => {
    const prev = process.env.IDENTITY_URL
    const old = process.env.TR_ALIASES
    const pw = randomBytes(15).toString('base64url'),
      sid = randomBytes(32).toString('base64url')
    const phone = '00000000'
    const mock = createServer(async (req, res) => {
      let text = ''
      for await (const b of req) text += b
      if (req.url === '/api/auth/login') {
        const payload = JSON.parse(text)
        if (payload.phone !== phone || payload.password !== pw) {
          res.writeHead(401)
          res.end()
          return
        }
        res.setHeader('set-cookie', 'kotobit_session=' + sid + '; HttpOnly; Path=/; SameSite=lax')
      } else if (req.headers.cookie !== 'kotobit_session=' + sid) {
        res.writeHead(401)
        res.end()
        return
      }
      res.end(
        JSON.stringify({ id: 42, phone, display_name: '小花', is_active: true, permissions: ['admin'] }),
      )
    })
    await new Promise<void>((resolve) => mock.listen(0, '127.0.0.1', resolve))
    const addr = mock.address()
    if (!addr || typeof addr !== 'object') throw Error('mock')
    process.env.IDENTITY_URL = 'http://127.0.0.1:' + addr.port
    process.env.TR_ALIASES = JSON.stringify({ flower: { phone, id: 42 }, wrong: { phone, id: 40 } })
    const app = await serve(0)
    t.after(async () => {
      await app.close()
      mock.close()
      if (old === undefined) delete process.env.TR_ALIASES
      else process.env.TR_ALIASES = old
      if (prev === undefined) delete process.env.IDENTITY_URL
      else process.env.IDENTITY_URL = prev
    })
    const request = (account: string, password: string, origin = app.url) =>
      fetch(app.url + '/api/login', {
        method: 'POST',
        headers: { origin, 'content-type': 'application/json' },
        body: JSON.stringify({ account, password }),
      })
    assert.equal((await request('flower', pw, 'https://invalid.example')).status, 403)
    assert.equal((await request('flower', 'incorrect')).status, 401)
    assert.equal((await request('wrong', pw)).status, 401)
    assert.equal((await request('toString', pw)).status, 401)
    for (const account of ['Flower', phone]) {
      const resp = await request(account, pw)
      assert.equal(resp.status, 200)
      const cookie = resp.headers.get('set-cookie')!
      assert.match(cookie, /HttpOnly/)
      assert.equal(cookie.split(';')[0], 'kotobit_session=' + sid)
      assert.deepEqual(await resp.json(), { ok: true })
      const home = (await (
        await fetch(app.url + '/api/home', { headers: { cookie: cookie.split(';')[0] } })
      ).json()) as { loggedIn: boolean }
      assert.ok(home.loggedIn)
      assert.doesNotMatch(JSON.stringify(home), /00000000|permissions/)
    }
  },
)
