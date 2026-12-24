import { loadLibrary } from './library.js'
import { GameError, ensure } from '../../../packages/game-core/src/error.js'
try {
  const { packs, retired } = loadLibrary(process.env.TR_PACKS || 'scenarios/demo')
  const active = Object.values(packs).filter((p) => !retired.has(p.story))
  ensure(active.length, '没有可上架的剧本')
  for (const p of active) {
    const nodes = Object.values(p.nodes)
    const art = new Set(nodes.flatMap((n) => (n.art ? [n.art] : [])))
    console.log(
      p.story,
      '节点',
      nodes.length,
      '地点',
      p.atlas?.length ?? 0,
      '人物',
      p.people?.length ?? 0,
      '插画',
      art.size,
    )
  }
  console.log('上架', active.length, '归档', Object.keys(packs).length - active.length)
} catch (err) {
  console.error(err instanceof GameError ? err.message : '剧本目录读取失败')
  process.exitCode = 1
}
