import type { Level, Roll } from '../../contracts/src/index.js'
export function level(v: number, skill: number): Level {
  if (v === 1) return 'crit'
  if (v >= (skill < 50 ? 96 : 100)) return 'fumble'
  if (v <= Math.floor(skill / 5)) return 'extreme'
  if (v <= Math.floor(skill / 2)) return 'hard'
  return v <= skill ? 'regular' : 'fail'
}
export function roll(
  id: string,
  what: string,
  skill: number,
  difficulty: Roll['difficulty'],
  bonus: number,
  digit: () => number,
): Roll {
  const ones = digit()
  const tens = Array.from({ length: 1 + Math.min(2, Math.abs(bonus)) }, () => digit())
  const vals = tens.map((t) => t * 10 + ones || 100)
  const value = bonus >= 0 ? Math.min(...vals) : Math.max(...vals)
  const grade = level(value, skill)
  const success =
    grade === 'crit' ||
    (grade !== 'fumble' && value <= Math.floor(skill / { 普通: 1, 困难: 2, 极难: 5 }[difficulty]))
  return {
    id,
    what,
    skill,
    difficulty,
    bonus,
    ones,
    tens,
    vals,
    pick: vals.indexOf(value),
    value,
    level: grade,
    success,
  }
}
