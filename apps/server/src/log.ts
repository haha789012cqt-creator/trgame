import { AsyncLocalStorage } from 'node:async_hooks'
import { randomBytes } from 'node:crypto'
import type { Request, Response, NextFunction } from 'express'
const scope = new AsyncLocalStorage<{ trace: string }>()
const fields = [
  'status',
  'round',
  'before',
  'after',
  'source',
  'story',
  'action',
  'cause',
  'durationMs',
  'providerMs',
  'tokens',
  'finish',
  'tries',
  'free',
  'length',
  'decision',
  'rolls',
  'settled',
  'replay',
  'scope',
  'kind',
  'phase',
  'queue',
  'stage',
  'method',
  'verb',
  'mode',
] as const
type Detail = Partial<Record<(typeof fields)[number], boolean | string | number | undefined>>
// Never forward request bodies, paths, user names, IDs, provider output, error objects or headers.
export function audit(event: string, attrs: Detail = {}) {
  const values: Record<string, unknown> = {}
  for (const k of fields) {
    const v = attrs[k]
    if (
      typeof v === 'number' ||
      typeof v === 'boolean' ||
      (typeof v === 'string' && /^[a-zA-Z0-9_.@-]{1,64}$/.test(v))
    )
      values[k] = v
  }
  console.log(
    JSON.stringify({ time: new Date().toISOString(), event, trace: scope.getStore()?.trace, ...values }),
  )
}
export function tracing(req: Request, res: Response, next: NextFunction) {
  const started = Date.now(),
    trace = randomBytes(5).toString('hex').toUpperCase()
  res.setHeader('X-Request-Id', trace)
  scope.run({ trace }, () => {
    const report = (stage: string) => {
      if (req.method !== 'GET' || res.statusCode >= 400 || stage === 'aborted')
        scope.run({ trace }, () =>
          audit('http', {
            stage,
            method: req.method,
            status: res.statusCode,
            durationMs: Date.now() - started,
          }),
        )
    }
    res.on('close', () => report(res.writableFinished ? 'complete' : 'aborted'))
    next()
  })
}
export const traceId = () => scope.getStore()?.trace
