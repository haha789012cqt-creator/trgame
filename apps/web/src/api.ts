const BASE = '/trgame/api';

export class ApiError extends Error {
  /** status 为 0 表示没有连上服务器 */
  constructor(message: string, readonly status: number, readonly question = false) {
    super(message);
    this.name = 'ApiError';
  }
}

/* 非 HTTPS 环境没有 randomUUID，退回 getRandomValues */
export function newRequestId(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
}

/* 任何接口发现登录失效，都交给 App 立刻收起页面内容 */
let authLost: () => void = () => undefined;
export function onAuthLost(handler: () => void) {
  authLost = handler;
  return () => { if (authLost === handler) authLost = () => undefined; };
}

async function request<T>(path: string, init: RequestInit, timeout: number, base = BASE): Promise<T> {
  const ctl = new AbortController();
  const timer = window.setTimeout(() => ctl.abort(), timeout);
  try {
    let res: Response;
    let body: unknown;
    try {
      res = await fetch(base + path, { ...init, credentials: 'same-origin', cache: 'no-store', signal: ctl.signal });
      const text = await res.text();
      try { body = text ? JSON.parse(text) : undefined; } catch { body = undefined; }
    } catch {
      throw new ApiError(ctl.signal.aborted ? '服务器太久没有回应，请再试一次' : '连不上服务器，请检查网络', 0);
    }
    if (!res.ok) {
      if (res.status === 401 && path !== '/login') authLost();
      const message = (body as { message?: unknown } | undefined)?.message;
      const trace = res.headers.get('x-request-id');
      const detail = typeof message === 'string' ? message : '请求没有成功（'+res.status+'）';
      if ((body as {kind?: string}|undefined)?.kind==='question') throw new ApiError(detail, res.status, true);
      throw new ApiError(trace ? detail + ' · 反馈码 ' + trace : detail, res.status);
    }
    return body as T;
  } finally {
    window.clearTimeout(timer);
  }
}

export const get = <T>(path: string) => request<T>(path, { method: 'GET' }, 12_000);

/* 断网时用同一个 requestId 重发一次，服务器据此去重，不会重复执行 */
export async function post<T>(path: string, data: Record<string, unknown>): Promise<T> {
  const init: RequestInit = {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...data, requestId: newRequestId() }),
  };
  try {
    return await request<T>(path, init, 60_000);
  } catch (e) {
    if (!(e instanceof ApiError) || e.status !== 0) throw e;
    await new Promise(r => window.setTimeout(r, 800));
    return request<T>(path, init, 60_000);
  }
}

const json = (body: unknown): RequestInit => ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

/** 只提交一次，不自动重试；成功后由服务器写入 HttpOnly Cookie */
export const login = (account: string, password: string) => request<unknown>('/login', json({ account, password }), 20_000);

export async function logout(): Promise<void> {
  try {
    await request<unknown>('/logout', { method: 'POST' }, 20_000, '/api/auth');
  } catch (e) {
    if (!(e instanceof ApiError && e.status === 401)) throw e; // 早已失效，等同退出
  }
}

export const messageOf = (e: unknown) => (e instanceof Error && e.message ? e.message : '出了点问题，请再试一次');
