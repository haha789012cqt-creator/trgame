import type { Card, Hero, HeroRules, Invention } from './contract';
import { fateOf } from './fate';

/* 侠客建卡的即时提示。数值表全部来自服务器，这里只做同样的加减，最终以服务器校验为准。 */
export const LIMITS = { name: 16, job: 16, school: 16, look: 60, bond: 60, bio: 150 } as const;
export type TextField = keyof typeof LIMITS;
export const ATTR = { min: 30, max: 80, step: 5, high: 75, highs: 2 } as const;
export const SKILL_CAP = 80;
export const TRAIN_MAX = 2;

/** 自创项：最多三项，其中属性至多一项。数值就是最终值，从同一份预算里扣 */
export const OWN = { max: 3, attrs: 1, name: 12, descMin: 4, desc: 100, min: 5, value: 80, step: 5 } as const;
const OWN_NAME = /^[\p{Script=Han}A-Za-z0-9]{1,12}$/u;

export type Part = 'who' | 'attr' | 'art' | 'skill' | 'own';
export interface Problem { part: Part; text: string }

const total = (list: number[]) => list.reduce((a, b) => a + b, 0);
const has = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);

export const hpOf = (c: Card) => Math.floor(((c.attr[1] ?? 0) + (c.attr[2] ?? 0)) / 10);
export const qiOf = (c: Card) => Math.floor((c.attr[8] ?? 0) / 10);
export const finalOf = (r: HeroRules, c: Card, k: string) => (r.base[k] ?? 0) + (c.occ[k] ?? 0);
export const customOf = (c: Card): Invention[] => c.custom ?? [];
const spentOn = (c: Card, kind: Invention['kind']) => total(customOf(c).filter(x => x.kind === kind).map(x => x.value));
const highsOf = (c: Card) => [...c.attr, ...customOf(c).filter(x => x.kind === 'attribute').map(x => x.value)].filter(v => v >= ATTR.high).length;
export const attrLeft = (r: HeroRules, c: Card) => r.budget - total(c.attr) - spentOn(c, 'attribute');
export const skillLeft = (r: HeroRules, c: Card) => r.skillPoints - total(Object.values(c.occ)) - spentOn(c, 'skill');
/** 自创项在标准场合下相当于哪一项，只能从这些里选 */
export const basisOf = (r: HeroRules, kind: Invention['kind']) => (kind === 'attribute' ? r.attributes.slice(0, 8) : Object.keys(r.base).filter(k => !has(r.disciplines, k)));

/** 能投点的技能：学过的专长排在前面，没学的专长不出现 */
export const skillsOf = (r: HeroRules, c: Card) => {
  const arts = (c.trained ?? []).filter(k => has(r.disciplines, k));
  return [...arts, ...Object.keys(r.base).filter(k => !has(r.disciplines, k))];
};
export const topSkills = (r: HeroRules, c: Card, n: number): [string, number][] => [
  ...customOf(c).filter(x => x.kind === 'skill').map((x): [string, number] => [x.name, x.value]),
  ...skillsOf(r, c).map((k): [string, number] => [k, finalOf(r, c, k)]),
]
  .sort((a, b) => b[1] - a[1]).slice(0, n);

/** 没有自创项时不带这个字段，和旧卡保持一致 */
const withCustom = (custom: Invention[]) => (custom.length ? { custom } : {});
export const copyCard = ({ custom, ...c }: Card): Card => ({ ...c, attr: [...c.attr], occ: { ...c.occ }, int: {}, trained: [...(c.trained ?? [])], ...withCustom((custom ?? []).map(x => ({ ...x }))) });
export const blankCard = (r: HeroRules): Card => ({
  name: '', job: '', school: '', look: '', bond: '', bio: '', trained: [], kit: Object.keys(r.kits)[0] ?? '',
  attr: r.attributes.map(() => 50), occ: {}, int: {},
});

/** 发送前去掉空白、零投入，以及没学过的专长上残留的点数 */
export function cleanCard(r: HeroRules, c: Card): Card {
  const open = new Set(skillsOf(r, c));
  const t = (k: TextField) => (c[k] ?? '').trim();
  return {
    name: t('name'), job: t('job'), school: t('school'), look: t('look'), bond: t('bond'), bio: t('bio'),
    attr: [...c.attr], trained: [...(c.trained ?? [])], kit: c.kit ?? '', int: {},
    occ: Object.fromEntries(Object.entries(c.occ).filter(([k, n]) => n > 0 && open.has(k))),
    ...withCustom(customOf(c).map(x => ({ name: x.name.trim(), kind: x.kind, description: x.description.trim(), value: x.value, basis: x.basis }))),
  };
}

const LABELS: Record<TextField, string> = { name: '姓名', job: '出身职业', school: '门派', look: '外貌', bond: '牵挂', bio: '来历' };

function checkCustom(r: HeroRules, c: Card, add: (text: string) => void) {
  const list = customOf(c), used = new Set([...r.attributes, ...Object.keys(r.base), ...Object.keys(r.disciplines)]);
  if (list.length > OWN.max) add(`自创项最多 ${OWN.max} 项`);
  if (list.filter(x => x.kind === 'attribute').length > OWN.attrs) add('自创属性最多一项');
  list.forEach((x, i) => {
    const name = x.name.trim(), who = name ? `「${name}」` : `第 ${i + 1} 项自创`, about = Array.from(x.description.trim()).length;
    if (!OWN_NAME.test(name)) add(`${who}的名字要用 1～${OWN.name} 个汉字、字母或数字`);
    else if (used.has(name)) add(`${who}和已有的名字重了，换一个`);
    used.add(name);
    if (about < OWN.descMin || about > OWN.desc) add(`${who}的说明要写 ${OWN.descMin}～${OWN.desc} 个字`);
    if (x.value < OWN.min || x.value > OWN.value || x.value % OWN.step !== 0) add(`${who}的数值要在 ${OWN.min}～${OWN.value} 之间，按 ${OWN.step} 加减`);
    if (!basisOf(r, x.kind).includes(x.basis)) add(`给${who}选一项相当的本事`);
  });
}

export function checkCard(r: HeroRules, c: Card): Problem[] {
  const out: Problem[] = [], add = (part: Part, text: string) => out.push({ part, text });
  if (!c.name.trim()) add('who', '给侠客起个名字');
  if (!(c.job ?? '').trim()) add('who', '写下出身职业');
  for (const k of Object.keys(LIMITS) as TextField[]) if ((c[k] ?? '').trim().length > LIMITS[k]) add('who', `${LABELS[k]}最多 ${LIMITS[k]} 个字`);
  const over = -attrLeft(r, c);
  if (over > 0) add('attr', `属性超出 ${over} 点`);
  if (c.attr.length !== r.attributes.length || c.attr.some(v => v < ATTR.min || v > ATTR.max || v % ATTR.step !== 0)) add('attr', `每项属性要在 ${ATTR.min}～${ATTR.max} 之间，按 ${ATTR.step} 加减`);
  if (highsOf(c) > ATTR.highs) add('attr', `最多两项属性达到 ${ATTR.high}，自创属性也算在内`);
  if ((c.trained ?? []).length > TRAIN_MAX) add('art', '专长最多学两门');
  if (!c.kit || !has(r.kits, c.kit)) add('art', '挑一份随身物品');
  const spent = -skillLeft(r, c);
  if (spent > 0) add('skill', `技能点超出 ${spent} 点`);
  for (const k of skillsOf(r, c)) if (finalOf(r, c, k) > SKILL_CAP) add('skill', `${k}超过初始上限 ${SKILL_CAP}`);
  checkCustom(r, c, text => add('own', text));
  return out;
}

/** 这一项现在最多能加到多少：受余点、单项上限和「最多两项 75」共同限制 */
export function attrMax(r: HeroRules, c: Card, i: number) {
  const v = c.attr[i] ?? 0, left = Math.max(0, attrLeft(r, c));
  const crowded = highsOf(c) - (v >= ATTR.high ? 1 : 0) >= ATTR.highs;
  return Math.max(v, Math.min(crowded ? ATTR.high - ATTR.step : ATTR.max, v + Math.floor(left / ATTR.step) * ATTR.step));
}
export const skillMax = (r: HeroRules, c: Card, k: string) => {
  const v = c.occ[k] ?? 0;
  return Math.max(v, Math.min(SKILL_CAP - (r.base[k] ?? 0), v + Math.max(0, skillLeft(r, c))));
};

/** 自创项现在最多能加到多少 */
export function ownMax(r: HeroRules, c: Card, x: Invention) {
  const attr = x.kind === 'attribute', left = Math.max(0, attr ? attrLeft(r, c) : skillLeft(r, c));
  const crowded = attr && highsOf(c) - (x.value >= ATTR.high ? 1 : 0) >= ATTR.highs;
  return Math.max(x.value, Math.min(crowded ? ATTR.high - OWN.step : OWN.value, x.value + Math.floor(left / OWN.step) * OWN.step));
}

/** 余点从最低的属性补起，已经定下的不往下减。结果固定，可重复 */
export function fillAttrs(r: HeroRules, card: Card): Card {
  const c = copyCard(card);
  for (;;) {
    let at = -1;
    c.attr.forEach((v, i) => { if (attrMax(r, c, i) > v && (at < 0 || v < (c.attr[at] ?? 0))) at = i; });
    const own = customOf(c).find(x => x.kind === 'attribute' && ownMax(r, c, x) > x.value);
    if (own && (at < 0 || own.value < (c.attr[at] ?? 0))) { own.value += OWN.step; continue; }
    if (at < 0) return c;
    c.attr[at] = (c.attr[at] ?? 0) + ATTR.step;
  }
}

/** 先补专长，再补已经投过的，最后从基础最高的往下补 */
export function fillSkills(r: HeroRules, card: Card): Card {
  const c = copyCard(card), keys = skillsOf(r, c), arts = new Set(c.trained);
  const chosen = new Set(keys.filter(k => (c.occ[k] ?? 0) > 0));
  const byBase = [...keys].sort((a, b) => (r.base[b] ?? 0) - (r.base[a] ?? 0));
  const raise = (list: string[], goal: number) => list.forEach(k => {
    const v = c.occ[k] ?? 0, want = Math.min(skillMax(r, c, k), goal - (r.base[k] ?? 0));
    if (want > v) c.occ[k] = want;
  });
  raise(keys.filter(k => arts.has(k)), 65);
  for (const x of customOf(c)) if (x.kind === 'skill') x.value = Math.max(x.value, Math.min(65, ownMax(r, c, x)));
  raise(keys.filter(k => chosen.has(k)), 65);
  raise(byBase, 55);
  raise(byBase, SKILL_CAP);
  return c;
}

/** 只有没有出过场的新人还能改；走过故事的，照着写一位新人 */
export const canEdit = (h: Hero) => fateOf(h) === 'new' && !h.tales.length && !h.life?.length && !h.busyCode && !h.lost;
export const titleOf = (c: Card) => [c.job, c.school].map(x => x?.trim()).filter(Boolean).join('，');
