import { createHash } from 'node:crypto'
import { ensure, GameError } from '../../../packages/game-core/src/error.js'
export const hash = (s: string) => createHash('sha256').update(s).digest('hex')
export type Identity = { uid: string; name: string; loggedIn: boolean; admin?: true }
function cookie(raw: string, name: string) {
  return raw
    .split(';')
    .map((s) => s.trim())
    .find((p) => p.startsWith(name + '='))
    ?.slice(name.length + 1)
}
export async function identity(raw: string): Promise<Identity> {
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
    const user = (await response.json()) as {
      is_active: boolean
      id: number
      display_name: string
      permissions?: unknown
    }
    ensure(user.is_active === true && Number.isSafeInteger(user.id), '此账号不可用', 403)
    return {
      uid: hash('kotobit:' + user.id),
      name: String(user.display_name).slice(0, 24),
      loggedIn: true,
      ...(Array.isArray(user.permissions) && user.permissions.includes('admin.access')
        ? { admin: true as const }
        : {}),
    }
  }
  return { uid: '', name: '', loggedIn: false }
}

// The provider retains credentials. An alias is pinned to both the numeric identifier
// and the immutable provider id, so it cannot transfer if an account is recreated.
export async function signIn(account: string, password: string, raw: string) {
  const base = process.env.IDENTITY_URL
  ensure(base, '账号服务尚未配置', 503)
  const table = JSON.parse(process.env.TR_ALIASES || '{}') as Record<string, { phone: string; id: number }>
  const name = account.trim().toLowerCase()
  const alias = Object.hasOwn(table, name) ? table[name] : undefined
  const phone = alias?.phone || name
  const denied = '账号或密码不正确，请重试'
  ensure(/^\+?\d{6,20}$/.test(phone), denied, 401)
  const previous = cookie(raw, 'kotobit_session')
  const res = await fetch(base + '/api/auth/login', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(previous && /^[\w.-]{10,500}$/.test(previous) ? { cookie: 'kotobit_session=' + previous } : {}),
    },
    body: JSON.stringify({ phone, password }),
    redirect: 'error',
    signal: AbortSignal.timeout(7000),
  }).catch(() => null)
  ensure(res && res.status < 500, '账号服务暂不可用', 503)
  ensure(res.ok, denied, 401)
  const user = (await res.json()) as { id: number; is_active: boolean }
  ensure(
    user.is_active === true && Number.isSafeInteger(user.id) && (!alias || user.id === alias.id),
    denied,
    401,
  )
  const header = res.headers.getSetCookie().find((x) => x.startsWith('kotobit_session='))
  const session = header?.split(';')[0]
  ensure(session && /^kotobit_session=[\w.-]{10,500}$/.test(session), '未获得有效会话', 503)
  const maxAge = header?.match(/;\s*max-age=(\d+)/i)?.[1]
  return (
    session +
    '; Path=/; HttpOnly; SameSite=Lax' +
    (maxAge ? '; Max-Age=' + maxAge : '') +
    (process.env.NODE_ENV === 'production' ? '; Secure' : '')
  )
}
