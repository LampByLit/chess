import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { avatarSvg } from './avatar'
import { renderTemplate } from './form'
import {
  advance,
  attackerElo,
  bondAvailable,
  canResign,
  beginPlay,
  consult,
  createReign,
  dismissHint,
  effectiveElo,
  commandFromSpeech,
  finishBattle,
  nameHand,
  negotiate,
  playWhite,
  chooseCouncil,
  councilOptions,
  counselOf,
  courtTitle,
  promote,
  renamePlayer,
  swearOath,
} from './reign'
import { endangeringMove, suggest } from './suggest'
import { traditionById } from './traditions'
import { START_FEN, playerLabel } from './types'
import { countWords, trimWords } from './words'

describe('chronicle templates', () => {
  it('fills tags from the event fields', () => {
    const text = renderTemplate('<a> declared war for <reason>.', { a: 'Alden', reason: 'blood' }, () => 0)
    expect(text).toBe('Alden declared war for blood.')
  })
})

describe('court', () => {
  it('opens with eight majors, eight pawns, and three resignations', () => {
    const reign = createReign(1)
    expect(reign.people).toHaveLength(8)
    expect(reign.pawns).toHaveLength(8)
    expect(reign.resignationsLeft).toBe(3)
    expect(reign.phase).toBe('council')
    expect(reign.attacker.elo).toBe(2500)
    expect(reign.events.some((event) => event.name === 'WarDeclared' && event.text.includes('2500'))).toBe(true)
    expect(reign.people.every((person) => person.fromPawnship === false)).toBe(true)
    expect(reign.playerName.length).toBeGreaterThan(0)
    const opened = reign.events.find((event) => event.name === 'ReignOpened')
    expect(opened?.text).toContain(reign.playerName)
    expect(opened?.text).toContain('white pieces')
    expect(opened?.text).toContain('Your king')
    renamePlayer(reign, 'Ada')
    expect(reign.playerName).toBe('Ada')
    expect(playerLabel(reign)).toBe('Ada')
    renamePlayer(reign, '   ')
    expect(reign.playerName).toBe('Ada')
  })

  it('climbs to 3000 by the eighth battle', () => {
    expect(attackerElo(1)).toBe(2500)
    expect(attackerElo(8)).toBeGreaterThanOrEqual(3000)
    const reign = createReign(2)
    reign.battle = 8
    expect(effectiveElo(reign)).toBeGreaterThanOrEqual(3000)
  })

  it('fills an empty office from pawnship and keeps a pawn on that file', () => {
    const reign = createReign(3)
    const queen = reign.people.find((person) => person.office === 'queen')
    expect(queen).toBeTruthy()
    if (!queen) return
    queen.lives = 1
    reign.phase = 'play'
    reign.capturedMajorIds = [queen.id]
    expect(finishBattle(reign, 'resign')).toBe(true)
    const next = reign.people.find((person) => person.office === 'queen')
    expect(next?.fromPawnship).toBe(true)
    expect(next?.id).not.toBe(queen.id)
    expect(next?.periods[0]?.name).toContain('pawnship')
    expect(reign.pawns.filter((pawn) => pawn.file === next?.pawnFile)).toHaveLength(1)
    expect(reign.events.some((event) => event.name === 'RaisedFromPawnship' && event.text.includes('pawnship'))).toBe(
      true,
    )
    expect(reign.resignationsLeft).toBe(2)
  })

  it('allows only three resignations', () => {
    const reign = createReign(4)
    for (let i = 0; i < 3; i += 1) {
      reign.phase = 'play'
      expect(finishBattle(reign, 'resign')).toBe(true)
      expect(negotiate(reign, 'tribute')).toBe(true)
      expect(advance(reign)).toBe(true)
    }
    reign.phase = 'play'
    expect(canResign(reign)).toBe(false)
    expect(finishBattle(reign, 'resign')).toBe(false)
    expect(reign.resignationsLeft).toBe(0)
    expect(canResign(reign)).toBe(false)
  })

  it('ends the reign on checkmate', () => {
    const reign = createReign(5)
    reign.phase = 'play'
    expect(finishBattle(reign, 'checkmate')).toBe(true)
    expect(reign.phase).toBe('ended')
    expect(advance(reign)).toBe(false)
  })

  it('swears, promotes, and can bind the houses after a winning exchange', () => {
    const reign = createReign(6)
    expect(reign.feud).toBeTruthy()
    expect(swearOath(reign)).toBe(true)
    expect(reign.oath).toBeTruthy()
    expect(reign.events.some((event) => event.name === 'OathSworn' && event.highlight)).toBe(true)
    expect(reign.councilAct).toBe('swear')
    expect(councilOptions(reign)).toHaveLength(0)
    reign.phase = 'play'
    reign.treatyTaken = 3
    reign.treatyLost = 1
    expect(finishBattle(reign, 'win')).toBe(true)
    const queen = reign.people.find((person) => person.office === 'queen' && person.alive)
    expect(queen).toBeTruthy()
    if (!queen) return
    const before = queen.lives
    expect(promote(reign, queen.id)).toBe(true)
    expect(queen.lives).toBe(before + 1)
    expect(reign.events.some((event) => event.name === 'PoliticalPromotion')).toBe(true)
    expect(bondAvailable(reign)).toBe(true)
  })
})

describe('counsel', () => {
  it('gives a weaker steward a worse band than a stronger one', () => {
    const reign = createReign(7)
    reign.attacker.elo = 3000
    reign.overmightyId = ''
    const stewards = reign.people.filter((person) => person.bias === 'steward')
    expect(stewards.length).toBeGreaterThanOrEqual(2)
    const strong = stewards[0]
    const weak = stewards[1]
    if (!strong || !weak) return
    strong.elo = 2950
    weak.elo = 2500
    for (const person of reign.people) person.grievance = {}
    reign.lastLines = [
      { move: 'e2e4', cp: 40, pv: ['e2e4'] },
      { move: 'd2d4', cp: 30, pv: ['d2d4'] },
      { move: 'c2c4', cp: 10, pv: ['c2c4'] },
      { move: 'a2a3', cp: 1, pv: ['a2a3'] },
    ]
    const suggestions = suggest(reign)
    expect(suggestions.find((item) => item.personId === strong.id)?.uci).toBe('e2e4')
    expect(suggestions.find((item) => item.personId === weak.id)?.uci).not.toBe('e2e4')
  })

  it('lets a furious counselor offer a move that walks a rival into danger', () => {
    const reign = createReign(8)
    const fen = '4k3/8/8/1p6/8/8/8/3QK3 w - - 0 1'
    reign.fen = fen
    reign.overmightyId = ''
    const queen = reign.people.find((person) => person.office === 'queen')
    const furious = reign.people.find((person) => person.office === 'kings-knight')
    expect(queen && furious).toBeTruthy()
    if (!queen || !furious) return
    reign.occupants = { d1: queen.id, e1: reign.people.find((person) => person.office === 'king')?.id ?? '' }
    furious.grievance = { [queen.id]: 24 }
    reign.lastLines = [{ move: 'd1d2', cp: 20, pv: ['d1d2'] }]
    const suggestion = suggest(reign).find((item) => item.personId === furious.id)
    expect(suggestion?.note).toBe('endangers a rival')
    const dest = suggestion?.uci.slice(2, 4) ?? ''
    expect(new Chess(fen).isAttacked(dest as 'a4', 'b')).toBe(true)
    expect(endangeringMove(fen, 'd1')).not.toBe('')
  })

  it('makes weaker voices echo an over-mighty counselor', () => {
    const reign = createReign(9)
    const queen = reign.people.find((person) => person.office === 'queen')
    const knight = reign.people.find((person) => person.office === 'queens-knight')
    expect(queen && knight).toBeTruthy()
    if (!queen || !knight) return
    queen.influence = 90
    knight.influence = 40
    knight.grievance = {}
    reign.overmightyId = queen.id
    reign.lastLines = [{ move: 'e2e4', cp: 20, pv: ['e2e4'] }]
    const echo = suggest(reign).find((item) => item.personId === knight.id)
    expect(echo?.echo).toBe(true)
    expect(echo?.uci).toBe('e2e4')
  })
})

describe('play', () => {
  it('refuses to open a battle until a Hand is named, then asks again next battle', () => {
    const reign = createReign(10)
    expect(beginPlay(reign)).toBe(false)
    expect(reign.phase).toBe('council')
    const king = reign.people.find((person) => person.office === 'king')
    const queen = reign.people.find((person) => person.office === 'queen')
    expect(king && queen).toBeTruthy()
    if (!king || !queen) return
    expect(nameHand(reign, king.id)).toBe(false)
    expect(nameHand(reign, queen.id)).toBe(true)
    expect(reign.handId).toBe(queen.id)
    expect(reign.events.some((event) => event.name === 'HandNamed' && event.highlight)).toBe(true)
    expect(beginPlay(reign)).toBe(true)
    expect(reign.phase).toBe('play')
    expect(reign.discourseHeld).toBe(false)
    expect(playWhite(reign, 'e2', 'e4')).toBe('continue')
    expect(finishBattle(reign, 'draw')).toBe(true)
    expect(advance(reign)).toBe(true)
    expect(reign.phase).toBe('council')
    expect(reign.handNamed).toBe(false)
    expect(reign.handId).toBe('')
    expect(beginPlay(reign)).toBe(false)
  })

  it('lets each officer offer one move, then retires that consult', () => {
    const reign = createReign(11)
    reign.phase = 'play'
    reign.lastLines = [
      { move: 'e2e4', cp: 30, pv: ['e2e4'] },
      { move: 'd2d4', cp: 10, pv: ['d2d4'] },
    ]
    const queen = reign.people.find((person) => person.office === 'queen')
    expect(queen).toBeTruthy()
    if (!queen) return
    expect(consult(reign, queen.id)).toBe(true)
    expect(reign.hints[queen.id]).toBe('e2e4')
    expect(reign.shownHintId).toBe(queen.id)
    dismissHint(reign)
    expect(reign.shownHintId).toBe('')
    expect(reign.hints[queen.id]).toBe('e2e4')
    expect(playWhite(reign, 'e2', 'e4')).toBe('continue')
    expect(reign.spentHints).toContain(queen.id)
    expect(consult(reign, queen.id)).toBe(false)
  })

  it('lets the Hand offer ten consultations', () => {
    const reign = createReign(12)
    reign.phase = 'play'
    reign.lastLines = [{ move: 'e2e4', cp: 30, pv: ['e2e4'] }]
    const queen = reign.people.find((person) => person.office === 'queen')
    expect(queen).toBeTruthy()
    if (!queen) return
    reign.handId = queen.id
    expect(consult(reign, queen.id)).toBe(true)
    reign.consultUses[queen.id] = 9
    expect(playWhite(reign, 'e2', 'e4')).toBe('continue')
    expect(reign.consultUses[queen.id]).toBe(10)
    expect(reign.spentHints).toContain(queen.id)
    expect(consult(reign, queen.id)).toBe(false)
  })

  it('ignores an illegal confirm instead of throwing', () => {
    const reign = createReign(4)
    reign.phase = 'play'
    const fen = reign.fen
    expect(playWhite(reign, 'e2', 'e5')).toBe('illegal')
    expect(reign.fen).toBe(fen)
    reign.lastLines = [
      { move: 'e2e5', cp: 80, pv: ['e2e5'] },
      { move: 'e2e4', cp: 20, pv: ['e2e4'] },
    ]
    const queen = reign.people.find((person) => person.office === 'queen')
    expect(queen).toBeTruthy()
    if (!queen) return
    expect(consult(reign, queen.id)).toBe(true)
    expect(reign.hints[queen.id]).toBe('e2e4')
  })
})

describe('the Hand', () => {
  it('carries a political order before the battle and refuses the same order during it', () => {
    const reign = createReign(21)
    const queen = reign.people.find((person) => person.office === 'queen')
    const knight = reign.people.find((person) => person.office === 'kings-knight')
    expect(queen && knight).toBeTruthy()
    if (!queen || !knight) return
    expect(nameHand(reign, knight.id)).toBe(true)
    reign.commandsLeft = 3
    expect(commandFromSpeech(reign, 'the weather is dull').applied).toBe(false)
    const order = commandFromSpeech(reign, `exile ${queen.name}`)
    expect(order.applied).toBe(true)
    expect(order.text.toLowerCase()).toContain('hand')
    expect(queen.exiled).toBe(true)
    expect(queen.lives).toBe(2)
    expect(reign.fen).toBe(START_FEN)
    expect(reign.commandsLeft).toBe(2)
    queen.exiled = false
    expect(beginPlay(reign)).toBe(true)
    const during = commandFromSpeech(reign, `exile ${queen.name}`)
    expect(during.applied).toBe(false)
    expect(during.text).toBe('')
    expect(queen.exiled).toBe(false)
  })

  it('names an heir before the battle and stops after three orders', () => {
    const reign = createReign(22)
    const pawn = reign.pawns[0]
    const knight = reign.people.find((person) => person.office === 'kings-knight')
    expect(pawn && knight).toBeTruthy()
    if (!pawn || !knight) return
    expect(nameHand(reign, knight.id)).toBe(true)
    reign.commandsLeft = 3
    expect(commandFromSpeech(reign, `name ${pawn.name} heir`).applied).toBe(true)
    expect(pawn.heir).toBe(true)
    expect(reign.events.some((event) => event.text.includes('pawnship'))).toBe(true)
    expect(commandFromSpeech(reign, `notice ${reign.pawns[1]?.name ?? ''}`).applied).toBe(true)
    const other = reign.people.find((person) => person.office === 'queens-bishop')
    expect(other).toBeTruthy()
    if (!other) return
    expect(commandFromSpeech(reign, `favor ${other.name}`).applied).toBe(true)
    expect(reign.commandsLeft).toBe(0)
    const fourth = commandFromSpeech(reign, `snub ${other.name}`)
    expect(fourth.applied).toBe(false)
    expect(fourth.text).toContain('three')
    expect(other.loyalty).toBeGreaterThan(0)
    expect(beginPlay(reign)).toBe(true)
    expect(commandFromSpeech(reign, `snub ${other.name}`).applied).toBe(false)
  })
})

describe('chronicle voices', () => {
  it('keeps a different grammar for different wars', () => {
    expect(traditionById('roses').banner).not.toBe(traditionById('genpei').banner)
    expect(traditionById('mughal').banner).not.toBe(traditionById('byzantine').banner)
    expect(traditionById('borgia').grammar).not.toBe(traditionById('anarchy').grammar)
    const reign = createReign(23)
    const war = reign.events.find((event) => event.name === 'WarDeclared')
    expect(war?.text).toContain(String(reign.attacker.elo))
    expect(reign.tradition.length).toBeGreaterThan(0)
    expect(reign.attacker.conflict.length).toBeGreaterThan(0)
  })
})

describe('standing and titles', () => {
  it('spreads elo and grows it after every battle', () => {
    const elos = [2, 5, 8, 11].flatMap((seed) => createReign(seed).people.map((person) => person.elo))
    expect(Math.max(...elos) - Math.min(...elos)).toBeGreaterThan(400)
    const reign = createReign(4)
    reign.phase = 'play'
    const before = reign.people.map((person) => person.elo)
    expect(finishBattle(reign, 'win')).toBe(true)
    reign.people.forEach((person, index) => {
      if (person.alive) expect(person.elo).toBeGreaterThan(before[index] ?? 0)
    })
  })

  it('trains a named heir once, and lifts their elo', () => {
    const reign = createReign(8)
    const heir = reign.pawns[0]
    expect(heir).toBeTruthy()
    if (!heir) return
    heir.heir = true
    const before = heir.elo
    if (!reign.councilOffered.includes('train')) reign.councilOffered.push('train')
    expect(councilOptions(reign).some((option) => option.id === 'train')).toBe(true)
    expect(chooseCouncil(reign, 'train')).toBe(true)
    expect(heir.elo).toBe(before + 240)
    expect(chooseCouncil(reign, 'notice')).toBe(false)
    expect(reign.events.some((event) => event.name === 'PlayerTrain' && event.highlight)).toBe(true)
  })

  it('makes the title grander after a victory', () => {
    const reign = createReign(3)
    reign.playerName = 'Ada'
    const opening = courtTitle(reign)
    expect(opening).toContain('Ada')
    reign.events.push({ id: 900, name: 'BattleWon', battle: 1, scene: 'reckoning', text: 'won' })
    expect(courtTitle(reign)).not.toBe(opening)
  })

  it('lets an officer read the engine without a language model', () => {
    const reign = createReign(3)
    reign.phase = 'play'
    reign.lastLines = [{ move: 'e2e4', cp: 180, pv: ['e2e4'] }]
    expect(counselOf(reign)).toContain('says')
    expect(counselOf(reign).length).toBeGreaterThan(8)
  })
})

describe('avatars and words', () => {
  it('draws a new face for each reign and each person', () => {
    const spec = { id: 'major-1', name: 'Ada', reignSeed: 1, hue: 20, office: 'king', mood: 'neutral', scars: 0 }
    const first = avatarSvg(spec)
    expect(first.startsWith('<svg')).toBe(true)
    expect(first).toBe(avatarSvg(spec))
    expect(first).not.toBe(avatarSvg({ ...spec, reignSeed: 2 }))
    expect(first).not.toBe(avatarSvg({ ...spec, id: 'major-2', name: 'Bea', office: 'queen' }))
  })

  it('allows one highlighted act before the battle', () => {
    const reign = createReign(8)
    expect(councilOptions(reign).length).toBeGreaterThan(1)
    const offered = councilOptions(reign)[0]
    expect(offered).toBeTruthy()
    if (!offered) return
    expect(chooseCouncil(reign, offered.id)).toBe(true)
    expect(reign.councilAct).toBe(offered.id)
    const second = councilOptions(reign)[0]
    if (second) expect(chooseCouncil(reign, second.id)).toBe(false)
    expect(swearOath(reign)).toBe(false)
    const act = [...reign.events].reverse().find((event) => event.highlight)
    expect(act?.text.length).toBeGreaterThan(4)
  })

  it('draws a different political menu for each reign and each battle', () => {
    const first = createReign(41).councilOffered
    const second = createReign(42).councilOffered
    expect(first.length).toBeGreaterThanOrEqual(5)
    expect(second.length).toBeGreaterThanOrEqual(5)
    expect(first).not.toEqual(second)
    const reign = createReign(43)
    const before = [...reign.councilOffered]
    reign.phase = 'play'
    finishBattle(reign, 'draw')
    advance(reign)
    expect(reign.councilOffered).not.toEqual(before)
  })

  it('counts and trims model words', () => {
    expect(countWords('  one   two three ')).toBe(3)
    expect(trimWords('one two three four', 2)).toBe('one two')
    expect(countWords(trimWords('a b c', 10))).toBe(3)
  })
})
