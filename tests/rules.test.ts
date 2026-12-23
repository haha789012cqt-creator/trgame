import test from 'node:test'
import assert from 'node:assert/strict'
import { level, roll } from '../packages/game-core/src/dice.js'
import { seats, validate, skills } from '../packages/game-core/src/cards.js'
test('D100 floors, fumbles and threshold', () => {
  assert.deepEqual(
    [1, 13, 14, 32, 33, 65, 66, 100].map((v) => level(v, 65)),
    ['crit', 'extreme', 'hard', 'hard', 'regular', 'regular', 'fail', 'fumble'],
  )
  assert.equal(level(96, 49), 'fumble')
  assert.equal(level(96, 50), 'fail')
  const d = [2, 4]
  const r = roll('r', '侦查', 65, '困难', 0, () => d.shift()!)
  assert.equal(r.value, 42)
  assert.equal(r.success, false)
})
test('bonus and penalty share one units die, 00 and 0 yield 100', () => {
  for (const bonus of [1, -1]) {
    const d = [0, 0, 4]
    const r = roll('r', '侦查', 65, '普通', bonus, () => d.shift()!)
    assert.deepEqual(r.vals, [100, 40])
    assert.equal(r.value, bonus > 0 ? 40 : 100)
  }
})
test('seat ownership and legal budgets', () => {
  const seats4 = seats('train')
  assert.equal(seats4.length, 4)
  for (const s of seats4) assert.equal(validate('train', s.id, s.card).name, s.card.name)
  const b = structuredClone(seats4[1].card)
  assert.equal(skills(b).侦查, 65)
  b.int.侦查 = 100
  assert.throws(() => validate('train', 'B', b))
  assert.throws(() => validate('train', 'A', seats4[1].card))
  assert.equal(skills(seats('tape')[0].card).聆听, 70)
})
