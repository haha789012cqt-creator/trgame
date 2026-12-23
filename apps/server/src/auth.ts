import { createHash, randomBytes } from 'node:crypto'
import { ensure, GameError } from '../../../packages/game-core/src/error.js'
export const hash = (s: string) => createHash('sha256').update(s).digest('hex')
export type Identity = { uid: string; name: string; loggedIn: boolean }
function cookie(raw: string, name: string) {
  return raw
    .split(';')
    .map((s) => s.trim())
    .find((p) => p.startsWith(name + '='))
    ?.slice(name.length + 1)
}
export async function identity(raw: string, set?: (value: string) => void): Promise<Identity> {
  const kt = cookie(raw, 'kotobit_session')
  const base = process.env.IDENTITY_URL
  if (kt && base) {
    ensure(/^[\w.-]{10,500}$/.test(kt), '登录已过期，请返回主站', 401)
    const response = await fetch(base + '/api/auth/me', {
      headers: { cookie: 'kotobit_session=' + kt },
      redirect: 'error',
      signal: AbortSignal.timeout(3500),
    }).catch(() => null)
    ensure(response, '登录暂不可用，请稍后再试', 503)
    if (response.status === 401) throw new GameError('账号会话已失效，请返回主站重新登录或退出', 401)
    ensure(response.ok, '账号核验失败', 503)
    const user = (await response.json()) as { is_active: boolean; id: number; display_name: string }
    ensure(user.is_active && Number.isSafeInteger(user.id), '此账号不可用', 403)
    return {
      uid: hash('kotobit:' + user.id),
      name: String(user.display_name).slice(0, 24),
      loggedIn: true,
    }
  }
  let v = cookie(raw, 'trgame_guest')
  if (!v || !/^\w{64}$/.test(v)) {
    ensure(set, '请重新载入页面', 401)
    v = randomBytes(32).toString('hex')
    set(
      'trgame_guest=' +
        v +
        '; Max-Age=2592000; HttpOnly; SameSite=Lax; Path=/' +
        (process.env.NODE_ENV === 'production' ? '; Secure' : ''),
    )
  }
  return { uid: hash('guest:' + v), name: '', loggedIn: false }
}
