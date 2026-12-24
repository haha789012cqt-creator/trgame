import type { Game } from '../../../packages/game-core/src/game.js'
import { nextWake } from '../../../packages/game-core/src/flow.js'
import { audit } from './log.js'

type Audience = {
  connections: Map<string, string>
  version: number
  timer?: NodeJS.Timeout
}

// Only an authenticated, seated connection in this room keeps narration running.
// Timers are hints. A transaction rechecks attendance, the persisted deadline and all hands.
export class Playback {
  private rooms = new Map<string, Audience>()
  constructor(private readonly tick: (code: string, present: (g: Game) => boolean) => Promise<Game>) {}

  connected(code: string) {
    return new Set(this.rooms.get(code)?.connections.values())
  }
  attach(g: Game, uid: string, id: string) {
    if (!g.players.some((m) => m.uid === uid)) return
    const room = this.rooms.get(g.code) ?? { connections: new Map<string, string>(), version: -1 }
    this.rooms.set(g.code, room)
    room.connections.set(id, uid)
    this.schedule(g)
    return () => {
      room.connections.delete(id)
      if (!room.connections.size) {
        clearTimeout(room.timer)
        this.rooms.delete(g.code)
      }
    }
  }

  schedule(g: Game) {
    const room = this.rooms.get(g.code)
    if (!room || g.version < room.version) return
    room.version = g.version
    clearTimeout(room.timer)
    const due = nextWake(g)
    if (due == null) return
    const present = (game: Game) =>
      this.rooms.get(g.code) === room &&
      game.players.some((m) => m.seat && Array.from(room.connections.values()).includes(m.uid))
    if (!present(g)) return
    const wake = async () => {
      try {
        this.schedule(await this.tick(g.code, present))
      } catch {
        if (this.rooms.get(g.code) !== room || g.version !== room.version) return
        audit('playback', { status: 'retry' })
        room.timer = setTimeout(wake, 5000)
      }
    }
    room.timer = setTimeout(wake, Math.max(0, due - Date.now()))
  }

  close() {
    for (const room of this.rooms.values()) clearTimeout(room.timer)
    this.rooms.clear()
  }
}
