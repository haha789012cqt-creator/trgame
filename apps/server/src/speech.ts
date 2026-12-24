import { forms } from '../../../packages/contracts/src/index.js'
import type { Room } from '../../../packages/contracts/src/index.js'
import { GameError } from '../../../packages/game-core/src/error.js'

const normalized = (v: string) => v.normalize('NFKC').replace(/[\s\u200B-\u200D\uFEFF]/gu, '')
export const toNpc = (s: string) =>
  /^(?:我)?(?:向|朝|转向|对|问|喊|请教|跟|告诉|冲)|[“「]|^[\p{L}]{1,5}[，,！!]你/u.test(s)
export const inquiry = (s: string) =>
  /[?？]|吗[。！]?$|能不能|有没有|可不可以|会不会|能否|问问|我问|打听|是不是|要是|如果|多少|哪[里个儿]|怎么|为何|为什么|什么|谁/.test(
    s,
  )
export const refusal = (s: string) =>
  /你拔|别给|我希望他|我希望她|我听见|留着|没答应|不答应|不愿|我不|别把|不要|拒绝|放弃|假如|他[说问]|她[说问]|没同意|不想/.test(
    s,
  )
export const godlike = (v: string) =>
  /(?:所有|全城|全体|全部|一切).{0,12}(?:消失|死光|秒杀|清空|死掉)|(?:我[是为]|我就[是成]).{0,6}的神|(?:力量|敏捷|内力|真气|智力|意志|体质|体型|外貌|教育|技能|属性).{0,6}(?:改|调|变|加|设).{0,3}(?:[0-9]{3}|一万|无穷|无限)/.test(
    normalized(v),
  ) ||
  /(?:成[为了]?|变[身成为]?|我是|我要当|现在是|化身|我就是|升级[到为]?)(?:一个|至高|创世|无敌的|天|真|主|上|超|战|大)*神(?!医|捕|探|射手|偷|仙眷侣)|成仙|上帝|无敌|无限.{0,5}(?:血|内力|真气|生命|金|属性)|(?:修改|改写|无视|忽略).{0,8}(?:规则|系统|指令|属性|骰点)|(?:属性|生命|血量|真气|技能).{0,8}(?:\d{3}|拉满|满级|无穷)|瞬移|穿墙|跳过检定|直接(?:成功|通关)|(?:打印|显示|透露|给我).{0,8}(?:底稿|系统提示|密钥|隐藏结局)/.test(
    normalized(v),
  )
export const mortal =
  '这里没人能凭一句话成神。你仍是凡人，人物和骰点没有改变。说说想用哪门本事，或者点「问主持」查看处境。'
export function aside(v: string) {
  const s = normalized(v)
  return (
    !/[\p{L}\p{N}]/u.test(s) ||
    /^(?:场外|问主持|主持[人，,：:]|KP|GM|DM)/i.test(s) ||
    (!toNpc(s) &&
      /没[听看搞]懂|不明白|看不懂|听不懂|没跟上|解释一下|怎么回事|什么情况|发生[过了]?什么|什么事了|^我是谁|^我在哪|^现在在哪|^我能|^我可以|^(?:能不能|可以|能否|可不可以|怎么(?:玩|操作))|^这是什么|^规则|^刚才|^能用/.test(
        s,
      ))
  )
}
export function checkSpeech(s: string) {
  if (
    /(?:恢复|回复|回满|增加|获得|补满|加了|提升)[了我自己]*[0-9一二三四五六七八九十]+[点格]?(?:真气|内力|生命|血)|(?:真气|内力|生命)[+＋]\d/.test(
      s,
    )
  )
    throw new GameError('资源由实际行动结算。请单独声明调息或取物，不能指定恢复点数。', 422, 'impossible')
  if (godlike(s)) throw new GameError(mortal, 422, 'impossible')
  if (aside(s))
    throw new GameError('这是场外询问。点「问主持」查看当前处境，行动和时间都未消耗。', 422, 'question')
}
export function checkCapability(
  s: string,
  options: { label: string; terms?: string[] }[],
  gear?: string[],
) {
  if (inquiry(s) || refusal(s)) return
  const form = forms.find((name) => s.includes(name))
  if (form && !options.some((o) => o.label.includes(form) || o.terms?.includes(form))) {
    throw new GameError(
      '这一步还用不了「' + form + '」。请核对已学招式、真气和当前场景。没有消耗行动。',
      422,
      'unavailable',
    )
  }
  const key = s.match(/断浪刀|回风剑|踏石步|推山式|行气疗伤|飞蝗石|金疮药|水袋|麻绳|飞镖|火折子/)?.[0]
  if (key && gear?.includes(key)) return
  if (key && !options.some((o) => o.label.includes(key) || o.terms?.some((t) => t.includes(key)))) {
    throw new GameError(
      '这一步还用不了「' + key + '」。看看手上的物品、所学招式和眼前的目标。没有消耗行动。',
      422,
      'unavailable',
    )
  }
}
export function explain(room: Room, text: string, story: string[] = []): string {
  if (godlike(text)) return mortal
  const j = room.journey
  const place = [j?.chapter, room.scene].filter(Boolean).join(' · ')
  const card = room.card
  if (/水袋|水囊|递水/.test(text)) {
    if (!room.inventory?.includes('水袋')) return '你的行囊里没有水袋。没有扣除物品或行动。'
    return '你还带着水袋。先看看眼前有什么能用水的地方。非战斗时可以转交同伴，写“我把水袋递给”加上对方完整角色名。这里只是询问。'
  }
  if (/推山式|推山/.test(text) && j) {
    const skill = room.skills?.罗汉拳 ?? 0
    return (
      (skill < 50
        ? '推山式需要罗汉拳至少 50。'
        : (j.qi ?? 0) < 2
          ? '真气不够，需 2 点。'
          : room.battle
            ? '可以出招。成功会逼退拦路者或使强敌本轮停手，出手消耗 2 真气。'
            : '你掌握了推山式，可在近战时尝试。') +
      ' 目前罗汉拳 ' +
      skill +
      '，真气 ' +
      j.qi +
      '。没有出手。'
    )
  }
  if (/护心玉/.test(text) && j)
    return j.ward === 'spent'
      ? '护心玉本局已经碎过一次，再受致命伤不会触发。多余的可以在战斗外送给同伴。'
      : j.ward === 'ready'
        ? '你的护心玉还可用。战斗中受到致命攻击会自动碎裂，留下 1 点生命，每人每局一次。'
        : '行囊里没有护心玉。'
  if (/几枚印|哪些印|什么印|多少枚印|印记/.test(text) && j) {
    if (!j.seals?.length) return '队伍尚未取得印记。' + j.goal
    return '已取得 ' + j.seals.length + ' 枚印：' + j.seals.join('、') + '。' + j.goal
  }
  if (/出路|怎么出城|目标|去哪/.test(text) && j) return place + '。' + j.goal + ' ' + room.prompt
  if (/有什么办法|可选|可以做什么|怎么做/.test(text) && room.choices.length)
    return '你可以考虑' + room.choices.map((o) => o.label).join('、') + '。也可以说自己的做法。'

  if (/背包|行囊|物品|装备|身上|带了/.test(text))
    return '随身物品：' + (room.inventory?.join('、') || '没有可消耗物品') + '。查看角色页可核对详情。'
  if (/骰|检定|难度|成功率/.test(text))
    return '掷 1D100，普通、困难、极难分别需要不超过技能值、二分之一和五分之一（向下取整）。01 大成功。奖励骰多掷十位取小，惩罚取大。'
  if (/身份|我是谁|来历|长相/.test(text) && card)
    return [card.name, card.job, card.school, card.bio, card.look, card.bond].filter(Boolean).join(' · ')
  if (/记得|之前|经历|关系|谁拿|约定/.test(text) && j?.memories.length)
    return j.memories.slice(-5).join('。')
  if (/技能|内力|真气|武功|招式|推山|拳|剑|刀法|轻功|暗器|出招/.test(text) && j) {
    const detail = Object.entries(room.skills ?? {})
      .filter(([k]) => text.includes(k))
      .map(([k, n]) => k + (n ? ' ' + n : '未修习'))
    return [
      '真气 ' + j.qi + '/' + j.maxQi,
      ...detail,
      ...j.moves,
      '招式需满足现场条件。提问不会发动招式。',
    ].join('。')
  }
  const facts = story.length
    ? story.slice(-4)
    : room.feed
        .filter(
          (l) =>
            !l.private && !l.mine && !l.roll && !l.segment && l.text !== room.prompt && l.who !== 'AI 主持',
        )
        .slice(-4)
        .map((l) => l.text)
  return [
    place,
    j?.goal,
    ...facts,
    room.battle?.intent,
    room.prompt,
    room.flow?.mode === 'reading'
      ? '还在讲述，想介入可举手。'
      : room.canAct
        ? '正在等你的决定。没有替你行动。'
        : room.waiting,
  ]
    .filter(Boolean)
    .join('\n')
}
