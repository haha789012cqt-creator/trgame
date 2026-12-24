import { createServer } from 'node:http'
import type { TestContext } from 'node:test'
export async function useProvider(t: TestContext, permissions?: (id: number) => string[]) {
  const old = process.env.IDENTITY_URL
  const mock = createServer((req, res) => {
    const match = /^kotobit_session=development-user-(\d+)$/.exec(req.headers.cookie || '')
    if (!match) {
      res.writeHead(401)
      res.end()
      return
    }
    res.end(
      JSON.stringify({
        id: Number(match[1]),
        permissions: permissions?.(Number(match[1])),
        display_name: '成员' + match[1],
        is_active: true,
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
  if (!addr || typeof addr === 'string') throw Error('mock')
  process.env.IDENTITY_URL = 'http://127.0.0.1:' + addr.port
  return (i: number) => 'kotobit_session=development-user-' + (i + 1)
}
