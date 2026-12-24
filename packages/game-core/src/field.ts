import type { Place, Person, Roll } from '../../contracts/src/index.js'
import type { Game, Player } from './game.js'
import type { Pack } from './pack.js'

// Build the player's journal from authorised historical facts. Never publish the source index.
export function journal(g: Game, p: Pack, reader: Player) {
  if (!reader.seat || g.phase === 'lobby') return {}
  const seen = new Map<string, Place>(),
    people = new Map<string, Person>()
  let scene = ''
  for (const row of g.feed) {
    if (
      (row.to && !row.to.includes(reader.seat)) ||
      row.roll ||
      row.damage ||
      row.seat ||
      row.improv ||
      row.question
    )
      continue
    if (row.segment) {
      const prior = seen.get(scene)
      scene = row.text
      const area = p.atlas?.find((a) => a.name === scene)
      const links = seen.get(scene)?.links ?? []
      if (area?.region && prior?.links && prior.name !== scene) {
        if (!prior.links.includes(scene)) prior.links.push(scene)
        if (!links.includes(prior.name)) links.push(prior.name)
      }
      if (!area?.region || !seen.get(scene)?.links) seen.delete(scene)
      seen.set(scene, {
        name: scene,
        ...(area?.region ? { region: area.region, links } : {}),
        description: area?.description ?? '亲自走过的地点',
        status: scene === g.flow?.scene ? 'current' : 'visited',
        event: row.id,
      })
      continue
    }
    for (const a of p.atlas ?? []) {
      if (!seen.has(a.name) && a.terms.some((w) => row.text.includes(w)))
        seen.set(a.name, {
          name: a.name,
          description: '听闻此地，尚未到达。',
          status: 'heard',
          via: row.who,
          event: row.id,
        })
    }
    for (const n of p.people ?? []) {
      const aliases = [n.name, ...(n.aliases ?? [])]
      const speech = aliases.includes(row.who)
      if (!speech && !aliases.some((w) => row.text.includes(w))) continue
      const ref: Person = people.get(n.name) ?? {
        name: n.name,
        description: n.description,
        stance: n.stance,
        events: [],
      }
      for (const change of n.changes ?? []) if (row.text.includes(change.when)) ref.stance = change.stance
      ref.events.push({ id: row.id, scene: scene || p.scene, text: row.text, speech })
      people.set(n.name, ref)
    }
  }
  for (const a of p.atlas ?? []) {
    if (
      a.chart &&
      reader.progress?.items.includes(a.chart) &&
      (!seen.has(a.name) || seen.get(a.name)!.status === 'heard')
    ) {
      seen.set(a.name, {
        name: a.name,
        description: a.description,
        region: a.region,
        status: 'chart',
        via: a.chart,
      })
    }
  }
  return { atlas: [...seen.values()], people: [...people.values()] }
}

export function fieldResult(pc: Player, r: Roll, tell: (s: string) => void) {
  const h = pc.progress!,
    a = pc.personal!,
    name = pc.card!.name
  if (!r.success) {
    a.edge = -1
    tell(
      name + (r.level === 'fumble' ? '遭遇意外，下一次检定有惩罚骰。' : '失去先机，下一次检定有惩罚骰。'),
    )
    return
  }
  if (r.level === 'regular') return
  a.edge = 1
  const before = a.qi
  if (r.level === 'extreme' || r.level === 'crit')
    a.qi = Math.min(a.maxQi, a.qi + (r.level === 'crit' ? 2 : 1))
  const extra = a.qi > before ? '，真气恢复 ' + (a.qi - before) : ''
  if (r.level === 'crit') {
    if (h.hp < h.maxHp) {
      h.hp++
      tell(name + '趁空包扎，恢复 1 点生命。')
    } else {
      a.edge = 2
      tell(name + '气定神闲，下次检定额外再获一枚奖励骰。')
    }
  }
  tell(name + '占得先机，下次检定有奖励骰' + extra + '。')
}
