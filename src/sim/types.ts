export type Office =
  | 'king'
  | 'queen'
  | 'queens-rook'
  | 'kings-rook'
  | 'queens-bishop'
  | 'kings-bishop'
  | 'queens-knight'
  | 'kings-knight'

export type Piece = 'k' | 'q' | 'r' | 'b' | 'n' | 'p'
export type Bias = 'hawk' | 'steward' | 'duelist' | 'zealot'
export type Mood = 'happy' | 'neutral' | 'upset' | 'angry' | 'furious'
export type Phase = 'council' | 'play' | 'reckoning' | 'negotiate' | 'settled' | 'ended'
export type Scene = 'council' | 'reckoning' | 'discourse'
export type FormalAct = 'swear' | 'snub' | 'accuse' | 'private-counsel'
export type TreatyChoice = 'tribute' | 'hostage' | 'bond'
export type BattleEnd = 'win' | 'draw' | 'checkmate' | 'resign'
export type Badge = 'bar' | 'chevron' | 'pale' | 'cross'

export interface Period {
  name: string
  role: string
}

export interface Person {
  id: string
  name: string
  called: string
  office: Office
  piece: Piece
  home: string
  lives: number
  elo: number
  bias: Bias
  factionId: string
  influence: number
  grievance: Record<string, number>
  loyalty: number
  ignoredStreak: number
  battlesSinceHeeded: number
  exiled: boolean
  returnBattle: number
  alive: boolean
  fromPawnship: boolean
  pawnFile: string
  pawnOriginId: string
  scars: number
  weights: Record<string, number>
  periods: Period[]
}

export interface Pawn {
  id: string
  name: string
  called: string
  file: string
  home: string
  noticed: boolean
  promotedOnBoard: boolean
  bonusLives: number
  distinguished: string[]
  bias: Bias
  factionId: string
  elo: number
  heir: boolean
}

export interface Faction {
  id: string
  name: string
  hue: number
  badge: Badge
}

export interface ChronicleEvent {
  id: number
  name: string
  battle: number
  scene: Scene
  text: string
  highlight?: boolean
}

export type CouncilChoice =
  | 'swear'
  | 'favor'
  | 'snub'
  | 'abroad'
  | 'notice'
  | 'heir'
  | 'train'
  | 'break'
  | 'counsel'
  | 'exile'
  | 'recall'
  | 'muster'
  | 'invest'
  | 'arm'
  | 'pardon'
  | 'discipline'
  | 'feast'
  | 'tithe'
  | 'sanctuary'
  | 'proclaim'

export interface Attacker {
  name: string
  elo: number
  reason: string
  stake: string
  conflict: string
}

export interface Suggestion {
  personId: string
  uci: string
  san: string
  note: string
  echo: boolean
}

export interface EngineLine {
  move: string
  cp: number
  pv: string[]
}

export interface Reign {
  version: 1
  seed: number
  rng: number
  accent: number
  battle: number
  resignationsLeft: number
  standing: number
  morale: number
  people: Person[]
  pawns: Pawn[]
  factions: Faction[]
  events: ChronicleEvent[]
  nextId: number
  attacker: Attacker
  enemyName: string
  playerName: string
  tradition: string
  lastConflict: string
  handId: string
  handNamed: boolean
  commandsLeft: number
  feud: { a: string; b: string } | null
  oath: { a: string; b: string } | null
  councilAct: CouncilChoice | ''
  councilOffered: CouncilChoice[]
  overmightyId: string
  sentAbroadId: string
  abroadCooldown: number
  eloRelief: number
  phase: Phase
  endReason: string
  fen: string
  occupants: Record<string, string>
  capturedMajorIds: string[]
  discourseHeld: boolean
  discourseMoves: number
  hints: Record<string, string>
  spentHints: string[]
  consultUses: Record<string, number>
  shownHintId: string
  privateCounsel: string[]
  lastLines: EngineLine[]
  suggestions: Suggestion[]
  heededIds: string[]
  lastHeardId: string
  treatyTaken: number
  treatyLost: number
  pendingPromotion: boolean
  lastResult: '' | BattleEnd
  protectorId: string
  monumentThisBattle: boolean
  bondStruck: boolean
}

export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
export const MAX_RESIGNATIONS = 3
export const HAND_CONSULTS = 10

export const OFFICES: { office: Office; piece: Piece; home: string; title: string }[] = [
  { office: 'king', piece: 'k', home: 'e1', title: 'King' },
  { office: 'queen', piece: 'q', home: 'd1', title: 'Queen' },
  { office: 'queens-rook', piece: 'r', home: 'a1', title: "Queen's Rook" },
  { office: 'kings-rook', piece: 'r', home: 'h1', title: "King's Rook" },
  { office: 'queens-bishop', piece: 'b', home: 'c1', title: "Queen's Bishop" },
  { office: 'kings-bishop', piece: 'b', home: 'f1', title: "King's Bishop" },
  { office: 'queens-knight', piece: 'n', home: 'b1', title: "Queen's Knight" },
  { office: 'kings-knight', piece: 'n', home: 'g1', title: "King's Knight" },
]

export function officeTitle(office: Office): string {
  return OFFICES.find((entry) => entry.office === office)?.title ?? office
}

export function labelOf(person: { called: string; name: string }): string {
  return person.called.trim() || person.name
}

export function playerLabel(reign: { playerName?: string }): string {
  const name = reign.playerName?.trim() ?? ''
  return name || 'The sovereign'
}
