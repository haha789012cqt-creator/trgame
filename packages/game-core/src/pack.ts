import { illustrations, forms } from '../../contracts/src/index.js'
import { z } from 'zod'
import { ensure } from './error.js'
const str = z.string()
const key = str.regex(/^[a-zA-Z][\w-]*$/)
const amount = z.number().int().min(0).max(100)
const effect = z
  .object({
    swift: z.boolean().optional(),
    learn: z.enum(forms).optional(),
    qi: amount.optional(),
    recover: amount.optional(),
    repel: z.boolean().optional(),
    death: z.boolean().optional(),
    strand: z.boolean().optional(),
    memory: str.optional(),
    skill: str.optional(),
    difficulty: z.enum(['普通', '困难', '极难']).optional(),
    pass: str.optional(),
    miss: str.optional(),
    grant: str.optional(),
    use: str.optional(),
    growth: amount.optional(),
    flag: key.optional(),
    damage: amount.optional(),
    heal: amount.optional(),
    guard: amount.optional(),
    expose: z.boolean().optional(),
    benefit: str.optional(),
    harm: amount.optional(),
    fallback: str.optional(),
    bonus: z.number().int().min(-2).max(2).optional(),
  })
  .strict()
const encounter = z
  .object({
    name: str,
    hp: amount.min(1),
    extra: amount,
    moves: z
      .array(
        z.object({
          text: str,
          damage: amount.min(1),
          heavy: z.boolean().optional(),
          all: z.boolean().optional(),
        }),
      )
      .min(1),
    lethal: z.boolean().optional(),
    foes: z
      .array(
        z
          .object({
            name: str.min(1),
            hp: amount.min(1),
            attack: amount.min(1).max(99),
            dodge: amount.max(99),
            dex: amount.min(1),
            armor: amount.max(5),
            minimum: z.number().int().min(1).max(4).optional(),
          })
          .strict(),
      )
      .min(1)
      .max(6)
      .refine((fs) => fs.some((f) => (f.minimum ?? 1) === 1))
      .optional(),
    escape: z.boolean().optional(),
    weakness: key.optional(),
    intro: str.optional(),
  })
  .strict()
export type Encounter = z.infer<typeof encounter>
export type Effect = z.infer<typeof effect>
const option = z
  .object({
    id: key,
    label: str,
    hint: str.optional(),
    actors: str.optional(),
    when: str.optional(),
    hidden: z.boolean().optional(),
    confirm: z.boolean().optional(),
    terms: z.array(str).optional(),
    silent: z.boolean().optional(),
    prepare: z
      .object({ terms: z.array(str.min(1)).min(1), accept: z.array(str.min(1)).min(1), prompt: str.min(1) })
      .strict()
      .optional(),
    effect: effect.optional(),
  })
  .strict()
const step = z
  .object({
    when: str.optional(),
    set: str.optional(),
    clear: str.optional(),
    say: str.optional(),
    as: str.optional(),
    to: str.optional(),
    give: str.optional(),
    next: key.optional(),
    seal: str.trim().min(1).max(16).optional(),
    camp: z.object({ hp: amount, qi: amount }).strict().optional(),
    exit: z.enum(['escaped', 'stranded', 'dead']).optional(),
    lost: z.boolean().optional(),
    end: str.optional(),
    check: z
      .object({
        seat: str,
        skill: str,
        override: z.number().int().min(1).max(99).optional(),
        difficulty: z.enum(['普通', '困难', '极难']).default('普通'),
        assist: str.optional(),
        bonus: z.number().min(-2).max(2).default(0),
      })
      .optional(),
  })
  .strict()
const topic = z
  .object({
    memory: str.optional(),
    use: str.optional(),
    grant: str.optional(),
    after: str.min(1).optional(),
    ask: z.boolean().optional(),
    plan: z.boolean().optional(),
    id: key,
    label: str,
    terms: z.array(str.min(1)).min(1),
    when: str.optional(),
    steps: z.array(step).min(1),
  })
  .strict()
export type Topic = z.infer<typeof topic>

const node = z
  .object({
    art: z.enum(illustrations).optional(),
    chapter: str.optional(),
    trial: z
      .object({
        skills: z.array(str.min(1)).min(1),
        goal: str.min(1),
        pass: str.min(1),
        miss: str.min(1),
        difficulty: z.enum(['普通', '困难', '极难']),
        harm: amount.optional(),
      })
      .strict()
      .optional(),
    goal: str.optional(),
    actors: str.default(''),
    passage: z.boolean().optional(),
    focus: key.optional(),
    talk: z.array(topic).optional(),
    encounter: encounter.optional(),
    private: z.boolean().optional(),
    cost: z.number().int().min(0).max(1).default(0),
    scene: str.optional(),
    prompt: str.default(''),
    options: z.array(option).default([]),
    free: z.boolean().default(true),
    steps: z.array(step).min(1),
    enter: z.array(step).default([]),
    message: z.boolean().default(false),
  })
  .strict()
export const packSchema = z
  .object({
    atlas: z
      .array(
        z
          .object({
            name: str.min(1),
            region: str.trim().min(1).optional(),
            description: str,
            terms: z.array(str.min(1)),
            chart: str.optional(),
          })
          .strict(),
      )
      .optional(),
    people: z
      .array(
        z
          .object({
            name: str.min(1),
            description: str,
            stance: str,
            aliases: z.array(str.min(1)).optional(),
            changes: z.array(z.object({ when: str.min(1), stance: str })).optional(),
          })
          .strict(),
      )
      .optional(),
    edition: z.literal(2).optional(),
    story: key,
    cast: z.enum(['train', 'tape', 'watch', 'travellers', 'jianghu']).optional(),
    info: z
      .object({
        genre: str.optional(),
        intro: z.array(str).optional(),
        rules: z.array(str).optional(),
        time: str.optional(),
        spot: str.regex(/^#[\da-fA-F]{6}$/).optional(),
        clockLabel: str.optional(),
      })
      .optional(),
    title: str,
    scene: str,
    total: z.number().int().positive(),
    opening: z.array(str),
    truth: str,
    nodes: z.record(key, node),
  })
  .strict()
  .superRefine((p, ctx) => {
    if (!p.nodes.start) ctx.addIssue({ code: 'custom', message: '缺少开场节点' })
    const continuous = p.cast === 'travellers' || p.cast === 'jianghu'
    const ids = new Set<string>()
    const decisions = new Set(Object.values(p.nodes).flatMap((n) => n.options.map((o) => o.id)))
    const checked = new Set<string>()
    function visit(id: string, path: Set<string>) {
      if (!p.nodes[id]?.passage || checked.has(id)) return
      if (path.has(id)) {
        ctx.addIssue({ code: 'custom', message: '连续叙述不能循环 ' + id })
        return
      }
      path.add(id)
      for (const step of p.nodes[id].steps) if (step.next) visit(step.next, path)
      path.delete(id)
      checked.add(id)
    }
    for (const [id, n] of Object.entries(p.nodes)) {
      if (continuous) {
        visit(id, new Set())
        const issue = (message: string) => ctx.addIssue({ code: 'custom', message: id + ' ' + message })
        if (
          n.trial &&
          (p.cast !== 'jianghu' || !p.edition || n.encounter || n.actors !== 'lead' || n.passage || !n.free)
        )
          issue('即兴裁定需要可自由行动的单人决定')
        if (n.options.some((o) => o.id === 'creative' || /^custom\d+_/.test(o.id)))
          issue('行动编号占用了自创能力或即兴行动的编号')
        if (n.talk?.some((t) => t.ask && (t.use || t.grant || t.plan)))
          issue('询问不能自动承诺、支付或转移物品')
        if (n.encounter && p.cast === 'jianghu' && (n.passage || n.actors !== 'ABCD'))
          issue('遭遇战需要所有可行动者')
        if (n.private || (n.encounter && p.cast !== 'jianghu'))
          issue('连续场景使用公开正文，私密信息只给当事人')
        if (n.passage) {
          if (n.actors || n.cost || n.options.length || !n.enter.length || n.focus)
            issue('过场不得索取行动、扣时或选择席位')
        } else if (!['lead', 'ABCD'].includes(n.actors) || !n.prompt) issue('必须指定本次需要做决定的玩家')
        if (n.steps.at(-1)?.when || !(n.steps.at(-1)?.end || n.steps.at(-1)?.next))
          issue('需要不带条件的保底去向')
        if (
          [...n.enter, ...n.steps].some(
            (s) => (s.check && s.check.seat !== 'self') || (s.to && s.to !== 'self') || (s.give && !s.to),
          )
        )
          issue('可变人数的检定和纸条必须给实际行动人')
        if ((n.passage || n.actors === 'ABCD') && [...n.enter, ...n.steps].some((s) => s.check || s.to))
          issue('个人信息需要当事人')
        for (const t of n.talk ?? []) {
          if (ids.has(t.id)) issue('插话主题编号重复')
          if (decisions.has(t.id)) issue('插话主题与正式选项不能使用相同编号')
          ids.add(t.id)
          if (
            t.steps.some(
              (s) =>
                s.end ||
                s.next ||
                (s.to && s.to !== 'self') ||
                (s.check && s.check.seat !== 'self') ||
                (s.give && !s.to),
            )
          )
            issue('插话只能影响已声明事实或自己的线索')
        }
      } else if (n.passage || n.talk || n.focus)
        ctx.addIssue({ code: 'custom', message: '仅连续剧本支持过场与插话' })
      if ((!n.passage && !n.options.length) || !n.steps.some((s) => s.next || s.end))
        ctx.addIssue({ code: 'custom', message: id + ' 缺少行动或后续节点' })
      if (!n.cost && n.steps.some((s) => s.next === id))
        ctx.addIssue({ code: 'custom', message: id + ' 不耗时的自循环' })
      if (n.enter.some((s) => s.next || s.end || s.check))
        ctx.addIssue({ code: 'custom', message: id + ' 开场只能展示信息' })
      const allowed = ['train', 'watch', 'travellers', 'jianghu'].includes(p.cast ?? p.story) ? 'ABCD' : 'S'
      if (
        (p.cast ?? p.story) === 'watch' &&
        (n.actors !== 'ABCD' || n.steps.some((s) => s.check) || !n.cost)
      ) {
        ctx.addIssue({ code: 'custom', message: id + ' 动态队伍由到场玩家检定，每轮需要计时' })
      }
      if (n.encounter && (!n.cost || n.private))
        ctx.addIssue({ code: 'custom', message: id + ' 战斗必须公开且计时' })
      const audience = [
        ...(continuous && n.actors === 'lead' ? '' : n.actors),
        ...n.options.flatMap((o) => [...(o.actors ?? '')]),
        ...(continuous ? [] : [...n.steps, ...n.enter]).flatMap((s) => [
          ...(s.to ?? ''),
          ...(s.check?.seat ?? ''),
        ]),
      ]
      if (
        (!n.passage && !n.actors) ||
        audience.some((k) => !allowed.includes(k)) ||
        new Set(n.actors).size !== n.actors.length
      )
        ctx.addIssue({ code: 'custom', message: id + ' 席位无效' })
      if (new Set(n.options.map((o) => o.id)).size !== n.options.length)
        ctx.addIssue({ code: 'custom', message: id + ' 行动重复' })
      if (n.steps.some((s) => s.next && !Object.hasOwn(p.nodes, s.next)))
        ctx.addIssue({ code: 'custom', message: id + ' 后继不存在' })
    }
  })
export type Pack = z.infer<typeof packSchema>
export type Step = z.infer<typeof step>
export type Option = z.infer<typeof option>
export function verifyPack(p: Pack, story: string) {
  ensure(p.story === story, '剧本编号不符')
  return p
}
