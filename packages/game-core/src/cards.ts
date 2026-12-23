import type { Card, Seat, Story } from '../../contracts/src/index.js'
import { z } from 'zod'
import { ensure } from './error.js'
const CAST = {
  A: {
    name: '林澈',
    job: '值班司机',
    does: '掌握发车时机，保持线路通信',
    gear: ['发车钥匙', '司机专线', '公共广播'],
    top: [
      ['驾驶列车', 70],
      ['聆听', 60],
    ],
    attr: [50, 50, 50, 60, 40, 60, 80, 70],
    hp: 10,
    skills: [
      ['驾驶列车', 70],
      ['聆听', 60],
      ['侦查', 55],
      ['说服', 50],
      ['图书馆使用', 50],
      ['急救', 50],
      ['机械维修', 30],
      ['电气维修', 30],
    ],
  },
  B: {
    name: '沈岩',
    job: '机修员',
    does: '查故障，操纵机械臂，配合站务员排障',
    gear: ['检修台', '远程机械臂'],
    top: [
      ['机械维修', 70],
      ['侦查', 65],
    ],
    attr: [50, 80, 50, 70, 40, 60, 50, 60],
    hp: 13,
    skills: [
      ['机械维修', 70],
      ['侦查', 65],
      ['电气维修', 60],
      ['潜行', 60],
      ['说服', 50],
      ['图书馆使用', 50],
      ['聆听', 40],
      ['操作重型机械', 30],
    ],
  },
  C: {
    name: '许棠',
    job: '乘务长',
    does: '核对记录，稳住乘客，问出细节',
    gear: ['纸质交班簿', '乘客对讲机'],
    top: [
      ['说服', 70],
      ['图书馆使用', 60],
    ],
    attr: [40, 50, 50, 50, 70, 60, 80, 60],
    hp: 10,
    skills: [
      ['说服', 70],
      ['图书馆使用', 60],
      ['潜行', 60],
      ['聆听', 50],
      ['心理学', 50],
      ['急救', 50],
      ['侦查', 45],
      ['机械维修', 30],
    ],
  },
  D: {
    name: '罗川',
    job: '站务员',
    does: '观察站台，操作门禁，为队友提供视野',
    gear: ['站台监控', '门禁台', '站内广播'],
    top: [
      ['侦查', 70],
      ['聆听', 60],
    ],
    attr: [50, 50, 40, 60, 50, 60, 80, 70],
    hp: 9,
    skills: [
      ['侦查', 70],
      ['聆听', 60],
      ['电气维修', 50],
      ['急救', 50],
      ['心理学', 50],
      ['攀爬', 50],
      ['机械维修', 40],
      ['说服', 40],
    ],
  },
}
export const BASE: Record<string, number> = {
  驾驶列车: 1,
  聆听: 20,
  侦查: 25,
  机械维修: 10,
  电气维修: 10,
  急救: 30,
  导航: 10,
  心理学: 10,
  攀爬: 20,
  操作重型机械: 1,
  驾驶汽车: 20,
  图书馆使用: 20,
  说服: 10,
  潜行: 20,
  魅惑: 15,
  会计: 5,
  信用评级: 0,
}
const ALLOC: Record<string, Record<string, number[]>> = {
  A: {
    驾驶列车: [69, 0],
    聆听: [40, 0],
    侦查: [30, 0],
    机械维修: [20, 0],
    电气维修: [20, 0],
    急救: [20, 0],
    导航: [20, 0],
    心理学: [20, 0],
    驾驶汽车: [0, 30],
    图书馆使用: [0, 30],
    说服: [0, 40],
    潜行: [0, 20],
    信用评级: [21, 0],
  },
  B: {
    机械维修: [60, 0],
    电气维修: [50, 0],
    侦查: [30, 10],
    聆听: [20, 0],
    急救: [20, 0],
    攀爬: [20, 0],
    操作重型机械: [29, 0],
    驾驶汽车: [10, 0],
    图书馆使用: [0, 30],
    说服: [0, 40],
    潜行: [0, 40],
    信用评级: [21, 0],
  },
  C: {
    说服: [60, 0],
    图书馆使用: [40, 0],
    聆听: [30, 0],
    侦查: [20, 0],
    急救: [20, 0],
    心理学: [40, 0],
    魅惑: [20, 0],
    会计: [10, 0],
    机械维修: [0, 20],
    导航: [0, 30],
    驾驶汽车: [0, 30],
    潜行: [0, 40],
    信用评级: [20, 0],
  },
  D: {
    侦查: [45, 0],
    聆听: [40, 0],
    电气维修: [40, 0],
    机械维修: [30, 0],
    急救: [20, 0],
    导航: [15, 0],
    图书馆使用: [20, 0],
    说服: [30, 0],
    心理学: [0, 40],
    攀爬: [0, 30],
    驾驶汽车: [0, 20],
    潜行: [0, 30],
    信用评级: [20, 0],
  },
}
const train: Seat[] = Object.entries(CAST).map(([id, c]) => {
  const card: Card = { name: c.name, attr: c.attr, occ: {}, int: {} }
  for (const [skill, [a, b]] of Object.entries(ALLOC[id])) {
    if (a) card.occ[skill] = a
    if (b) card.int[skill] = b
  }
  return { id, job: c.job, desc: c.does, gear: c.gear, card }
})
const tape: Seat[] = [
  {
    id: 'S',
    job: '录音修复师',
    desc: '用三分钟，重听妹妹留下的一盘磁带。',
    gear: ['双声道卡座', '监听耳机', '话筒', '音频工作站', '手机', '夏季节目单', '火灾剪报'],
    card: {
      name: '陈砚',
      attr: [40, 50, 50, 60, 50, 80, 60, 70],
      occ: {
        聆听: 50,
        侦查: 35,
        录音修复: 60,
        电气维修: 40,
        图书馆使用: 30,
        说服: 40,
        机械维修: 30,
        心理学: 30,
        信用评级: 40,
      },
      int: { 急救: 20, 潜行: 20, 攀爬: 20, 摄影: 25 },
    },
  },
]
export const seats = (story: Story) => (story === 'train' ? train : tape)
export function skills(c: Card): Record<string, number> {
  return Object.fromEntries(
    [...new Set([...Object.keys(BASE), ...Object.keys(c.occ), ...Object.keys(c.int)])].map((k) => [
      k,
      (BASE[k] ?? 0) + (c.occ[k] ?? 0) + (c.int[k] ?? 0),
    ]),
  )
}
const points = z.record(z.string().max(16), z.number().int().min(0).max(80))
const schema = z.object({
  name: z.string().trim().min(1).max(16),
  attr: z.array(z.number().int()).length(8),
  occ: points,
  int: points,
  bio: z.string().trim().max(150).optional(),
})
const total = (o: Record<string, number>) => Object.values(o).reduce((a, b) => a + b, 0)
export function validate(story: Story, id: string, input: unknown): Card {
  const preset = seats(story).find((s) => s.id === id)
  ensure(preset, '没有这个席位')
  const r = schema.safeParse(input)
  ensure(r.success, '请检查姓名、属性和技能点')
  const c = r.data
  if (story === 'tape') return { ...preset.card, name: c.name }
  ensure([...c.attr].sort((a, b) => a - b).join(',') === '40,50,50,50,60,60,70,80', '请依照属性数组分配')
  for (const k of Object.keys(c.occ))
    ensure(
      Object.hasOwn(preset.card.occ, k) || (!c.occ[k] && Object.hasOwn(BASE, k)),
      '职业技能超出范围',
    )
  for (const k of Object.keys(c.int))
    ensure(Object.hasOwn(BASE, k) && (k !== '信用评级' || !c.int[k]), '兴趣技能超出范围')
  ensure(
    total(c.occ) <= (c.attr[7] + c.attr[id === 'C' ? 4 : 3]) * 2 && total(c.int) <= c.attr[5] * 2,
    '分配点数超出预算',
  )
  const s = skills(c)
  ensure(s.信用评级 >= 10 && s.信用评级 <= 40, '信用评级应在 10 到 40 之间')
  ensure(
    Object.values(s).every((n) => n <= 80),
    '单项技能不能超过 80',
  )
  return c
}
