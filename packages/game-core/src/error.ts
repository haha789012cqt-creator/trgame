export class GameError extends Error {
  constructor(
    message: string,
    readonly status = 400,
    readonly reason?: string,
  ) {
    super(message)
  }
}
export function ensure(ok: unknown, message: string, status = 400): asserts ok {
  if (!ok) throw new GameError(message, status)
}
