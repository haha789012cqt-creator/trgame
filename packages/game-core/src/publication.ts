import type { Pack } from './pack.js'

// Only apply these editorial checks to new releases. Never normalise an old room's pack.
export function publicationIssues(p: Pack): string[] {
  const errors: string[] = []
  const issue = (where: string, why: string) => errors.push(where + ' · ' + why)
  if (p.edition !== 2 || p.cast !== 'jianghu') issue('story', '新本须使用第二版冒险规则')
  const first = p.nodes.start
  if (!first?.goal?.trim()) issue('start', '开场缺少目标')
  if (!first?.scene?.trim()) issue('start', '开场缺少地点')
  if (!first?.art) issue('start', '开场缺少插画')
  const places = new Set<string>(),
    names = new Set<string>()
  for (const [i, a] of (p.atlas ?? []).entries()) {
    const where = 'atlas.' + i
    if (!a.name.trim() || a.name !== a.name.trim()) issue(where, '地点名称无效')
    if (places.has(a.name)) issue(where, '地点重名')
    if (!a.description.trim() || a.description.trim() === a.name) issue(where, '地点缺少说明')
    places.add(a.name)
  }
  for (const [i, n] of (p.people ?? []).entries()) {
    const where = 'people.' + i
    if (
      !n.description.trim() ||
      !n.stance.trim() ||
      n.changes?.some((c) => !c.stance.trim() || !c.when.trim())
    )
      issue(where, '人物缺少身份或立场')
    for (const key of [n.name, ...(n.aliases ?? [])]) {
      if (!key.trim() || key !== key.trim()) issue(where, '人物称呼无效')
      if (names.has(key)) issue(where, '人物称呼重复')
      names.add(key)
    }
  }
  const scenes = new Set<string>(),
    art = new Set<string>()
  const reached = new Set(['start']),
    finishes = new Set<string>()
  const previous = new Map<string, string[]>()
  for (const [id, n] of Object.entries(p.nodes)) {
    if (!n.chapter?.trim()) issue(id, '缺少章节')
    if (n.scene !== undefined) {
      scenes.add(n.scene)
      if (!places.has(n.scene)) issue(id, '地图缺少地点')
    }
    if (n.art) {
      if (!n.scene?.trim()) issue(id, '插画缺少地点')
      art.add(n.art)
    }
    if (n.encounter && !n.encounter.foes?.length) issue(id, '缺少敌方数值')
    for (const line of [...n.enter, ...n.steps, ...(n.talk ?? []).flatMap((t) => t.steps)]) {
      if (line.as && !names.has(line.as)) issue(id, '人物未登记')
      if (line.end) {
        finishes.add(id)
        if (!line.exit) issue(id, '结局缺少离场裁定')
      }
      if (line.next) {
        const incoming = previous.get(line.next) ?? []
        incoming.push(id)
        previous.set(line.next, incoming)
      }
    }
  }
  if (scenes.size > 1 && art.size < 2) issue('art', '多地点剧本缺少第二幅插画')
  // Follow all possible routes, regardless of conditions. Playtests cover the actual flags.
  for (const id of reached) for (const s of p.nodes[id]?.steps ?? []) if (s.next) reached.add(s.next)
  for (const id of finishes) for (const from of previous.get(id) ?? []) finishes.add(from)
  for (const id of Object.keys(p.nodes)) {
    if (!reached.has(id)) issue(id, '节点不可达')
    if (!finishes.has(id)) issue(id, '无法通往结局')
  }
  return errors
}
