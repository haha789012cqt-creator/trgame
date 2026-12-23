import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { identity } from '../apps/server/src/auth.js'
test('separate anonymous session and reusable identity, fail closed on 401', async (t) => {
  const old = process.env.IDENTITY_URL
  const token = 'opaque-test-cookie'
  let expired = false
  const mock = createServer((req, res) => {
    assert.equal(req.url, '/api/auth/me')
    assert.equal(req.headers.cookie, 'kotobit_session=' + token)
    if (expired) {
      res.writeHead(401)
      res.end()
      return
    }
    res.end(
      JSON.stringify({
        id: 8,
        is_active: true,
        display_name: '小树',
        phone: 'not forwarded',
        permissions: ['admin'],
      }),
    )
  })
  await new Promise<void>((resolve) => mock.listen(0, '127.0.0.1', resolve))
  t.after(() => {
    mock.close()
    if (old === undefined) delete process.env.IDENTITY_URL
    else process.env.IDENTITY_URL = old
  })
  const addr = mock.address()
  assert.ok(addr && typeof addr === 'object')
  process.env.IDENTITY_URL = 'http://127.0.0.1:' + addr.port
  const cookie = 'trgame_guest=' + 'a'.repeat(64)
  const guest = await identity(cookie)
  assert.ok(!guest.uid && !guest.loggedIn)
  const account = await identity(cookie + '; kotobit_session=' + token)
  assert.equal(account.name, '小树')
  assert.equal(Object.keys(account).length, 3)
  assert.notEqual(account.uid, guest.uid)
  expired = true
  await assert.rejects(() => identity(cookie + '; kotobit_session=' + token))
})
