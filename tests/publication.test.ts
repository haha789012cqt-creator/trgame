import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { packSchema, type Pack } from '../packages/game-core/src/pack.js'
import { publicationIssues } from '../packages/game-core/src/publication.js'
const sample = () => packSchema.parse(JSON.parse(readFileSync('scenarios/demo/city2.json', 'utf8')))
test('a public rehearsal meets the publication rules without changing the saved version', () => {
  const p = sample(),
    before = JSON.stringify(p)
  assert.deepEqual(publicationIssues(p), [])
  assert.equal(JSON.stringify(p), before)
})
const invalid: [string, (p: Pack) => void][] = [
  [
    '地图缺少地点',
    (p) => {
      p.atlas!.pop()
    },
  ],
  [
    '地点缺少说明',
    (p) => {
      p.atlas![0].description = '  '
    },
  ],
  [
    '地点重名',
    (p) => {
      p.atlas!.push(p.atlas![0])
    },
  ],
  [
    '开场缺少插画',
    (p) => {
      delete p.nodes.start.art
    },
  ],
  [
    '插画缺少地点',
    (p) => {
      delete p.nodes.road.scene
    },
  ],
  [
    '缺少第二幅插画',
    (p) => {
      p.nodes.road.art = p.nodes.start.art
    },
  ],
  [
    '人物未登记',
    (p) => {
      p.people = []
    },
  ],
  [
    '人物缺少身份或立场',
    (p) => {
      p.people![0].stance = ''
    },
  ],
  [
    '人物称呼重复',
    (p) => {
      p.people!.push(p.people![0])
    },
  ],
  [
    '开场缺少目标',
    (p) => {
      delete p.nodes.start.goal
    },
  ],
  [
    '结局缺少离场裁定',
    (p) => {
      delete p.nodes.exit.steps[0].exit
    },
  ],
  [
    '节点不可达',
    (p) => {
      p.nodes.island = p.nodes.exit
    },
  ],
  [
    '无法通往结局',
    (p) => {
      p.nodes.exit.steps = [{ next: 'clash' }]
    },
  ],
  [
    '缺少敌方数值',
    (p) => {
      delete p.nodes.clash.encounter!.foes
    },
  ],
]
for (const [reason, change] of invalid)
  test('publication blocks ' + reason, () => {
    const p = sample()
    change(p)
    assert.ok(publicationIssues(p).some((i) => i.includes(reason)))
  })
