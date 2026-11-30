import { Chess, type Square } from 'chess.js'
import { renderTemplate } from './form'
import { moodLevel, rivalId } from './mood'
import { inventName } from './names'
import { createRng } from './rng'
import { suggest } from './suggest'
import { TRADITIONS, lexicon, traditionById, type Tradition } from './traditions'
import {
  type BattleEnd,
  type Bias,
  type ChronicleEvent,
  type CouncilChoice,
  type Faction,
  type FormalAct,
  type Pawn,
  type Person,
  type Piece,
  type Reign,
  type Scene,
  type TreatyChoice,
  MAX_RESIGNATIONS,
  OFFICES,
  START_FEN,
  labelOf,
  officeTitle,
  playerLabel,
} from './types'

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']
const BIASES: Bias[] = ['hawk', 'steward', 'duelist', 'zealot']
const BADGES = ['bar', 'chevron', 'pale', 'cross'] as const
const INFLUENCE: Record<Piece, number> = { k: 48, q: 52, r: 44, b: 40, n: 36, p: 20 }
const ELO_CENTER: Record<Piece, number> = { k: 2320, q: 2400, r: 2260, b: 2180, n: 2120, p: 1860 }

function clampElo(value: number) {
  return Math.max(1200, Math.min(2900, value))
}

function widenElos(people: { elo: number }[]) {
  if (people.length < 2) return
  const sorted = [...people].sort((a, b) => a.elo - b.elo)
  const low = sorted[0]
  const high = sorted[sorted.length - 1]
  if (!low || !high || high.elo - low.elo >= 500) return
  low.elo = clampElo(low.elo - 420)
  high.elo = clampElo(high.elo + 280)
}

function variedElo(rng: ReturnType<typeof createRng>, center: number): number {
  const roll = rng.next()
  if (roll < 0.16) return clampElo(center + 180 + rng.int(320))
  if (roll < 0.34) return clampElo(center - 380 - rng.int(280))
  return clampElo(center - 110 + rng.int(220))
}

export function attackerElo(battle: number): number {
  const table = [2500, 2560, 2640, 2720, 2800, 2880, 2960, 3080]
  if (battle <= 1) return table[0] ?? 2500
  if (battle <= 8) return table[battle - 1] ?? 3080
  return Math.min(3190, 3080 + (battle - 8) * 40)
}

export function effectiveElo(reign: Reign): number {
  const eased = Math.max(2200, attackerElo(reign.battle) - reign.eloRelief)
  if (reign.battle >= 8) return Math.max(3000, eased)
  return eased
}

export function personById(reign: Reign, id: string): Person | undefined {
  return reign.people.find((person) => person.id === id)
}

export function canResign(reign: Reign): boolean {
  return reign.phase === 'play' && reign.resignationsLeft > 0
}

export function bondAvailable(reign: Reign): boolean {
  return reign.factions.length > 1 && reign.treatyTaken - reign.treatyLost >= 1
}

function say(
  reign: Reign,
  name: string,
  scene: Scene,
  template: string,
  ctx: Record<string, string>,
  voiceId?: string,
): ChronicleEvent {
  const voice = traditionById(voiceId || reign.tradition)
  const rng = createRng(reign.rng)
  const full = { ...lexicon(voice), ...ctx }
  let text = renderTemplate(template, full, () => rng.next())
  const tail = voice.tails[name]
  if (tail) text = `${text} ${renderTemplate(tail, full, () => rng.next())}`
  reign.rng = rng.state
  const event: ChronicleEvent = {
    id: reign.nextId++,
    name,
    battle: reign.battle,
    scene,
    text,
  }
  reign.events.push(event)
  return event
}

function highlightLast(reign: Reign) {
  const event = reign.events[reign.events.length - 1]
  if (event) event.highlight = true
}

function addGrievance(reign: Reign, fromId: string, toId: string, amount: number) {
  const person = personById(reign, fromId)
  if (!person || !toId || fromId === toId) return
  person.grievance[toId] = (person.grievance[toId] ?? 0) + amount
}

function living(reign: Reign): Person[] {
  return reign.people.filter((person) => person.alive && !person.exiled)
}

export function createReign(seed: number): Reign {
  const rng = createRng(seed)
  const used = new Set<string>()
  const tradition = rng.pick(TRADITIONS)
  const factions: Faction[] = [0, 1].map((index) => ({
    id: `house-${index}`,
    name: `House ${inventName(rng, used)}`,
    hue: rng.int(360),
    badge: BADGES[index % BADGES.length] ?? 'bar',
  }))
  const people: Person[] = OFFICES.map((office, index) => {
    return {
      id: `major-${index + 1}`,
      name: inventName(rng, used),
      called: '',
      office: office.office,
      piece: office.piece,
      home: office.home,
      lives: 2,
      elo: variedElo(rng, ELO_CENTER[office.piece] ?? 2200),
      bias: BIASES[index % BIASES.length] ?? 'steward',
      factionId: factions[index % 2]?.id ?? 'house-0',
      influence: (INFLUENCE[office.piece] ?? 40) + rng.int(6),
      grievance: {},
      loyalty: 40 + rng.int(30),
      ignoredStreak: 0,
      battlesSinceHeeded: 0,
      exiled: false,
      returnBattle: 0,
      alive: true,
      fromPawnship: false,
      pawnFile: '',
      pawnOriginId: '',
      scars: 0,
      weights: {},
      periods: [{ name: 'of the first court', role: BIASES[index % BIASES.length] ?? 'steward' }],
    }
  })
  widenElos(people)
  const pawns: Pawn[] = FILES.map((file, index) => ({
    id: `pawn-${file}-1`,
    name: inventName(rng, used),
    called: '',
    file,
    home: `${file}2`,
    noticed: false,
    promotedOnBoard: false,
    bonusLives: 0,
    distinguished: [],
    bias: BIASES[index % BIASES.length] ?? 'hawk',
    factionId: factions[index % 2]?.id ?? 'house-0',
    elo: variedElo(rng, ELO_CENTER.p),
    heir: false,
  }))
  const reign: Reign = {
    version: 1,
    seed,
    rng: rng.state,
    accent: 0,
    battle: 1,
    resignationsLeft: MAX_RESIGNATIONS,
    standing: 40,
    morale: 60,
    people,
    pawns,
    factions,
    events: [],
    nextId: 1,
    attacker: { name: '', elo: 2500, reason: '', stake: '', conflict: tradition.id },
    enemyName: `${inventName(rng, used)} of ${inventName(rng, used)}`,
    playerName: inventName(rng, used),
    tradition: tradition.id,
    lastConflict: '',
    handId: '',
    handNamed: false,
    commandsLeft: 0,
    feud: null,
    oath: null,
    councilAct: '',
    councilOffered: [],
    overmightyId: '',
    sentAbroadId: '',
    abroadCooldown: 0,
    eloRelief: 0,
    phase: 'council',
    endReason: '',
    fen: START_FEN,
    occupants: {},
    capturedMajorIds: [],
    discourseHeld: false,
    discourseMoves: 0,
    hints: {},
    spentHints: [],
    consultUses: {},
    shownHintId: '',
    privateCounsel: [],
    lastLines: [],
    suggestions: [],
    heededIds: [],
    lastHeardId: '',
    treatyTaken: 0,
    treatyLost: 0,
    pendingPromotion: false,
    lastResult: '',
    protectorId: '',
    monumentThisBattle: false,
    bondStruck: false,
  }
  reign.rng = rng.state
  say(
    reign,
    'ReignOpened',
    'council',
    'You are <player>, <lord> of <house>. You move the white pieces. Your king, <king>, is the officer on the king’s square. <house> keeps eight officers of the <court>, and the pawnship waits beneath them. <banner>',
    {
      player: playerLabel(reign),
      house: reign.factions[0]?.name ?? 'The court',
      king: labelOf(people.find((person) => person.office === 'king') ?? people[0]!),
    },
  )
  composeBattle(reign)
  return reign
}

function placeCourt(reign: Reign) {
  const occupants: Record<string, string> = {}
  for (const person of reign.people) {
    if (person.alive) occupants[person.home] = person.id
  }
  for (const pawn of reign.pawns) occupants[pawn.home] = pawn.id
  reign.occupants = occupants
  reign.fen = START_FEN
  reign.hints = {}
  reign.spentHints = []
  reign.consultUses = {}
  reign.shownHintId = ''
}

function pickFeud(reign: Reign): { a: string; b: string } | null {
  const council = living(reign).filter((person) => person.id !== reign.sentAbroadId)
  let best: { a: string; b: string } | null = null
  let heat = -1
  for (const a of council) {
    for (const b of council) {
      if (a.id >= b.id) continue
      const cross = a.factionId !== b.factionId ? 2 : 0
      const value = (a.grievance[b.id] ?? 0) + (b.grievance[a.id] ?? 0) + cross
      if (value > heat) {
        heat = value
        best = { a: a.id, b: b.id }
      }
    }
  }
  return best
}

function nextConflict(reign: Reign): Tradition {
  const rng = createRng(reign.rng)
  const pool = TRADITIONS.filter((item) => item.id !== reign.lastConflict)
  const chosen = rng.pick(pool.length > 0 ? pool : TRADITIONS)
  reign.rng = rng.state
  reign.lastConflict = chosen.id
  return chosen
}

function warReason(reign: Reign, voice: Tradition): { reason: string; stake: string } {
  const rng = createRng(reign.rng)
  const fill = (template: string, extra: Record<string, string>) =>
    renderTemplate(template, { ...lexicon(voice), ...extra }, () => rng.next())
  const exile = reign.people.find((person) => person.exiled)
  let reason = fill('<blood>', {})
  let stake = `the ${voice.lord}`
  if (exile) {
    reason = `${labelOf(exile)} rides with the enemy`
    stake = `the office of ${officeTitle(exile.office)}`
  } else {
    const broken = [...reign.events].reverse().find((event) => event.name === 'OathBroken')
    if (broken && broken.battle >= reign.battle - 1) {
      reason = fill('a <oathword> was broken in the <council>', {})
    } else if (reign.morale < 45 && reign.battle > 1) {
      reason = fill('the last defeat left the <court> without respect', {})
    } else if (reign.events.some((event) => event.name === 'HeirCutOff')) {
      reason = 'a promised office cut off a waiting claim'
      stake = 'that office'
    }
  }
  reign.rng = rng.state
  return { reason, stake }
}

function reviewReturns(reign: Reign) {
  for (const person of reign.people) {
    if (person.exiled && person.returnBattle > 0 && reign.battle >= person.returnBattle) {
      person.exiled = false
      person.loyalty = Math.max(10, person.loyalty - 8)
      say(reign, 'Return', 'council', '<name> comes back from <exileword>, and the <court> does not pretend it was nothing.', {
        name: labelOf(person),
      })
    }
  }
}

function reviewOath(reign: Reign) {
  if (!reign.oath) return
  const a = personById(reign, reign.oath.a)
  const b = personById(reign, reign.oath.b)
  if (!a || !b || !a.alive || !b.alive) {
    reign.oath = null
    return
  }
  const heat = (a.grievance[b.id] ?? 0) + (b.grievance[a.id] ?? 0)
  if (heat < 14) return
  say(
    reign,
    'OathBroken',
    'council',
    'The <oathword> between <a> and <b> does not hold. <oathbreak>',
    { a: labelOf(a), b: labelOf(b) },
  )
  addGrievance(reign, a.id, b.id, 4)
  addGrievance(reign, b.id, a.id, 4)
  reign.oath = null
}

export function reviewOvermighty(reign: Reign) {
  const council = living(reign)
  if (council.length < 2) {
    reign.overmightyId = ''
    return
  }
  const sorted = [...council].sort((a, b) => b.influence - a.influence)
  const top = sorted[0]
  const second = sorted[1]
  if (!top || !second) return
  if (top.influence >= 70 && top.influence - second.influence >= 22) {
    if (reign.overmightyId !== top.id) {
      reign.overmightyId = top.id
      say(
        reign,
        'Overmighty',
        'council',
        '<name> can raise more force than the <lord> can easily refuse. Quieter voices begin to echo them.',
        { name: labelOf(top) },
      )
    }
    return
  }
  reign.overmightyId = ''
}

function maybeSendAbroad(reign: Reign) {
  if (reign.sentAbroadId) {
    const returned = personById(reign, reign.sentAbroadId)
    if (returned) {
      say(reign, 'CounselReturned', 'council', '<name> is home from the foreign court.', {
        name: labelOf(returned),
      })
    }
    reign.sentAbroadId = ''
  }
  if (reign.abroadCooldown > 0) {
    reign.abroadCooldown -= 1
    return
  }
  if (reign.morale >= 42) return
  const feudIds = new Set([reign.feud?.a, reign.feud?.b])
  const candidates = living(reign).filter((person) => person.office !== 'king' && !feudIds.has(person.id))
  if (candidates.length === 0) return
  const rng = createRng(reign.rng)
  const chosen = rng.pick(candidates)
  reign.rng = rng.state
  reign.sentAbroadId = chosen.id
  reign.eloRelief += 40
  reign.abroadCooldown = 2
  say(
    reign,
    'SentAbroad',
    'council',
    '<name> is sent abroad to soften the next attacker. They will not speak in this battle, and the <court> owes a debt.',
    { name: labelOf(chosen) },
  )
}

function composeBattle(reign: Reign) {
  reviewReturns(reign)
  reviewOath(reign)
  const conflict = nextConflict(reign)
  const reason = warReason(reign, conflict)
  const elo = effectiveElo(reign)
  reign.attacker = {
    name: reign.enemyName,
    elo,
    reason: reason.reason,
    stake: reason.stake,
    conflict: conflict.id,
  }
  say(
    reign,
    'WarDeclared',
    'council',
    '<attacker> comes against the <court> at <elo>, for <reason>. The stake is <stake>.',
    {
      attacker: reign.attacker.name,
      elo: String(elo),
      reason: reason.reason,
      stake: reason.stake,
    },
    conflict.id,
  )
  reign.feud = pickFeud(reign)
  if (reign.feud) {
    const a = personById(reign, reign.feud.a)
    const b = personById(reign, reign.feud.b)
    if (a && b) {
      say(
        reign,
        'CouncilFeud',
        'council',
        '<a> and <b> cannot share the <council>. <a> speaks as a <biasA>. <b> answers as a <biasB>.',
        { a: labelOf(a), b: labelOf(b), biasA: a.bias, biasB: b.bias },
      )
    }
  }
  maybeSendAbroad(reign)
  reviewOvermighty(reign)
  reign.capturedMajorIds = []
  reign.privateCounsel = []
  reign.lastLines = []
  reign.suggestions = []
  reign.heededIds = []
  reign.treatyTaken = 0
  reign.treatyLost = 0
  reign.pendingPromotion = false
  reign.lastResult = ''
  reign.councilAct = ''
  rollCouncilOffered(reign)
  reign.handId = ''
  reign.handNamed = false
  reign.discourseHeld = false
  reign.accent = Math.abs(reign.seed * 47 + reign.battle * 113) % 360
  reign.phase = 'council'
  for (const person of reign.people) {
    person.ignoredStreak = Math.max(0, person.ignoredStreak - 1)
  }
  placeCourt(reign)
}

export function swearOath(reign: Reign): boolean {
  if (reign.phase !== 'council' || !reign.feud || reign.oath || reign.councilAct) return false
  const a = personById(reign, reign.feud.a)
  const b = personById(reign, reign.feud.b)
  if (!a || !b) return false
  reign.oath = { a: a.id, b: b.id }
  a.grievance[b.id] = Math.max(0, (a.grievance[b.id] ?? 0) - 6)
  b.grievance[a.id] = Math.max(0, (b.grievance[a.id] ?? 0) - 6)
  say(reign, 'OathSworn', 'council', '<a> and <b> swear a <oathword> before the <council>. The chronicle keeps the words.', {
    a: labelOf(a),
    b: labelOf(b),
  })
  highlightLast(reign)
  reign.councilAct = 'swear'
  return true
}

function courtOfficers(reign: Reign): Person[] {
  return living(reign).filter((person) => person.office !== 'king' && person.id !== reign.sentAbroadId)
}

function byInfluence(people: Person[], direction: 'loud' | 'quiet'): Person | undefined {
  const sorted = [...people].sort((a, b) => a.influence - b.influence || a.name.localeCompare(b.name))
  return direction === 'quiet' ? sorted[0] : sorted[sorted.length - 1]
}

function noticeCandidate(reign: Reign) {
  return [...reign.pawns]
    .filter((pawn) => !pawn.noticed)
    .sort((a, b) => a.file.charCodeAt(0) - b.file.charCodeAt(0))[0]
}

function heirCandidate(reign: Reign) {
  if (reign.pawns.some((pawn) => pawn.heir)) return undefined
  return [...reign.pawns].sort((a, b) => a.file.charCodeAt(0) - b.file.charCodeAt(0))[0]
}

function exiledOfficer(reign: Reign): Person | undefined {
  return reign.people.find((person) => person.alive && person.exiled)
}

const COUNCIL_POOL: CouncilChoice[] = [
  'swear',
  'favor',
  'snub',
  'abroad',
  'notice',
  'heir',
  'train',
  'break',
  'counsel',
  'exile',
  'recall',
  'muster',
  'invest',
  'arm',
  'pardon',
  'discipline',
  'feast',
  'tithe',
  'sanctuary',
  'proclaim',
]

/** Each battle draws a fresh subset from the full political pool. */
function rollCouncilOffered(reign: Reign) {
  const rng = createRng((Math.imul(reign.seed, 1597334677) ^ Math.imul(reign.battle, 3812015801)) >>> 0 || 1)
  const order = [...COUNCIL_POOL]
  for (let index = order.length - 1; index > 0; index -= 1) {
    const swap = rng.int(index + 1)
    const keep = order[index]!
    order[index] = order[swap]!
    order[swap] = keep
  }
  const count = 5 + rng.int(2)
  reign.councilOffered = order.slice(0, count)
}

export function ensureCouncilOffered(reign: Reign) {
  if (reign.phase === 'council' && reign.councilOffered.length === 0) rollCouncilOffered(reign)
}

function allCouncilCandidates(reign: Reign): { id: CouncilChoice; label: string; detail: string }[] {
  const options: { id: CouncilChoice; label: string; detail: string }[] = []
  const officers = courtOfficers(reign)
  const quiet = byInfluence(officers, 'quiet')
  const loud = byInfluence(officers, 'loud')
  if (reign.feud && !reign.oath) {
    const a = personById(reign, reign.feud.a)
    const b = personById(reign, reign.feud.b)
    if (a && b) {
      options.push({
        id: 'swear',
        label: 'Swear them to peace',
        detail: `${labelOf(a)} and ${labelOf(b)} cool their grievance, and the chronicle keeps the oath.`,
      })
    }
  }
  if (reign.oath) {
    options.push({
      id: 'break',
      label: 'Break the recorded oath',
      detail: 'The chronicle will call it betrayal. Grievance returns to both houses.',
    })
  }
  if (quiet && loud && quiet.id !== loud.id) {
    options.push({
      id: 'favor',
      label: `Favor ${labelOf(quiet)}`,
      detail: `${labelOf(quiet)} gains influence. ${labelOf(loud)} resents the preference.`,
    })
    options.push({
      id: 'pardon',
      label: `Pardon ${labelOf(quiet)}`,
      detail: `Grievance against ${labelOf(quiet)} thins across the court.`,
    })
    options.push({
      id: 'sanctuary',
      label: `Give ${labelOf(quiet)} sanctuary`,
      detail: `${labelOf(quiet)} is shielded. Grievance written against them is struck from the council.`,
    })
    options.push({
      id: 'invest',
      label: `Invest in ${labelOf(quiet)}`,
      detail: `${labelOf(quiet)} gains influence. Standing pays for the preference.`,
    })
    options.push({
      id: 'counsel',
      label: `Private counsel with ${labelOf(quiet)}`,
      detail: `${labelOf(quiet)} may speak apart from the louder voice when battle opens.`,
    })
  }
  if (loud) {
    options.push({
      id: 'snub',
      label: `Snub ${labelOf(loud)}`,
      detail: `${labelOf(loud)} loses influence and loyalty, and remembers the slight.`,
    })
    options.push({
      id: 'arm',
      label: `Arm ${labelOf(loud)}`,
      detail: `${labelOf(loud)} trains before the battle. Their Elo rises.`,
    })
    options.push({
      id: 'discipline',
      label: `Discipline ${labelOf(loud)}`,
      detail:
        reign.overmightyId === loud.id
          ? `${labelOf(loud)} is over-mighty. Their influence is cut before the field.`
          : `${labelOf(loud)} is reminded who holds the crown.`,
    })
    if (!loud.exiled) {
      options.push({
        id: 'exile',
        label: `Exile ${labelOf(loud)}`,
        detail: `${labelOf(loud)} keeps their square but loses their voice for several battles.`,
      })
    }
  }
  if (!reign.sentAbroadId && loud && !loud.exiled) {
    options.push({
      id: 'abroad',
      label: `Send ${labelOf(loud)} abroad`,
      detail: `${labelOf(loud)} gives no counsel this battle, and the next attacker is a step softer.`,
    })
  }
  const recalled = exiledOfficer(reign)
  if (recalled) {
    options.push({
      id: 'recall',
      label: `Recall ${labelOf(recalled)}`,
      detail: `${labelOf(recalled)} returns from exile. Loyalty does not.`,
    })
  }
  const pawn = noticeCandidate(reign)
  if (pawn) {
    options.push({
      id: 'notice',
      label: `Notice ${labelOf(pawn)}`,
      detail: `The pawnship of the ${pawn.file} file is written into the chronicle.`,
    })
  }
  const heir = heirCandidate(reign)
  if (heir) {
    options.push({
      id: 'heir',
      label: `Name ${labelOf(heir)} heir`,
      detail: `${labelOf(heir)} of the ${heir.file} file is marked to rise, and a waiting officer is cut off.`,
    })
  }
  const named = reign.pawns.find((entry) => entry.heir)
  if (named) {
    options.push({
      id: 'train',
      label: `Train ${labelOf(named)}`,
      detail: `${labelOf(named)} studies before the battle. Their Elo rises sharply.`,
    })
  }
  options.push({
    id: 'muster',
    label: 'Muster the court',
    detail: 'Morale rises. The chronicle records a court ready for the field.',
  })
  options.push({
    id: 'feast',
    label: 'Hold a feast',
    detail: 'Loyalty spreads through the officers. Standing pays for the table.',
  })
  options.push({
    id: 'tithe',
    label: 'Raise a war tithe',
    detail: 'Standing rises. Morale does not love the levy.',
  })
  options.push({
    id: 'proclaim',
    label: 'Proclaim the reign',
    detail: 'Morale and standing rise. The enemy will read it in the chronicle.',
  })
  return options
}

export function councilOptions(reign: Reign): { id: CouncilChoice; label: string; detail: string }[] {
  if (reign.phase !== 'council' || reign.councilAct) return []
  const offered = new Set(reign.councilOffered)
  return allCouncilCandidates(reign).filter((option) => offered.has(option.id))
}

export function chooseCouncil(reign: Reign, choice: CouncilChoice): boolean {
  if (reign.phase !== 'council' || reign.councilAct) return false
  if (!councilOptions(reign).some((option) => option.id === choice)) return false
  if (choice === 'swear') return swearOath(reign)
  const officers = courtOfficers(reign)
  const quiet = byInfluence(officers, 'quiet')
  const loud = byInfluence(officers, 'loud')
  if (choice === 'favor' && quiet && loud && quiet.id !== loud.id) {
    quiet.influence += 6
    quiet.loyalty = Math.min(100, quiet.loyalty + 4)
    addGrievance(reign, loud.id, quiet.id, 3)
    say(reign, 'PlayerFavor', 'council', 'You favor <name> before the battle. Their voice carries further, and <other> resents it.', {
      name: labelOf(quiet),
      other: labelOf(loud),
    })
  } else if (choice === 'snub' && loud) {
    loud.influence = Math.max(8, loud.influence - 5)
    loud.loyalty = Math.max(0, loud.loyalty - 6)
    const king = reign.people.find((person) => person.office === 'king')
    if (king) addGrievance(reign, loud.id, king.id, 4)
    say(reign, 'PlayerSnub', 'council', 'You snub <name> before the battle. Their influence and loyalty thin, and they remember it.', {
      name: labelOf(loud),
    })
  } else if (choice === 'abroad' && loud && !reign.sentAbroadId) {
    reign.sentAbroadId = loud.id
    reign.eloRelief += 20
    say(
      reign,
      'PlayerAbroad',
      'council',
      'You send <name> abroad before the battle. They give no counsel, and the next attacker is a step softer.',
      { name: labelOf(loud) },
    )
  } else if (choice === 'notice') {
    const pawn = noticeCandidate(reign)
    if (!pawn) return false
    pawn.noticed = true
    const note = `noticed before battle ${reign.battle}`
    if (!pawn.distinguished.includes(note)) pawn.distinguished.push(note)
    say(reign, 'PlayerNotice', 'council', 'You notice <name> of the pawnship of the <file> file. The chronicle writes the name.', {
      name: labelOf(pawn),
      file: pawn.file,
    })
  } else if (choice === 'heir') {
    const pawn = heirCandidate(reign)
    if (!pawn) return false
    for (const other of reign.pawns) other.heir = other.id === pawn.id
    pawn.noticed = true
    pawn.bonusLives += 1
    const waiting = byInfluence(officers, 'loud')
    const king = reign.people.find((person) => person.office === 'king')
    if (waiting && king) addGrievance(reign, waiting.id, king.id, 3)
    say(
      reign,
      'PlayerHeir',
      'council',
      'You name <name> heir from the pawnship of the <file> file. <other> is cut off.',
      { name: labelOf(pawn), file: pawn.file, other: waiting ? labelOf(waiting) : 'A waiting officer' },
    )
  } else if (choice === 'train') {
    const pawn = reign.pawns.find((entry) => entry.heir)
    if (!pawn) return false
    pawn.elo += 240
    const note = `trained before battle ${reign.battle}`
    if (!pawn.distinguished.includes(note)) pawn.distinguished.push(note)
    say(reign, 'PlayerTrain', 'council', 'You train <name>, heir of the <file> file. Their Elo rises sharply before the battle.', {
      name: labelOf(pawn),
      file: pawn.file,
    })
  } else if (choice === 'break') {
    if (!reign.oath) return false
    const a = personById(reign, reign.oath.a)
    const b = personById(reign, reign.oath.b)
    if (a && b) {
      addGrievance(reign, a.id, b.id, 4)
      addGrievance(reign, b.id, a.id, 4)
    }
    reign.oath = null
    say(reign, 'OathBroken', 'council', 'You break the recorded oath. The <council> will call it betrayal.', {})
  } else if (choice === 'counsel' && quiet && !quiet.exiled) {
    if (!reign.privateCounsel.includes(quiet.id)) reign.privateCounsel.push(quiet.id)
    say(reign, 'PlayerCounsel', 'council', 'You give <name> a private hearing before the battle.', { name: labelOf(quiet) })
  } else if (choice === 'exile' && loud && !loud.exiled) {
    loud.exiled = true
    loud.returnBattle = reign.battle + 3
    say(reign, 'PlayerExile', 'council', 'You exile <name> before the battle. Their voice is gone until battle <return>.', {
      name: labelOf(loud),
      return: String(loud.returnBattle),
    })
  } else if (choice === 'recall') {
    const person = exiledOfficer(reign)
    if (!person) return false
    person.exiled = false
    person.returnBattle = 0
    person.loyalty = Math.max(0, person.loyalty - 4)
    say(reign, 'PlayerRecall', 'council', 'You recall <name> from exile. The court does not pretend it was nothing.', {
      name: labelOf(person),
    })
  } else if (choice === 'muster') {
    reign.morale = Math.min(100, reign.morale + 8)
    say(reign, 'PlayerMuster', 'council', 'You muster the <court> before the battle. Morale rises.', {})
  } else if (choice === 'invest' && quiet) {
    if (!payStanding(reign, 5)) return false
    quiet.influence += 8
    say(reign, 'PlayerInvest', 'council', 'You invest in <name>. Their influence rises.', { name: labelOf(quiet) })
  } else if (choice === 'arm' && loud) {
    loud.elo += 40
    say(reign, 'PlayerArm', 'council', 'You arm <name> before the battle. Their Elo rises.', { name: labelOf(loud) })
  } else if (choice === 'pardon' && quiet) {
    for (const person of reign.people) {
      person.grievance[quiet.id] = Math.max(0, (person.grievance[quiet.id] ?? 0) - 5)
    }
    say(reign, 'PlayerPardon', 'council', 'You pardon <name>. Grievance against them thins.', { name: labelOf(quiet) })
  } else if (choice === 'discipline' && loud) {
    loud.influence = Math.max(8, loud.influence - (reign.overmightyId === loud.id ? 12 : 5))
    loud.loyalty = Math.max(0, loud.loyalty - 3)
    say(reign, 'PlayerDiscipline', 'council', 'You discipline <name> before the battle.', { name: labelOf(loud) })
    reviewOvermighty(reign)
  } else if (choice === 'feast') {
    if (!payStanding(reign, 2)) return false
    for (const person of living(reign)) person.loyalty = Math.min(100, person.loyalty + 3)
    reign.morale = Math.min(100, reign.morale + 4)
    say(reign, 'PlayerFeast', 'council', 'You hold a feast before the battle. Loyalty spreads.', {})
  } else if (choice === 'tithe') {
    reign.standing = Math.min(100, reign.standing + 6)
    reign.morale = Math.max(0, reign.morale - 4)
    say(reign, 'PlayerTithe', 'council', 'You raise a war tithe. Standing rises; morale does not love the levy.', {})
  } else if (choice === 'sanctuary' && quiet) {
    for (const person of reign.people) {
      delete person.grievance[quiet.id]
    }
    quiet.loyalty = Math.min(100, quiet.loyalty + 5)
    say(reign, 'PlayerSanctuary', 'council', 'You give <name> sanctuary. Grievance against them is struck from the council.', {
      name: labelOf(quiet),
    })
  } else if (choice === 'proclaim') {
    reign.morale = Math.min(100, reign.morale + 5)
    reign.standing = Math.min(100, reign.standing + 2)
    say(reign, 'PlayerProclaim', 'council', 'You proclaim the reign before the battle. The enemy will read it.', {})
  } else {
    return false
  }
  highlightLast(reign)
  reign.councilAct = choice
  return true
}

function growElos(reign: Reign, kind: BattleEnd) {
  const gain = kind === 'win' ? 16 : kind === 'draw' ? 9 : 5
  for (const person of reign.people) if (person.alive) person.elo += gain
  for (const pawn of reign.pawns) pawn.elo += gain
}

const GRAND_TITLES = [
  '<player>, great <lord> of <house>',
  '<player>, <lord> victorious over <attacker>',
  'the <lord> of <house> who has kept <wins> fields',
]
const RISING_TITLES = ['<player>, rising <lord> of the <court>', '<player>, <lord> of <house>, twice proved']
const KEPT_TITLES = ['<player>, <lord> of <house>, once victorious']
const OPENING_TITLES = ['<player>, new <lord> of <house>', '<player>, <lord> of the <court>']
const DIM_TITLES = ['<player>, diminished <lord> of <house>', '<player>, a <lord> who yielded to <attacker>']
const BROKEN_TITLES = ['<player>, the broken <lord> of <house>', '<player>, <lord> without the <court>']

/** A title drawn from the same chronicle templates as the rest of the reign. */
export function courtTitle(reign: Reign): string {
  const voice = traditionById(reign.tradition)
  const wins = reign.events.filter((event) => event.name === 'BattleWon').length
  const defeats = reign.events.filter((event) => event.name === 'Resignation' || event.name === 'Checkmate').length
  const net = wins - defeats
  const band =
    net >= 4 ? GRAND_TITLES : net >= 2 ? RISING_TITLES : net >= 1 ? KEPT_TITLES : net <= -3 ? BROKEN_TITLES : net <= -1 ? DIM_TITLES : OPENING_TITLES
  const ctx = {
    ...lexicon(voice),
    house: reign.factions[0]?.name ?? voice.court,
    player: playerLabel(reign),
    attacker: reign.attacker.name || 'the enemy',
    wins: String(wins),
    defeats: String(defeats),
  }
  const rng = createRng(((reign.seed + wins * 997 + defeats * 131) >>> 0) || 1)
  let text = renderTemplate(rng.pick(band), ctx, () => rng.next())
  if (reign.oath) text += renderTemplate(', bound by <oathword>', ctx, () => rng.next())
  if (reign.overmightyId && net < 2) text += renderTemplate(', pressed in the <council>', ctx, () => rng.next())
  return text
}

/** One officer reads the engine evaluation. No language model. */
export function counselOf(reign: Reign): string {
  if (reign.phase !== 'play') return ''
  const best = reign.lastLines.find((line) => line.move.length >= 4)
  if (!best) return ''
  const speakers = living(reign).filter((person) => person.id !== reign.sentAbroadId)
  const speaker = [...speakers].sort((a, b) => b.elo - a.elo)[0]
  if (!speaker) return ''
  const voice = traditionById(reign.tradition)
  const band =
    best.cp >= 120
      ? '<name> says the <court> has the better of the field.'
      : best.cp <= -120
        ? '<name> says <attacker> has the better of the field.'
        : '<name> says the field is even enough to be dangerous.'
  const ctx = {
    ...lexicon(voice),
    name: labelOf(speaker),
    attacker: reign.attacker.name || 'the enemy',
  }
  const rng = createRng(((reign.seed + reign.battle * 17 + Math.abs(best.cp)) >>> 0) || 1)
  return renderTemplate(band, ctx, () => rng.next())
}

function handEligible(reign: Reign, person: Person | undefined): person is Person {
  return !!person && person.alive && !person.exiled && person.office !== 'king' && person.id !== reign.sentAbroadId
}

/** Name the Hand before the battle. A new battle clears the previous choice. */
export function nameHand(reign: Reign, personId: string): boolean {
  if (reign.phase !== 'council') return false
  const person = personById(reign, personId)
  if (!handEligible(reign, person)) return false
  reign.handId = person.id
  reign.handNamed = true
  reign.events = reign.events.filter((event) => !(event.battle === reign.battle && event.name === 'HandNamed'))
  say(reign, 'HandNamed', 'council', 'You name <name> the Hand. They may be consulted ten times in the battle.', {
    name: labelOf(person),
  })
  highlightLast(reign)
  return true
}

export function beginPlay(reign: Reign): boolean {
  if (reign.phase !== 'council' || !reign.handNamed) return false
  const hand = personById(reign, reign.handId)
  if (!handEligible(reign, hand)) return false
  reign.phase = 'play'
  reign.discourseHeld = false
  reign.discourseMoves = 0
  return true
}

function choosePawn(reign: Reign): Pawn | undefined {
  const heir = reign.pawns.find((pawn) => pawn.heir)
  if (heir) return heir
  const noticed = reign.pawns.filter((pawn) => pawn.noticed || pawn.promotedOnBoard)
  if (noticed.length > 0) {
    return [...noticed].sort(
      (a, b) => b.distinguished.length - a.distinguished.length || a.file.charCodeAt(0) - b.file.charCodeAt(0),
    )[0]
  }
  return [...reign.pawns].sort((a, b) => a.file.charCodeAt(0) - b.file.charCodeAt(0))[0]
}

function raiseFromPawnship(reign: Reign, dead: Person) {
  const pawn = choosePawn(reign)
  if (!pawn) return
  const successor: Person = {
    id: `raised-${reign.nextId}`,
    name: pawn.name,
    called: pawn.called,
    office: dead.office,
    piece: dead.piece,
    home: dead.home,
    lives: 2 + pawn.bonusLives,
    elo: Math.max(2200, dead.elo - 80),
    bias: pawn.bias,
    factionId: dead.factionId,
    influence: Math.max(24, dead.influence - 12),
    grievance: { ...dead.grievance },
    loyalty: 30,
    ignoredStreak: 0,
    battlesSinceHeeded: 0,
    exiled: false,
    returnBattle: 0,
    alive: true,
    fromPawnship: true,
    pawnFile: pawn.file,
    pawnOriginId: pawn.id,
    scars: 0,
    weights: {},
    periods: [{ name: `the pawnship of the ${pawn.file} file`, role: pawn.bias }],
  }
  const index = reign.people.findIndex((person) => person.id === dead.id)
  if (index >= 0) reign.people[index] = successor
  reign.pawns = reign.pawns.filter((entry) => entry.id !== pawn.id)
  const used = new Set(reign.people.map((person) => person.name).concat(reign.pawns.map((entry) => entry.name)))
  const rng = createRng(reign.rng)
  const fresh: Pawn = {
    id: `pawn-${pawn.file}-${reign.nextId}`,
    name: inventName(rng, used),
    called: '',
    file: pawn.file,
    home: `${pawn.file}2`,
    noticed: false,
    promotedOnBoard: false,
    bonusLives: 0,
    distinguished: [],
    bias: BIASES[rng.int(BIASES.length)] ?? 'hawk',
    factionId: pawn.factionId,
    elo: Math.max(2100, pawn.elo - 20),
    heir: false,
  }
  reign.rng = rng.state
  reign.pawns.push(fresh)
  say(
    reign,
    'RaisedFromPawnship',
    'reckoning',
    '<name> is taken from the pawnship of the <file> file to fill the office of <office>, and carries the friends and enemies of <dead>.',
    {
      name: labelOf(successor),
      file: pawn.file,
      office: officeTitle(dead.office),
      dead: labelOf(dead),
    },
  )
}

function spendCaptures(reign: Reign) {
  const ids = [...new Set(reign.capturedMajorIds)]
  for (const id of ids) {
    const person = personById(reign, id)
    if (!person || !person.alive) continue
    if (reign.lastResult === 'win') {
      person.scars += 1
      person.periods.push({ name: 'the scarred year', role: person.bias })
      say(reign, 'Scar', 'reckoning', '<name> returns from the field with a scar the next council must mention.', {
        name: labelOf(person),
      })
      continue
    }
    if (reign.lastResult === 'draw') continue
    person.lives -= 1
    say(reign, 'LifeSpent', 'reckoning', '<name> spends a life. <lives> remain.', {
      name: labelOf(person),
      lives: String(Math.max(0, person.lives)),
    })
    if (person.lives <= 0) {
      person.alive = false
      say(reign, 'PieceDied', 'reckoning', '<name>, <office>, is dead. <mourning>', {
        name: labelOf(person),
        office: officeTitle(person.office),
      })
      raiseFromPawnship(reign, person)
    }
  }
}

export function finishBattle(reign: Reign, kind: BattleEnd): boolean {
  if (reign.phase !== 'play') return false
  if (kind === 'resign' && reign.resignationsLeft <= 0) return false
  reign.lastResult = kind
  if (kind === 'win') {
    reign.morale = Math.min(80, reign.morale + 4)
    say(reign, 'BattleWon', 'reckoning', 'The <court> breaks <attacker> at <elo>. <taken> of theirs fell, and <lost> of ours.', {
      attacker: reign.attacker.name,
      elo: String(reign.attacker.elo),
      taken: String(reign.treatyTaken),
      lost: String(reign.treatyLost),
    })
  } else if (kind === 'draw') {
    reign.morale = Math.max(0, reign.morale - 4)
    say(reign, 'BattleDrawn', 'reckoning', 'The battle with <attacker> ends without a <lord> falling.', {
      attacker: reign.attacker.name,
    })
  } else if (kind === 'checkmate') {
    reign.morale = Math.max(0, reign.morale - 10)
    say(reign, 'Checkmate', 'reckoning', '<attacker> mates the <lord>. The reign ends.', {
      attacker: reign.attacker.name,
    })
  } else {
    reign.morale = Math.max(0, reign.morale - 8)
    say(
      reign,
      'Resignation',
      'reckoning',
      'The <lord> yields the field to <attacker>. This is resignation <used> of <max>. <yield>',
      {
        attacker: reign.attacker.name,
        used: String(MAX_RESIGNATIONS - reign.resignationsLeft + 1),
        max: String(MAX_RESIGNATIONS),
      },
    )
  }
  if (reign.lastHeardId) {
    const heard = personById(reign, reign.lastHeardId)
    if (heard) {
      say(reign, 'AdviceTaken', 'reckoning', 'The <lord> heeded <name>.', { name: labelOf(heard) })
    }
  }
  for (const person of reign.people) {
    if (!person.alive) continue
    if (!reign.heededIds.includes(person.id)) person.battlesSinceHeeded += 1
    if (person.ignoredStreak >= 3 && reign.lastHeardId && person.id !== reign.lastHeardId) {
      addGrievance(reign, person.id, reign.lastHeardId, 4)
    }
  }
  spendCaptures(reign)
  growElos(reign, kind)
  if (kind === 'checkmate') {
    reign.phase = 'ended'
    reign.endReason = 'Checkmate. The sovereign is dead and the reign is over.'
    return true
  }
  if (kind === 'resign') {
    reign.resignationsLeft -= 1
    reign.phase = 'negotiate'
    return true
  }
  reign.pendingPromotion = kind === 'win'
  reign.phase = 'reckoning'
  return true
}

export function promote(reign: Reign, id: string): boolean {
  if (reign.phase !== 'reckoning' || !reign.pendingPromotion) return false
  const person = personById(reign, id)
  if (person && person.alive && !person.exiled) {
    person.lives += 1
    person.influence += 8
    const rival = [...reign.people]
      .filter((entry) => entry.alive && entry.id !== person.id && entry.factionId !== person.factionId)
      .sort((a, b) => b.influence - a.influence)[0]
    if (rival) addGrievance(reign, rival.id, person.id, 6)
    say(reign, 'PoliticalPromotion', 'reckoning', '<name> is promoted. They gain a life, and the passed-over do not forget.', {
      name: labelOf(person),
    })
    if (rival) {
      say(reign, 'HeirCutOff', 'reckoning', 'Raising <name> cuts off <rival>, who was waiting.', {
        name: labelOf(person),
        rival: labelOf(rival),
      })
    }
    reign.pendingPromotion = false
    reviewOvermighty(reign)
    return true
  }
  const pawn = reign.pawns.find((entry) => entry.id === id)
  if (!pawn) return false
  for (const other of reign.pawns) other.heir = other.id === pawn.id
  pawn.noticed = true
  pawn.bonusLives += 1
  const waiting = [...reign.people]
    .filter((entry) => entry.alive && entry.office !== 'king')
    .sort((a, b) => b.influence - a.influence)[0]
  say(
    reign,
    'HeirCutOff',
    'reckoning',
    '<name>, still of the pawnship of the <file> file, is promised the next empty office. <rival> was waiting.',
    {
      name: labelOf(pawn),
      file: pawn.file,
      rival: waiting ? labelOf(waiting) : 'no one',
    },
  )
  if (waiting) {
    const king = reign.people.find((entry) => entry.office === 'king')
    if (king) addGrievance(reign, waiting.id, king.id, 3)
  }
  reign.pendingPromotion = false
  return true
}

export function raiseMonument(reign: Reign): boolean {
  if (reign.phase !== 'reckoning' || reign.lastResult !== 'win' || reign.monumentThisBattle) return false
  reign.monumentThisBattle = true
  const heard = personById(reign, reign.lastHeardId)
  if (heard) heard.influence += 4
  const envious = reign.people.find((person) => person.alive && person.factionId !== heard?.factionId)
  if (envious && heard) addGrievance(reign, envious.id, heard.id, 5)
  say(
    reign,
    'Monument',
    'reckoning',
    'The victory is spent on a monument. One house is proud, and the other envies the stone.',
    {},
  )
  return true
}

export function negotiate(reign: Reign, choice: TreatyChoice): boolean {
  if (reign.phase !== 'negotiate') return false
  if (choice === 'tribute') {
    reign.eloRelief += 80
    say(reign, 'Treaty', 'reckoning', 'Tribute is taken. The next attacker is a step softer, until the war grows past bargaining.', {})
  } else if (choice === 'hostage') {
    const hostage = [...reign.people]
      .filter((person) => person.alive && !person.exiled && person.office !== 'king')
      .sort((a, b) => a.loyalty - b.loyalty)[0]
    if (!hostage) return false
    hostage.exiled = true
    hostage.returnBattle = reign.battle + 2
    say(reign, 'Exile', 'reckoning', '<name> is given as hostage and will not counsel until they return.', {
      name: labelOf(hostage),
    })
  } else if (bondAvailable(reign)) {
    const keep = reign.factions[0]
    if (!keep) return false
    for (const person of reign.people) person.factionId = keep.id
    for (const pawn of reign.pawns) pawn.factionId = keep.id
    reign.factions = [keep]
    reign.bondStruck = true
    say(reign, 'Bond', 'reckoning', 'The houses are bound into <house>. The cousins\' war, for a while, has one name.', {
      house: keep.name,
    })
  } else {
    return false
  }
  const protector = [...reign.people]
    .filter((person) => person.alive && !person.exiled && person.office !== 'king')
    .sort((a, b) => b.influence - a.influence)[0]
  if (protector) {
    reign.protectorId = protector.id
    protector.influence += 5
    say(reign, 'Protectorate', 'reckoning', '<name> takes the protectorship while the <lord> still lives.', {
      name: labelOf(protector),
    })
  }
  reign.phase = 'settled'
  return true
}

export function advance(reign: Reign): boolean {
  if (reign.phase === 'ended') return false
  if (reign.phase === 'reckoning' && reign.pendingPromotion) return false
  if (reign.phase !== 'reckoning' && reign.phase !== 'settled') return false
  reign.battle += 1
  reign.monumentThisBattle = false
  composeBattle(reign)
  return true
}

function uciOf(from: string, to: string, fen: string): string {
  const chess = new Chess(fen)
  const piece = chess.get(from as Square)
  const promotion = piece?.type === 'p' && to[1] === '8' ? 'q' : ''
  return from + to + promotion
}

function noteHeed(reign: Reign, uci: string) {
  reign.heededIds = []
  let heardElo = -1
  for (const suggestion of reign.suggestions) {
    const person = personById(reign, suggestion.personId)
    if (!person) continue
    if (suggestion.uci === uci) {
      person.ignoredStreak = 0
      person.battlesSinceHeeded = 0
      reign.heededIds.push(person.id)
      if (!suggestion.echo) {
        person.influence += 2
        person.weights[person.bias] = (person.weights[person.bias] ?? 0) + 1
        if (person.elo >= heardElo) {
          heardElo = person.elo
          reign.lastHeardId = person.id
        }
      }
    } else {
      person.ignoredStreak = Math.min(6, person.ignoredStreak + 1)
    }
  }
}

function noteCapture(reign: Reign, id: string | undefined) {
  if (!id) return
  const person = personById(reign, id)
  if (person) {
    reign.capturedMajorIds.push(person.id)
    return
  }
  const pawn = reign.pawns.find((entry) => entry.id === id)
  if (!pawn) return
  pawn.noticed = true
  const note = `fell in battle ${reign.battle}`
  if (!pawn.distinguished.includes(note)) pawn.distinguished.push(note)
}

function applyUci(reign: Reign, uci: string): 'continue' | 'over' | 'illegal' {
  const chess = new Chess(reign.fen)
  const from = uci.slice(0, 2)
  const to = uci.slice(2, 4)
  const promotion = uci.length > 4 ? uci[4] : undefined
  const moverId = reign.occupants[from]
  const victimId = reign.occupants[to]
  let moved: ReturnType<Chess['move']> | null = null
  try {
    moved = chess.move({ from, to, promotion })
  } catch {
    moved = null
  }
  if (!moved) return 'illegal'
  if (moverId) delete reign.occupants[from]
  if (victimId) {
    noteCapture(reign, victimId)
    delete reign.occupants[to]
  }
  if (moverId) reign.occupants[to] = moverId
  if (moved.promotion && moverId) {
    const pawn = reign.pawns.find((entry) => entry.id === moverId)
    if (pawn) {
      pawn.promotedOnBoard = true
      pawn.noticed = true
      if (!pawn.distinguished.includes('promoted on the board')) {
        pawn.distinguished.push('promoted on the board')
      }
    }
  }
  if (moved.captured && moved.color === 'w') reign.treatyTaken += 1
  if (moved.captured && moved.color === 'b') reign.treatyLost += 1
  reign.fen = chess.fen()
  if (chess.isCheckmate()) {
    finishBattle(reign, moved.color === 'w' ? 'win' : 'checkmate')
    return 'over'
  }
  if (chess.isGameOver()) {
    finishBattle(reign, 'draw')
    return 'over'
  }
  return 'continue'
}

export function playWhite(reign: Reign, from: string, to: string): 'continue' | 'over' | 'illegal' {
  if (reign.phase !== 'play') return 'illegal'
  const chess = new Chess(reign.fen)
  if (chess.turn() !== 'w') return 'illegal'
  const uci = uciOf(from, to, reign.fen)
  const trial = new Chess(reign.fen)
  let legal: ReturnType<Chess['move']> | null = null
  try {
    legal = trial.move({
      from,
      to,
      promotion: uci.length > 4 ? uci[4] : undefined,
    })
  } catch {
    legal = null
  }
  if (!legal) return 'illegal'
  noteHeed(reign, uci)
  const outcome = applyUci(reign, uci)
  if (outcome === 'illegal') return 'illegal'
  spendHints(reign, uci)
  return outcome
}

function consultBudget(reign: Reign, id: string) {
  return id === reign.handId ? 10 : 1
}

function spendHints(reign: Reign, uci: string) {
  for (const [id, hint] of Object.entries(reign.hints)) {
    if (hint !== uci) continue
    const used = reign.consultUses[id] ?? 0
    if (used >= consultBudget(reign, id)) continue
    reign.consultUses[id] = used + 1
    if (reign.consultUses[id] >= consultBudget(reign, id)) {
      if (!reign.spentHints.includes(id)) reign.spentHints.push(id)
    } else {
      delete reign.hints[id]
    }
  }
  if (reign.shownHintId && (!reign.hints[reign.shownHintId] || reign.spentHints.includes(reign.shownHintId))) {
    reign.shownHintId = ''
  }
}

function sanOfUci(fen: string, uci: string): string {
  try {
    const chess = new Chess(fen)
    const moved = chess.move({
      from: uci.slice(0, 2),
      to: uci.slice(2, 4),
      promotion: uci.length > 4 ? uci[4] : undefined,
    })
    return moved?.san ?? uci
  } catch {
    return uci
  }
}

function canPlay(fen: string, uci: string) {
  try {
    const chess = new Chess(fen)
    chess.move({
      from: uci.slice(0, 2),
      to: uci.slice(2, 4),
      promotion: uci.length > 4 ? uci[4] : undefined,
    })
    return true
  } catch {
    return false
  }
}

/** One engine move for this officer, locked for the rest of the battle. */
export function consult(reign: Reign, personId: string): boolean {
  if (reign.phase !== 'play') return false
  if ((reign.consultUses[personId] ?? 0) >= consultBudget(reign, personId)) return false
  if (reign.spentHints.includes(personId)) return false
  const person = personById(reign, personId)
  if (!person || !person.alive || person.exiled || person.id === reign.sentAbroadId) return false
  if (!reign.hints[personId]) {
    const move = reign.lastLines.find((line) => line.move.length >= 4 && canPlay(reign.fen, line.move))?.move ?? ''
    if (!move) return false
    reign.hints[personId] = move
    reign.suggestions = Object.entries(reign.hints).map(([id, uci]) => ({
      personId: id,
      uci,
      san: sanOfUci(reign.fen, uci),
      note: 'counsel',
      echo: false,
    }))
  }
  reign.shownHintId = personId
  return true
}

/** Hide the hint. The offered move stays theirs if the player still plays it. */
export function dismissHint(reign: Reign) {
  reign.shownHintId = ''
}

export function playUci(reign: Reign, uci: string): 'continue' | 'over' | 'illegal' {
  if (reign.phase !== 'play') return 'illegal'
  return applyUci(reign, uci)
}

export function absorbLines(reign: Reign, lines: Reign['lastLines']) {
  reign.lastLines = lines
  reign.suggestions = suggest(reign)
}

function orderVerb(speech: string): string {
  const text = speech.toLowerCase()
  if (/\b(break|forswear)\b/.test(text) && /\b(oath|peace|sworn)\b/.test(text)) return 'break-oath'
  if (/\b(private counsel|speak freely|counsel apart)\b/.test(text)) return 'counsel'
  if (/\babroad\b/.test(text) || /\bembassy\b/.test(text)) return 'abroad'
  if (/\b(recall|bring back)\b/.test(text)) return 'recall'
  if (/\b(exile|banish)\b/.test(text)) return 'exile'
  if (/\bheir\b/.test(text)) return 'heir'
  if (/\bnotice\b/.test(text)) return 'notice'
  if (/\b(favor|favour|prefer)\b/.test(text) || /\bhonou?r\b/.test(text)) return 'favor'
  if (/\b(snub|slight)\b/.test(text)) return 'snub'
  if (/\b(accuse|denounce)\b/.test(text)) return 'accuse'
  if (/\b(swear|reconcile)\b/.test(text)) return 'swear'
  return ''
}

function mentionedPeople(reign: Reign, speech: string): Person[] {
  const hay = speech.toLowerCase()
  const hits: { person: Person; weight: number }[] = []
  for (const person of reign.people) {
    const name = labelOf(person).toLowerCase()
    const office = officeTitle(person.office).toLowerCase()
    if (name.length > 2 && hay.includes(name)) hits.push({ person, weight: name.length + 20 })
    else if (hay.includes(office)) hits.push({ person, weight: office.length })
  }
  if (hits.length > 0) {
    const best = Math.max(...hits.map((hit) => hit.weight))
    return hits.filter((hit) => hit.weight === best).map((hit) => hit.person)
  }
  return reign.people.filter((person) => {
    const short = officeTitle(person.office).toLowerCase().split(' ').pop() ?? ''
    return short.length > 3 && new RegExp(`\\b${short}\\b`).test(hay)
  })
}

function mentionedPawns(reign: Reign, speech: string): Pawn[] {
  const hay = speech.toLowerCase()
  const named = reign.pawns.filter((pawn) => hay.includes(labelOf(pawn).toLowerCase()))
  if (named.length > 0) return named
  return reign.pawns.filter((pawn) => {
    const file = pawn.file.toLowerCase()
    return new RegExp(`\\b${file}\\s*-?\\s*file\\b|\\bfile\\s*${file}\\b|\\b${file}\\s*pawn\\b|\\bpawn\\s*${file}\\b`).test(hay)
  })
}

function payStanding(reign: Reign, cost: number): boolean {
  if (reign.standing < cost) return false
  reign.standing -= cost
  return true
}

/**
 * The Hand carries one order out of the sovereign's speech.
 * Talk with no order changes nothing. An order changes the court, never the board.
 */
export function commandFromSpeech(reign: Reign, speech: string): { applied: boolean; text: string } {
  const hand = personById(reign, reign.handId)
  if (!hand || reign.phase === 'play' || reign.phase === 'ended') return { applied: false, text: '' }
  const verb = orderVerb(speech)
  if (!verb) return { applied: false, text: '' }
  if (reign.commandsLeft <= 0) {
    const text = `${labelOf(hand)} has already carried three orders. Further words stay talk.`
    say(reign, 'HandRefused', 'discourse', text, {})
    return { applied: false, text }
  }
  const people = mentionedPeople(reign, speech)
  const person = people.length === 1 ? people[0] : undefined
  const pawns = mentionedPawns(reign, speech)
  const pawn = pawns.length === 1 ? pawns[0] : undefined
  const fen = reign.fen
  const lives = reign.people.map((entry) => entry.lives)

  const refuse = (text: string) => {
    say(reign, 'HandRefused', 'discourse', text, {})
    return { applied: false, text }
  }
  const accept = (text: string) => {
    reign.commandsLeft -= 1
    say(reign, 'HandOrder', 'discourse', text, {})
    if (reign.fen !== fen || reign.people.some((entry, index) => entry.lives !== lives[index])) {
      reign.fen = fen
      reign.people.forEach((entry, index) => {
        entry.lives = lives[index] ?? entry.lives
      })
    }
    return { applied: true, text }
  }

  if (people.length > 1 || pawns.length > 1) {
    return refuse(`${labelOf(hand)} heard more than one name and carries nothing.`)
  }

  if (verb === 'swear') {
    if (!reign.feud) return refuse(`${labelOf(hand)} finds no feud to swear down.`)
    if (reign.oath) return refuse(`${labelOf(hand)} finds the oath already written.`)
    const a = personById(reign, reign.feud.a)
    const b = personById(reign, reign.feud.b)
    if (!a || !b) return refuse(`${labelOf(hand)} cannot find both parties.`)
    reign.oath = { a: a.id, b: b.id }
    a.grievance[b.id] = Math.max(0, (a.grievance[b.id] ?? 0) - 6)
    b.grievance[a.id] = Math.max(0, (b.grievance[a.id] ?? 0) - 6)
    return accept(`${labelOf(hand)}, the Hand, has them swear. ${labelOf(a)} and ${labelOf(b)} are bound in the chronicle.`)
  }

  if (verb === 'break-oath') {
    if (!reign.oath) return refuse(`${labelOf(hand)} finds no oath to break.`)
    if (!payStanding(reign, 4)) return refuse(`Standing is too thin for ${labelOf(hand)} to break an oath.`)
    const a = personById(reign, reign.oath.a)
    const b = personById(reign, reign.oath.b)
    if (a && b) {
      addGrievance(reign, a.id, b.id, 4)
      addGrievance(reign, b.id, a.id, 4)
    }
    reign.oath = null
    return accept(`${labelOf(hand)}, the Hand, breaks the recorded oath. The <council> will call it betrayal.`)
  }

  if (verb === 'counsel') {
    const target = person ?? hand
    if (!target.alive || target.exiled) return refuse(`${labelOf(hand)} cannot give a private hearing to the absent.`)
    if (!payStanding(reign, 8)) return refuse(`Standing is too thin for private counsel.`)
    if (!reign.privateCounsel.includes(target.id)) reign.privateCounsel.push(target.id)
    absorbLines(reign, reign.lastLines)
    return accept(
      `${labelOf(hand)}, the Hand, orders ${labelOf(target)} to speak freely, apart from the louder voice.`,
    )
  }

  if (verb === 'snub' || verb === 'accuse' || verb === 'favor' || verb === 'exile' || verb === 'recall' || verb === 'abroad') {
    if (!person) return refuse(`${labelOf(hand)} does not know whom the order names.`)
    if (!person.alive) return refuse(`${labelOf(person)} is already dead. The Hand cannot order a corpse.`)
  }

  if (verb === 'snub' && person) {
    person.loyalty = Math.max(0, person.loyalty - 6)
    const other = person.id === hand.id ? rivalId(person) : hand.id
    if (other) addGrievance(reign, person.id, other, 5)
    return accept(`${labelOf(hand)}, the Hand, snubs ${labelOf(person)}. Loyalty thins.`)
  }

  if (verb === 'accuse' && person) {
    const other = person.id === hand.id ? rivalId(hand) || '' : hand.id
    if (other) addGrievance(reign, hand.id, person.id === hand.id ? other : person.id, 8)
    const accused = person.id === hand.id ? personById(reign, other) : person
    return accept(
      `${labelOf(hand)}, the Hand, accuses ${accused ? labelOf(accused) : 'the court'}. The grievance is written.`,
    )
  }

  if (verb === 'favor' && person) {
    if (!payStanding(reign, 4)) return refuse(`Standing is too thin to favor ${labelOf(person)}.`)
    person.influence += 4
    const jealous = reign.people.find((entry) => entry.alive && entry.factionId !== person.factionId && entry.id !== person.id)
    if (jealous) addGrievance(reign, jealous.id, person.id, 3)
    reviewOvermighty(reign)
    return accept(`${labelOf(hand)}, the Hand, favors ${labelOf(person)}. The other house notices.`)
  }

  if (verb === 'exile' && person) {
    if (person.office === 'king') return refuse(`${labelOf(hand)} cannot exile the sovereign's own office.`)
    if (person.exiled) return refuse(`${labelOf(person)} is already exiled.`)
    if (!payStanding(reign, 6)) return refuse(`Standing is too thin to exile ${labelOf(person)}.`)
    person.exiled = true
    person.returnBattle = reign.battle + 3
    absorbLines(reign, reign.lastLines)
    return accept(
      `${labelOf(hand)}, the Hand, exiles ${labelOf(person)}. They keep their square and lose their voice until battle ${person.returnBattle}.`,
    )
  }

  if (verb === 'recall' && person) {
    if (!person.exiled) return refuse(`${labelOf(person)} is not in exile.`)
    if (!payStanding(reign, 2)) return refuse(`Standing is too thin to recall ${labelOf(person)}.`)
    person.exiled = false
    person.returnBattle = 0
    person.loyalty = Math.max(0, person.loyalty - 4)
    absorbLines(reign, reign.lastLines)
    return accept(`${labelOf(hand)}, the Hand, recalls ${labelOf(person)} from exile. The court does not pretend it was nothing.`)
  }

  if (verb === 'abroad' && person) {
    if (person.office === 'king') return refuse(`${labelOf(hand)} cannot send the sovereign's office abroad.`)
    if (reign.sentAbroadId) return refuse(`Someone is already abroad.`)
    if (person.exiled) return refuse(`${labelOf(person)} is exiled and cannot be sent as an embassy.`)
    if (!payStanding(reign, 6)) return refuse(`Standing is too thin to send ${labelOf(person)} abroad.`)
    reign.sentAbroadId = person.id
    reign.eloRelief += 20
    absorbLines(reign, reign.lastLines)
    return accept(
      `${labelOf(hand)}, the Hand, sends ${labelOf(person)} abroad. They will not counsel, and the next attacker is a step softer.`,
    )
  }

  if (verb === 'notice' || verb === 'heir') {
    if (!pawn) {
      return refuse(
        verb === 'heir'
          ? `${labelOf(hand)} can name an heir only from the pawnship.`
          : `${labelOf(hand)} does not know which pawn to notice.`,
      )
    }
  }

  if (verb === 'notice' && pawn) {
    pawn.noticed = true
    const note = `noticed by the Hand in battle ${reign.battle}`
    if (!pawn.distinguished.includes(note)) pawn.distinguished.push(note)
    return accept(`${labelOf(hand)}, the Hand, notices ${labelOf(pawn)} of the pawnship of the ${pawn.file} file.`)
  }

  if (verb === 'heir' && pawn) {
    if (pawn.heir) return refuse(`${labelOf(pawn)} is already the heir.`)
    if (!payStanding(reign, 6)) return refuse(`Standing is too thin to name an heir.`)
    for (const other of reign.pawns) other.heir = other.id === pawn.id
    pawn.noticed = true
    pawn.bonusLives += 1
    const waiting = [...reign.people]
      .filter((entry) => entry.alive && entry.office !== 'king')
      .sort((a, b) => b.influence - a.influence)[0]
    if (waiting) {
      const king = reign.people.find((entry) => entry.office === 'king')
      if (king) addGrievance(reign, waiting.id, king.id, 3)
    }
    return accept(
      `${labelOf(hand)}, the Hand, names ${labelOf(pawn)} heir from the pawnship of the ${pawn.file} file. ${waiting ? labelOf(waiting) : 'A waiting officer'} is cut off.`,
    )
  }

  return { applied: false, text: '' }
}

export function applyAct(reign: Reign, personId: string, act: FormalAct): string {
  const person = personById(reign, personId)
  if (!person) return ''
  if (act === 'swear' && reign.feud && (person.id === reign.feud.a || person.id === reign.feud.b)) {
    const otherId = person.id === reign.feud.a ? reign.feud.b : reign.feud.a
    const other = personById(reign, otherId)
    reign.oath = { a: reign.feud.a, b: reign.feud.b }
    if (other) {
      person.grievance[other.id] = Math.max(0, (person.grievance[other.id] ?? 0) - 4)
      other.grievance[person.id] = Math.max(0, (other.grievance[person.id] ?? 0) - 4)
    }
    const text = `${labelOf(person)} swears to ${other ? labelOf(other) : 'the rival'}.`
    say(reign, 'DiscourseAct', 'discourse', text, {})
    return text
  }
  if (act === 'snub') {
    person.loyalty = Math.max(0, person.loyalty - 6)
    const target = rivalId(person) || reign.people.find((entry) => entry.id !== person.id)?.id || ''
    if (target) addGrievance(reign, person.id, target, 5)
    const text = `${labelOf(person)} is snubbed, and their loyalty thins.`
    say(reign, 'DiscourseAct', 'discourse', text, {})
    return text
  }
  if (act === 'accuse') {
    const target =
      (reign.feud && person.id === reign.feud.a && reign.feud.b) ||
      (reign.feud && person.id === reign.feud.b && reign.feud.a) ||
      rivalId(person)
    const other = target ? personById(reign, target) : undefined
    if (other) addGrievance(reign, person.id, other.id, 8)
    const text = `${labelOf(person)} accuses ${other ? labelOf(other) : 'the court'}.`
    say(reign, 'DiscourseAct', 'discourse', text, {})
    return text
  }
  if (reign.standing < 8) return `${labelOf(person)} will not speak freely. Standing is too thin.`
  reign.standing -= 8
  if (!reign.privateCounsel.includes(person.id)) reign.privateCounsel.push(person.id)
  absorbLines(reign, reign.lastLines)
  const text = `${labelOf(person)} is ordered to speak freely, apart from the louder voice.`
  say(reign, 'DiscourseAct', 'discourse', text, {})
  return text
}

export function dossier(reign: Reign, personId: string): string {
  const person = personById(reign, personId)
  if (!person) return ''
  const faction = reign.factions.find((entry) => entry.id === person.factionId)
  const home = traditionById(reign.tradition)
  const war = traditionById(reign.attacker.conflict)
  const hand = personById(reign, reign.handId)
  const house = reign.factions[0]?.name ?? 'the court'
  const lines = [
    `The player is ${playerLabel(reign)}, ${home.lord} of ${house}. The player moves the white pieces.`,
    `${labelOf(person)} is ${officeTitle(person.office)}.`,
    person.id === reign.handId
      ? 'They are the Hand. Orders the sovereign speaks to them are already in the chronicle if the chronicle accepted them.'
      : hand
        ? `The Hand of this discourse is ${labelOf(hand)}.`
        : 'No Hand is named.',
    person.fromPawnship
      ? `They were raised from the pawnship of the ${person.pawnFile} file.`
      : 'They are of the founding court.',
    `Lives ${person.lives}. Elo ${person.elo}. Bias ${person.bias}. Mood ${moodLevel(person, reign)}.`,
    `House: ${faction?.name ?? 'none'}. Influence ${person.influence}. Loyalty ${person.loyalty}. Scars ${person.scars}.`,
    `The court's chronicle is ${home.title} (${home.era}): ${home.grammar}`,
    `This war is told as ${war.title} (${war.era}): ${war.grammar}`,
    `The attacker is ${reign.attacker.name} at ${reign.attacker.elo}, for ${reign.attacker.reason}. Stake: ${reign.attacker.stake}.`,
    `Orders the Hand can still carry: ${reign.commandsLeft}.`,
  ]
  const grudges = Object.entries(person.grievance)
    .map(([id, value]) => {
      const other = personById(reign, id)
      return other ? `${labelOf(other)} (${value})` : ''
    })
    .filter(Boolean)
  if (grudges.length > 0) lines.push(`Grievances: ${grudges.join(', ')}.`)
  if (reign.oath && (reign.oath.a === person.id || reign.oath.b === person.id)) {
    lines.push('They are under a recorded oath.')
  }
  if (reign.overmightyId === person.id) lines.push('They are over-mighty in the council.')
  const recent = reign.events.slice(-12).map((event) => event.text)
  lines.push('Chronicle:')
  lines.push(...recent)
  return lines.join('\n')
}

export function renamePlayer(reign: Reign, firstName: string) {
  const trimmed = firstName.trim().slice(0, 40)
  if (!trimmed) return
  reign.playerName = trimmed
}

export function rename(reign: Reign, id: string, name: string) {
  const trimmed = name.trim().slice(0, 40)
  const person = personById(reign, id)
  if (person) person.called = trimmed
  const pawn = reign.pawns.find((entry) => entry.id === id)
  if (pawn) pawn.called = trimmed
}

export function councilEvents(reign: Reign): ChronicleEvent[] {
  return reign.events.filter((event) => event.battle === reign.battle && event.scene === 'council')
}

export function reckoningEvents(reign: Reign): ChronicleEvent[] {
  return reign.events.filter((event) => event.battle === reign.battle && event.scene === 'reckoning')
}
