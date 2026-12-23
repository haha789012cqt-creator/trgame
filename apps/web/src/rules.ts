import type { Card, Seat } from './contract';

/* 建卡的即时提示，公式沿用原型。最终以服务器校验为准。 */
export const ATTRS = ['力量', '体质', '体型', '敏捷', '外貌', '智力', '意志', '教育'];
export const CREDIT = '信用评级';
const CAP = 80;
const CREDIT_MIN = 10;
const CREDIT_MAX = 40;

export type Base = Record<string, number>;
export type Pool = 'occ' | 'int';

const attr = (c: Card, i: number) => c.attr[i] ?? 0;
export const sum = (o: Record<string, number>) => Object.values(o).reduce((a, b) => a + b, 0);

/** 职业点：教育×2，加敏捷×2；席位 C 用外貌代替敏捷 */
export const occTotal = (seat: string, c: Card) => (attr(c, 7) + (seat === 'C' ? attr(c, 4) : attr(c, 3))) * 2;
export const intTotal = (c: Card) => attr(c, 5) * 2;
export const hpOf = (c: Card) => Math.floor((attr(c, 1) + attr(c, 2)) / 10);
export const finalOf = (base: Base, c: Card, k: string) => (base[k] ?? 0) + (c.occ[k] ?? 0) + (c.int[k] ?? 0);

export const occSkills = (seat: Seat) => Object.keys(seat.card.occ);
export const intSkills = (base: Base) => Object.keys(base).filter(k => k !== CREDIT);

export const copyCard = (c: Card): Card => ({ ...c, attr: [...c.attr], occ: { ...c.occ }, int: { ...c.int } });
export const blankCard = (seat: Seat): Card => ({ name: '', attr: [...seat.card.attr], occ: {}, int: {} });

/** 发送前去掉空白和零投入 */
export function cleanCard(c: Card): Card {
  const trim = (o: Record<string, number>) => Object.fromEntries(Object.entries(o).filter(([, n]) => n > 0));
  return { ...c, name: c.name.trim(), attr: [...c.attr], occ: trim(c.occ), int: trim(c.int) };
}

export function checkCard(seat: string, base: Base, c: Card): string[] {
  const errors: string[] = [];
  const o = sum(c.occ) - occTotal(seat, c);
  const i = sum(c.int) - intTotal(c);
  const credit = finalOf(base, c, CREDIT);
  if (!c.name.trim()) errors.push('给角色起个名字');
  if (o > 0) errors.push(`职业点超出 ${o}`);
  if (i > 0) errors.push(`兴趣点超出 ${i}`);
  for (const k of Object.keys(base)) if (finalOf(base, c, k) > CAP) errors.push(`${k}超过 ${CAP} 的初始上限`);
  if (credit < CREDIT_MIN || credit > CREDIT_MAX) errors.push(`信用评级要在 ${CREDIT_MIN}～${CREDIT_MAX} 之间`);
  return errors;
}

/** 自动补齐：先贴近本席位的预设，再按顺序加到上限。结果固定，可重复 */
export function autofill(seat: Seat, base: Base, card: Card): Card {
  const c = copyCard(card);
  const fill = (pool: Pool, total: number, keys: string[]) => {
    let left = total - sum(c[pool]);
    const add = (k: string, want: number) => {
      const n = Math.max(0, Math.min(want, left, (k === CREDIT ? CREDIT_MAX : CAP) - finalOf(base, c, k)));
      if (n) { c[pool][k] = (c[pool][k] ?? 0) + n; left -= n; }
    };
    keys.forEach(k => add(k, (seat.card[pool][k] ?? 0) - (c[pool][k] ?? 0)));
    keys.filter(k => k !== CREDIT).forEach(k => add(k, CAP));
  };
  fill('occ', occTotal(seat.id, c), occSkills(seat));
  fill('int', intTotal(c), intSkills(base).sort((a, b) => (seat.card.int[b] ?? 0) - (seat.card.int[a] ?? 0)));
  return c;
}

/** 高于基础值的技能，从高到低 */
export function topSkills(base: Base, c: Card): [string, number][] {
  const keys = new Set([...Object.keys(base), ...Object.keys(c.occ), ...Object.keys(c.int)]);
  return [...keys]
    .map((k): [string, number] => [k, finalOf(base, c, k)])
    .filter(([k, v]) => k !== CREDIT && v > (base[k] ?? 0))
    .sort((a, b) => b[1] - a[1]);
}
