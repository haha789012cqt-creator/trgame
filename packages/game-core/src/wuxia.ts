import { z } from 'zod'
import type { Card, HeroRules, Seat } from '../../contracts/src/index.js'
import { ensure } from './error.js'

export const heroRules: HeroRules = {
  attributes: ['力量', '体质', '体型', '敏捷', '外貌', '智力', '意志', '教育', '内力'],
  budget: 515,
  skillPoints: 320,
  base: {
    格斗: 25,
    闪避: 25,
    急救: 30,
    侦查: 25,
    聆听: 20,
    潜行: 20,
    攀爬: 20,
    说服: 10,
    机关: 10,
    医术: 10,
    投掷: 20,
    骑术: 5,
    水性: 20,
    罗汉拳: 5,
    剑法: 5,
    轻功: 5,
    刀法: 5,
    暗器: 5,
    内功: 5,
  },
  disciplines: {
    罗汉拳: '近身出拳，拳法满 50 可用推山式，2 真气逼退敌人，免去本轮反击。',
    剑法: '随身佩剑。回风剑耗 1 真气，破开防守，为下一轮攻击添奖励骰。',
    轻功: '踏石步可借屋脊、踏板通行。战斗中耗 1 真气引开敌人，掩护全队。',
    刀法: '随身带刀。断浪刀耗 2 真气，重创迎面之敌。',
    暗器: '手藏铁蒺藜。飞蝗石不耗真气，成功后给同伴创造破绽。',
    内功: '行气疗伤耗 2 真气，救助伤势最重的同伴。',
  },
  kits: {
    行医囊: ['金疮药', '金疮药', '水袋'],
    远行囊: ['麻绳', '火折子', '水袋'],
    游侠囊: ['飞镖', '金疮药', '水袋'],
    工匠囊: ['铜丝', '麻绳', '水袋'],
  },
  templates: [
    {
      name: '燕行',
      job: '护镖拳师',
      school: '少林俗家',
      look: '粗布绑腿，腕上系着一截红线',
      bond: '赎回师父的老马',
      bio: '从北边交完一趟镖，借近路回乡。',
      kit: '远行囊',
      trained: ['罗汉拳', '轻功'],
      attr: [65, 60, 55, 70, 40, 55, 60, 50, 60],
      occ: {
        罗汉拳: 60,
        轻功: 50,
        闪避: 35,
        急救: 25,
        说服: 40,
        侦查: 20,
        潜行: 20,
        攀爬: 20,
        骑术: 30,
        聆听: 20,
      },
      int: {},
    },
    {
      name: '叶秋棠',
      job: '走方郎中',
      school: '松林医庐',
      look: '背一只旧藤箱',
      bond: '把新抄的医书送给姐姐',
      bio: '访药归途，错把城中的白幡看成药铺招牌。',
      kit: '行医囊',
      trained: ['内功', '剑法'],
      attr: [45, 55, 50, 60, 55, 70, 65, 50, 65],
      occ: { 内功: 60, 剑法: 55, 闪避: 30, 急救: 40, 医术: 60, 说服: 25, 侦查: 30, 聆听: 20 },
      int: {},
    },
    {
      name: '彭四海',
      job: '河工',
      school: '无门无派',
      look: '左耳缺了一角',
      bond: '给刚出师的徒弟带回一套好工具',
      bio: '洪水冲走了渡船，只得进城借宿。',
      kit: '工匠囊',
      trained: ['刀法', '罗汉拳'],
      attr: [75, 70, 65, 55, 40, 55, 55, 45, 55],
      occ: { 刀法: 65, 罗汉拳: 50, 格斗: 30, 闪避: 25, 水性: 45, 机关: 55, 攀爬: 30, 急救: 20 },
      int: {},
    },
    {
      name: '顾小满',
      job: '跑街信使',
      school: '燕子坞',
      look: '皂靴，穿一件两面能翻的短褂',
      bond: '让家里知道自己还活着',
      bio: '认错了里程碑，赶在日落前进了城。',
      kit: '游侠囊',
      trained: ['暗器', '轻功'],
      attr: [50, 55, 45, 80, 55, 65, 55, 55, 55],
      occ: { 暗器: 60, 轻功: 65, 闪避: 40, 侦查: 35, 潜行: 40, 聆听: 35, 投掷: 25, 说服: 20 },
      int: {},
    },
  ],
}
export const positions: Seat[] = [...'ABCD'].map((id) => ({
  id,
  job: '同行侠客',
  desc: '与同伴一同冒险，设法平安归来。',
  gear: [],
  card: { name: '', attr: [], int: {}, occ: {} },
}))
const brief = z.string().trim().max(60).default('')
const title = z
  .string()
  .trim()
  .min(1)
  .max(16)
  .regex(/^[\p{L}\p{N} ·•_-]+$/u)
const invention = z
  .object({
    kind: z.enum(['attribute', 'skill']),
    name: z
      .string()
      .trim()
      .transform((s) => s.normalize('NFKC'))
      .pipe(
        z
          .string()
          .min(1)
          .max(12)
          .regex(/^[\p{L}\p{N}]+$/u),
      ),
    description: z.string().trim().min(4).max(100),
    value: z.number().int().min(5).max(80).multipleOf(5),
    basis: z.string().max(16),
  })
  .strict()
const schema = z
  .object({
    custom: z.array(invention).max(3).optional(),
    name: title,
    job: title,
    school: z.string().trim().max(16).default(''),
    look: brief,
    bond: brief,
    bio: z.string().trim().max(150).default(''),
    trained: z.array(z.string().max(16)).max(2),
    kit: z.string().max(16),
    attr: z.array(z.number().int().min(30).max(80).multipleOf(5)).length(heroRules.attributes.length),
    occ: z.record(z.string().max(16), z.number().int().min(0).max(80)),
    int: z.object({}).strict(),
  })
  .strict()
const sum = (v: number[]) => v.reduce((a, b) => a + b, 0)
export const trainedSkill = (c: Card, k: string) =>
  !Object.hasOwn(heroRules.disciplines, k) || c.trained?.includes(k)
export function validateHero(value: unknown): Card {
  const r = schema.safeParse(value)
  ensure(r.success, '请检查姓名、出身、属性（30～80，每档 5 点）与侠客资料。')
  const c = r.data
  const ext = c.custom ?? []
  const newNames = new Set([
    ...Object.keys(heroRules.base),
    ...heroRules.attributes,
    '真气',
    '幸运',
    '生命',
    '命中',
    '护甲',
    '伤害',
    '反击',
    '推山式',
    '断浪刀',
    '回风剑',
    '行气疗伤',
    '飞蝗石',
    '踏石步',
  ])
  for (const x of ext) {
    ensure(!newNames.has(x.name) && !(x.name in Object.prototype), '自创名称重复或与既有能力冲突')
    newNames.add(x.name)
    ensure(
      x.kind === 'attribute'
        ? heroRules.attributes.slice(0, 8).includes(x.basis)
        : Object.hasOwn(heroRules.base, x.basis) && !Object.hasOwn(heroRules.disciplines, x.basis),
      '请为自创能力选择合适的应用场合',
    )
  }
  const extra = ext.filter((x) => x.kind === 'attribute').map((x) => x.value)
  ensure(extra.length <= 1, '最多一项自创属性')
  const scores = [...c.attr, ...extra]
  ensure(!['主持', 'AI 主持', '线索', '行囊', '成长'].includes(c.name), '请换一个侠客名字')
  ensure(Object.hasOwn(heroRules.kits, c.kit), '请选择一种有效行囊')
  ensure(
    sum(scores) <= heroRules.budget && scores.filter((x) => x >= 75).length <= 2,
    '属性总和最多 515，75 及以上最多两项',
  )
  ensure(
    new Set(c.trained).size === c.trained.length &&
      c.trained.every((k) => Object.hasOwn(heroRules.disciplines, k)),
    '请选择至多两门不同的专长',
  )
  ensure(
    sum(Object.values(c.occ)) + sum(ext.filter((x) => x.kind === 'skill').map((x) => x.value)) <=
      heroRules.skillPoints,
    '技能投入不能超过 320 点',
  )
  for (const [k, n] of Object.entries(c.occ)) {
    ensure(Object.hasOwn(heroRules.base, k) && (!n || trainedSkill(c, k)), '不能分配未修习的技能')
    ensure(n + heroRules.base[k] <= 80, '初始技能不能超过 80')
  }
  return c
}
export function startingItems(c: Card) {
  const items = [...heroRules.kits[c.kit!]]
  if (c.trained?.includes('剑法')) items.push('佩剑')
  if (c.trained?.includes('刀法')) items.push('腰刀')
  if (c.trained?.includes('暗器')) items.push('铁蒺藜')
  return items
}
