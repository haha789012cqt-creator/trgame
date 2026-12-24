import { test } from 'node:test'
import assert from 'node:assert/strict'
import { seats, validate, skills } from '../packages/game-core/src/cards.js'
import * as cards from '../packages/game-core/src/cards.js'

const free = {
  name: '甘棠',
  job: '木匠',
  school: '青山堂',
  look: '独眼',
  bond: '归还一把伞',
  bio: '打算回家',
  attr: [65, 60, 55, 70, 40, 55, 60, 50, 60],
  occ: { 罗汉拳: 60, 轻功: 50, 闪避: 30, 急救: 20 },
  int: {},
  trained: ['罗汉拳', '轻功'],
  kit: '行医囊',
}
test('one independent custom hero can occupy any seat without changing training, kit or job', () => {
  for (const s of 'ABCD') {
    const c = validate('jianghu', s, free)
    assert.deepEqual(c, free)
    assert.equal(skills(c, 'jianghu').罗汉拳, 65)
    assert.equal(skills(c, 'jianghu').剑法, 0)
  }
  assert.equal(seats('jianghu').length, 4)
})
test('all prebuilt heroes obey the same free point, training and equipment limits', () => {
  assert.ok(cards.heroRules)
  assert.ok(cards.heroRules.templates.length >= 4)
  for (const c of cards.heroRules.templates) assert.deepEqual(validate('jianghu', 'B', c), c)
  for (const patch of [
    { attr: [...free.attr.slice(0, 8), 65] },
    { attr: [...free.attr.slice(0, 8), 51] },
    { trained: ['轻功'] },
    { trained: ['轻功', '罗汉拳', '剑法'] },
    { kit: '仙丹' },
    { occ: { 登仙: 1 } },
    { occ: { 罗汉拳: 76 } },
    { int: { 攀爬: 20 } },
    { growth: { 剑法: 80 } },
    { occ: { 罗汉拳: 70, 轻功: 70, 闪避: 55, 潜行: 60, 说服: 70 } },
  ])
    assert.throws(() => validate('jianghu', 'A', { ...free, ...patch }))
})
