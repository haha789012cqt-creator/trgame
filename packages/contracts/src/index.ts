export type Story = string
export type StoryInfo = {
  continuous?: boolean
  title: string
  genre: string
  players: number
  playersLabel: string
  time: string
  spot: string
  clockLabel: string
  intro: string[]
  rules: string[]
}
export type Level = 'crit' | 'extreme' | 'hard' | 'regular' | 'fail' | 'fumble'
export type Roll = {
  id: string
  what: string
  skill: number
  difficulty: '普通' | '困难' | '极难'
  level: Level
  success: boolean
  ones: number
  tens: number[]
  vals: number[]
  pick: number
  value: number
  bonus: number
}
export type Card = {
  name: string
  attr: number[]
  occ: Record<string, number>
  int: Record<string, number>
  bio?: string
}
export type Seat = { id: string; job: string; desc: string; gear: string[]; card: Card }
export type Member = {
  hp?: number
  maxHp?: number
  id: string
  nick: string
  seat?: string
  name?: string
  host: boolean
  ready: boolean
  online: boolean
  submitted?: boolean
}
export type RecordLine = {
  id: string
  who: string
  text: string
  private?: boolean
  roll?: Roll
  mine?: boolean
  segment?: boolean
}
export type Choice = { id: string; label: string; hint?: string; confirm?: boolean }
export type FlowView = {
  mode: 'reading' | 'decision'
  revision: number
  lead?: string
  canRaise: boolean
  handId?: string
  heldBy: string[]
  anchorEventId?: string
  fromId: string
}
export type Room = {
  flow?: FlowView
  spectator?: boolean
  minPlayers?: number
  maxHp?: number
  inventory?: string[]
  growth?: Record<string, number>
  battle?: { name: string; hp: number; maxHp: number; intent: string; round: number }
  code: string
  story: Story
  version: number
  me: string
  members: Member[]
  capacity: number
  phase: 'lobby' | 'play' | 'end'
  seats: Seat[]
  base: Record<string, number>
  card?: Card
  skills?: Record<string, number>
  hp?: number
  luck?: number
  round: number
  clock: string
  left: number
  total: number
  scene: string
  canAct: boolean
  privateTurn?: boolean
  prompt: string
  choices: Choice[]
  free: boolean
  pending?: string
  waiting?: string
  submittedCount?: number
  requiredCount?: number
  feed: RecordLine[]
  clues: { id: string; text: string; shared: boolean }[]
  chat: { id: string; who: string; text: string; to?: string; mine: boolean }[]
  ending?: string
  summary?: string
  reveal?: string
  votes?: number
  voted?: boolean
  ai: boolean
}
export type Home = {
  catalog: Record<string, StoryInfo>
  name: string
  loggedIn: boolean
  rooms: { code: string; story: Story; phase: string; title: string; clock: string }[]
  ai: boolean
}
