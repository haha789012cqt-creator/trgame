import type { FlowView } from '../../contracts/src/index.js'
import type { Game, Cmd } from './game.js'
import type { Pack, Topic } from './pack.js'
import { ensure } from './error.js'

export type Hand = { id: string; until: number; anchor?: string }
export type Flow = {
  revision: number
  fromId: string
  scene?: string
  cursor: number
  due?: number
  lead?: string
  hands: Record<string, Hand>
  owners: Record<string, string>
  heard: string[]
  nodes: string[]
}
export function nextWindow(g: Game): Flow {
  return {
    revision: (g.flow?.revision ?? 0) + 1,
    fromId: !g.flow && g.feed.length ? g.feed[0].id : String(g.seq + 1),
    scene: g.flow?.scene,
    cursor: 0,
    hands: {},
    owners: g.flow?.owners ?? {},
    heard: g.flow?.heard ?? [],
    nodes: [],
  }
}
export function matches(tags: Set<string>, when = '') {
  return when.split('|').some((group) =>
    group
      .trim()
      .split(/\s+/)
      .every((t) => !t || (t.startsWith('!') ? !tags.has(t.slice(1)) : tags.has(t))),
  )
}
// The server injects wall time. The deadline applies only to a voluntary draft, never a required decision.
const lease = 60000
export function expireHands(g: Game, now: number) {
  const flow = g.flow
  if (!flow) return false
  let changed = false
  for (const [seat, hand] of Object.entries(flow.hands))
    if (hand.until <= now) {
      delete flow.hands[seat]
      changed = true
    }
  return changed
}
export function nextWake(g: Game) {
  if (!g.flow || g.phase !== 'play') return
  const hands = Object.values(g.flow.hands)
  return hands.length ? Math.min(...hands.map((h) => h.until)) : g.flow.due
}
export function validateHand(g: Game, seat: string, c: Cmd, now: number) {
  const f = g.flow
  ensure(
    g.phase === 'play' && seat && f && c.sceneRevision === f.revision,
    '场景已经变化，先看看刚发生的事。',
    409,
  )
  const h = f.hands[seat]
  ensure(h && h.id === c.handId && h.until > now, '插话已收起。草稿还在，可以重新举手。', 409)
  return h
}
export function raise(g: Game, seat: string, c: Cmd, now: number) {
  const f = g.flow
  ensure(
    g.phase === 'play' && seat && f && c.sceneRevision === f.revision && !g.pending[seat],
    '这句话所在的场景已经结束。',
    409,
  )
  ensure(!f.hands[seat], '已经举手了', 409)
  if (c.anchorEventId !== undefined)
    ensure(
      g.feed.some(
        (l) =>
          l.id === c.anchorEventId &&
          Number(l.id) >= Number(f.fromId) &&
          !l.to &&
          !l.roll &&
          !l.seat &&
          !l.segment,
      ),
      '请选当前场景的一句公开叙述。',
      409,
    )
  f.hands[seat] = { id: 'h' + ++g.seq, until: now + lease, anchor: c.anchorEventId }
}
export function handChoices(g: Game, p: Pack, seat: string): Topic[] {
  const f = g.flow
  if (g.phase !== 'play' || !f || !seat || !g.players.some((u) => u.seat === seat)) return []
  const holding = g.players.find((u) => u.seat === seat)?.progress?.items ?? []
  const tags = new Set(g.flags)
  return f.nodes
    .flatMap((id) => p.nodes[id].talk ?? [])
    .filter(
      (t) =>
        !t.after ||
        g.feed.some(
          (l) =>
            Number(l.id) >= Number(f.fromId) && !l.seat && !l.improv && !l.to && l.text.includes(t.after!),
        ),
    )
    .filter((t) => !f.heard.includes(t.id) && (!t.use || holding.includes(t.use)) && matches(tags, t.when))
}
export function release(g: Game, seat: string, now: number, renew = false) {
  const f = g.flow!
  if (renew) {
    f.hands[seat].until = now + lease
    return
  }
  delete f.hands[seat]
  if (f.due != null) f.due = Math.max(f.due, now + 2000)
}
export function flowView(g: Game, p: Pack, seat: string): FlowView | undefined {
  const f = g.flow
  if (!f || g.phase !== 'play') return
  const own = f.hands[seat]
  return {
    mode: p.nodes[g.node].passage ? 'reading' : 'decision',
    revision: f.revision,
    fromId: f.fromId,
    lead: g.players.find((u) => u.seat === f.lead)?.id,
    canRaise: !!seat && !own && !g.pending[seat],
    handId: own?.id,
    anchorEventId: own?.anchor,
    heldBy: g.players.filter((u) => u.seat && f.hands[u.seat]).map((u) => u.id),
  }
}
export function personalize(g: Game, text: string, seat?: string) {
  return text.replace(/\{([a-zA-Z][\w-]*)\}/g, (_, key: string) => {
    const owner = key === 'self' ? seat : g.flow?.owners[key]
    return g.players.find((m) => m.seat === owner)?.card?.name ?? '同行的人'
  })
}
