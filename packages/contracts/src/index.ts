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
  custom?: Invention[]
  name: string
  attr: number[]
  occ: Record<string, number>
  int: Record<string, number>
  job?: string
  school?: string
  look?: string
  bond?: string
  trained?: string[]
  kit?: string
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
  damage?: Damage
  art?: Illustration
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
  battle?: { foes?: Foe[]; name: string; hp: number; maxHp: number; intent: string; round: number }
  journey?: Journey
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
  admin?: boolean
  catalog: Record<string, StoryInfo>
  archived?: Record<string, StoryInfo>
  accountKey?: string
  name: string
  loggedIn: boolean
  rooms: { code: string; story: Story; phase: string; title: string; clock: string }[]
  ai: boolean
}

export type Hero = {
  fate?: Fate
  life?: LifeEntry[]
  review?: string
  id: string
  revision: number
  card: Card
  growth: Record<string, number>
  items: string[]
  tales: string[]
  busyCode?: string
  lost: boolean
}
export type HeroRules = {
  attributes: string[]
  budget: number
  skillPoints: number
  base: Record<string, number>
  disciplines: Record<string, string>
  kits: Record<string, string[]>
  templates: Card[]
}
export type Roster = { heroes: Hero[]; rules: HeroRules }
export type Journey = {
  seals?: string[]
  ward?: 'ready' | 'spent'
  atlas?: Place[]
  people?: Person[]
  fate?: Fate
  defense?: Defense
  boost?: boolean
  pendingTarget?: string
  admission?: string
  heroId?: string
  qi?: number
  maxQi?: number
  goal: string
  chapter: string
  moves: string[]
  memories: string[]
  outcome?: string
  gains?: Record<string, number>
}
export type HistoryEntry = {
  code: string
  title: string
  story: Story
  phase: Room['phase']
  role: string
  updated: string
  count: number
  scene: string
  ending?: string
  summary?: string
  outcome?: string
}
export type HistoryPage = { entries: HistoryEntry[]; next?: string }
export type Chronicle = {
  title: string
  phase: Room['phase']
  ending?: string
  outcome?: string
  feed: RecordLine[]
}

export type Fate = 'new' | 'active' | 'pending' | 'escaped' | 'stranded' | 'dead'
export const forms = ['透石劲', '掠影步', '回澜掌', '七曜指', '坐忘经', '叩天门'] as const
export type Form = (typeof forms)[number]
export type LifeEntry = {
  learned?: Form[]
  title: string
  ending: string
  date: string
  fate: Fate
  reason: string
  text: string
  code: string
  pending: boolean
}
export type Invention = {
  name: string
  kind: 'attribute' | 'skill'
  description: string
  value: number
  basis: string
}
export type Place = {
  links?: string[]
  region?: string
  name: string
  description: string
  status: 'current' | 'visited' | 'heard' | 'chart'
  via?: string
  event?: string
}
export type Person = {
  name: string
  description: string
  stance: string
  events: { id: string; scene: string; text: string; speech: boolean }[]
}
export const illustrations = [
  'gate',
  'yard',
  'clinic',
  'market',
  'winch',
  'boat',
  'tower',
  'tunnel',
  'dawn',
  'pilgrim',
  'compass',
  'forest',
  'forge',
  'falls',
  'belfry',
  'grotto',
  'orchard',
  'quarry',
  'library',
  'crag',
  'mirror',
  'reliquary',
  'summit',
] as const
export type Illustration = (typeof illustrations)[number]
export type Defense = 'dodge' | 'counter'
export type Foe = {
  id: string
  name: string
  hp: number
  maxHp: number
  attack: number
  dodge: number
  dex: number
  armor: number
  intent: string
}
export type Damage = {
  formula: string
  dice: number[]
  modifier: number
  total: number
  armor: number
  loss: number
  target: string
}
export type AdminRoomEntry = {
  code: string
  story: string
  title: string
  phase: Room['phase']
  updated: string
  count: number
  online: number
  scene: string
  ending?: string
}
export type AdminPage = { entries: AdminRoomEntry[]; next?: string; counts: Record<Room['phase'], number> }
