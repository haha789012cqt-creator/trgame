import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join as filepath } from 'node:path'
import { ensure, GameError } from '../../../packages/game-core/src/error.js'
import { packSchema, verifyPack } from '../../../packages/game-core/src/pack.js'
import { publicationIssues } from '../../../packages/game-core/src/publication.js'

export function loadLibrary(packDir: string) {
  // Archive data is needed to read the original version of existing rooms.
  // The four retired IDs also stay closed on an older flat deployment layout.
  const retired = new Set(['train', 'tape', 'fog', 'pier'])
  const packs: Record<string, ReturnType<typeof verifyPack>> = Object.create(null)
  for (const dir of [packDir, filepath(packDir, 'archive')]) {
    if (dir !== packDir && !existsSync(dir)) continue
    for (const file of readdirSync(dir)) {
      if (!/^[a-zA-Z][\w-]*\.json$/.test(file)) continue
      const id = file.slice(0, -5)
      ensure(!Object.hasOwn(packs, id), '剧本编号重复：' + id)
      let raw: unknown
      try {
        raw = JSON.parse(readFileSync(filepath(dir, file), 'utf8'))
      } catch {
        throw new GameError(file + ' 无法读取或 JSON 无效')
      }
      const result = packSchema.safeParse(raw)
      if (!result.success) {
        const fields = result.error.issues.slice(0, 8).map((i) => i.path.join('.') + ' ' + i.code)
        throw new GameError(file + ' 结构校验失败 ' + fields.join('、'))
      }
      packs[id] = verifyPack(result.data, id)
      if (dir !== packDir) retired.add(id)
    }
  }
  if (packs.city2) retired.add('city')

  for (const [id, p] of Object.entries(packs)) {
    if (retired.has(id) || (id === 'city' && !p.edition)) continue
    const issues = publicationIssues(p)
    ensure(
      !issues.length,
      id + ' 未达到上架标准（' + issues.length + ' 项） ' + issues.slice(0, 10).join('、'),
    )
  }
  return { packs, retired }
}
