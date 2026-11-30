import { Chess, type Square } from 'chess.js'
import { useEffect, useRef, useState } from 'react'
import { analyze, ApiError, enemyReply, speak } from './api'
import {
  absorbLines,
  advance,
  attackerElo,
  beginPlay,
  bondAvailable,
  canResign,
  commandFromSpeech,
  consult,
  councilEvents,
  dismissHint,
  createReign,
  dossier,
  effectiveElo,
  finishBattle,
  negotiate,
  openDiscourse,
  playUci,
  playWhite,
  promote,
  raiseMonument,
  reckoningEvents,
  renamePlayer,
  chooseCouncil,
  councilOptions,
  counselOf,
  courtTitle,
} from './sim/reign'
import { clearReign, loadReign, saveReign } from './sim/save'
import { moodLevel } from './sim/mood'
import { traditionById } from './sim/traditions'
import type { Reign } from './sim/types'
import { OFFICES, labelOf, officeTitle } from './sim/types'
import { Board } from './ui/Board'
import { FlatBoard } from './ui/FlatBoard'
import { Portrait } from './ui/Portrait'

type ChatLine = { role: 'user' | 'assistant' | 'chronicle'; content: string }
type CourtSort = 'rank' | 'elo' | 'influence' | 'lives' | 'mood' | 'name'

const MOOD_ORDER = ['furious', 'angry', 'upset', 'neutral', 'happy']

function freshReign(): Reign {
  return createReign(Date.now() % 1_000_000_000)
}

export default function App() {
  const reignRef = useRef<Reign | null>(null)
  const replyToken = useRef(0)
  const [reign, setReign] = useState<Reign | null>(() => loadReign())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [engine, setEngine] = useState('checking')
  const [selected, setSelected] = useState('')
  const [pendingFen, setPendingFen] = useState('')
  const [draft, setDraft] = useState('')
  const [chat, setChat] = useState<ChatLine[]>([])
  const [words, setWords] = useState(0)
  const [closed, setClosed] = useState(false)
  const [sortBy, setSortBy] = useState<CourtSort>('rank')
  const [view, setView] = useState<'flat' | 'solid'>('flat')

  useEffect(() => {
    reignRef.current = reign
  }, [reign])

  useEffect(() => {
    const current = reignRef.current
    const id = current && selected ? (current.occupants[selected] ?? '') : ''
    if (!id) return
    document.getElementById(`court-${id}`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [selected])

  useEffect(() => {
    let stop = false
    async function watchEngine() {
      for (let attempt = 0; attempt < 40 && !stop; attempt += 1) {
        try {
          const response = await fetch('/api/health')
          const data = (await response.json()) as { engine?: boolean }
          if (!response.ok) {
            setEngine('missing')
            return
          }
          if (data.engine) {
            setEngine('ready')
            return
          }
          setEngine('starting')
        } catch {
          setEngine('missing')
          return
        }
        await new Promise((resolve) => setTimeout(resolve, 1500))
      }
    }
    void watchEngine()
    return () => {
      stop = true
    }
  }, [])

  function commit(next: Reign) {
    reignRef.current = next
    setReign(next)
    saveReign(next)
  }

  function update(change: (current: Reign) => void): Reign | null {
    const current = reignRef.current
    if (!current) return null
    const next = structuredClone(current)
    change(next)
    commit(next)
    return next
  }

  function startNew() {
    clearReign()
    setChat([])
    setWords(0)
    setClosed(false)
    setSelected('')
    setError('')
    commit(freshReign())
  }

  async function openBattle() {
    const next = update((current) => beginPlay(current))
    if (!next) return
    setBusy(true)
    setError('')
    try {
      const result = await analyze(next.fen)
      update((current) => absorbLines(current, result.lines))
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Stockfish did not counsel.')
    } finally {
      setBusy(false)
    }
  }

  async function askEnemy(snapshot: Reign) {
    const token = replyToken.current + 1
    replyToken.current = token
    setBusy(true)
    setError('')
    setPendingFen('')
    try {
      const reply = await enemyReply(snapshot.fen, effectiveElo(snapshot))
      if (replyToken.current !== token) return
      update((current) => {
        if (current.fen !== snapshot.fen || current.phase !== 'play') return
        if (reply.move) playUci(current, reply.move)
        absorbLines(current, reply.lines)
      })
    } catch (caught) {
      if (replyToken.current !== token) return
      setPendingFen(snapshot.fen)
      setError(caught instanceof ApiError ? caught.message : 'The enemy did not answer.')
    } finally {
      if (replyToken.current === token) setBusy(false)
    }
  }

  function resign() {
    replyToken.current += 1
    setBusy(false)
    setPendingFen('')
    setError('')
    setSelected('')
    update((current) => {
      finishBattle(current, 'resign')
    })
  }

  function onSquare(square: string) {
    const current = reignRef.current
    if (!current || busy || current.phase !== 'play') return
    const chess = new Chess(current.fen)
    const legal =
      selected.length === 2 &&
      chess.moves({ square: selected as Square, verbose: true }).some((move) => move.to === square)
    if (legal) {
      const from = selected
      setSelected('')
      const before = current.fen
      const next = update((game) => {
        playWhite(game, from, square)
      })
      if (next && next.phase === 'play' && next.fen !== before) void askEnemy(next)
      return
    }
    const piece = chess.get(square as Square)
    setSelected(piece?.color === 'w' ? square : '')
  }

  function heed(uci: string) {
    const current = reignRef.current
    if (!current || busy || current.phase !== 'play' || uci.length < 4) return
    const before = current.fen
    const next = update((game) => {
      playWhite(game, uci.slice(0, 2), uci.slice(2, 4))
    })
    setSelected('')
    if (next && next.phase === 'play' && next.fen !== before) void askEnemy(next)
  }

  async function sendSpeech() {
    const speech = draft.trim()
    const current = reignRef.current
    if (!speech || !current?.handId) return
    setDraft('')
    let actLine = ''
    update((game) => {
      actLine = commandFromSpeech(game, speech).text
    })
    const spoken = chat.filter(
      (line): line is { role: 'user' | 'assistant'; content: string } => line.role === 'user' || line.role === 'assistant',
    )
    const history = [...spoken, { role: 'user' as const, content: speech }]
    const nextChat: ChatLine[] = [...chat, { role: 'user', content: speech }]
    if (actLine) nextChat.push({ role: 'chronicle', content: actLine })
    setChat(nextChat)
    if (closed || history.length > 8 || words >= 512) return
    const latest = reignRef.current
    const hand = latest?.people.find((person) => person.id === latest.handId)
    if (!latest || !hand) return
    setBusy(true)
    try {
      const result = await speak({
        dossier: dossier(latest, hand.id),
        person: labelOf(hand),
        messages: history.slice(0, 8),
        wordsUsed: words,
        actLine,
      })
      setWords(result.words)
      setClosed(result.closed)
      if (result.reply) {
        setChat((lines) => [...lines, { role: 'assistant', content: result.reply }])
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'The Hand did not speak.')
    } finally {
      setBusy(false)
    }
  }

  if (!reign) {
    return (
      <main className="gate">
        <p className="eyebrow">
          <img src="/chess-board.png" alt="" width="28" height="28" />
          Court Chess Reign
        </p>
        <h1>A court that keeps its own chronicle.</h1>
        <button type="button" onClick={startNew}>
          Open a reign
        </button>
      </main>
    )
  }

  const home = traditionById(reign.tradition)
  const war = traditionById(reign.attacker.conflict || reign.tradition)
  const hand = reign.people.find((person) => person.id === reign.handId)
  const acts = councilOptions(reign)
  const king = reign.people.find((person) => person.office === 'king') ?? reign.people[0]
  const chosenId = selected ? (reign.occupants[selected] ?? '') : ''
  const court = orderedCourt(reign, sortBy)
  const queenside = court.filter((person) => person.office === 'queen' || person.office.startsWith('queens-'))
  const kingside = court.filter((person) => person.office === 'king' || person.office.startsWith('kings-'))

  const game = reign

  function tile(person: (typeof court)[number]) {
    const classes = ['card']
    if (person.id === game.handId) classes.push('hand')
    if (person.id === chosenId) classes.push('chosen')
    return (
      <article id={`court-${person.id}`} key={person.id} className={classes.join(' ')}>
        <Portrait
          spec={{
            id: person.id,
            name: person.name,
            reignSeed: game.seed,
            hue: game.factions.find((house) => house.id === person.factionId)?.hue ?? 20,
            office: person.office,
            mood: moodLevel(person, game),
            scars: person.scars,
          }}
        />
        <div>
          <strong>{labelOf(person)}</strong>
          <p>
            {officeTitle(person.office)} · {person.elo} · {person.lives} lives · {moodLevel(person, game)}
            {person.fromPawnship ? ' · from pawnship' : ''}
            {person.exiled ? ' · exiled' : ''}
            {person.office === 'king' ? ' · your king' : ''}
            {person.id === game.handId ? ' · the Hand' : ''}
          </p>
          {game.phase === 'play' &&
          person.alive &&
          !person.exiled &&
          person.id !== game.sentAbroadId &&
          (game.consultUses[person.id] ?? 0) < (person.id === game.handId ? 10 : 1) ? (
            game.shownHintId === person.id && shownHint ? (
              <>
                <button type="button" className="primary" disabled={busy} onClick={() => heed(shownHint)}>
                  Confirm
                </button>
                <button type="button" onClick={() => update((current) => dismissHint(current))}>
                  Cancel
                </button>
              </>
            ) : (
              <button type="button" onClick={() => update((current) => void consult(current, person.id))}>
                {person.id === game.handId ? `Consult (${10 - (game.consultUses[person.id] ?? 0)})` : 'Consult'}
              </button>
            )
          ) : null}
        </div>
      </article>
    )
  }
  const shownHint = reign.shownHintId ? (reign.hints[reign.shownHintId] ?? '') : ''
  const marks = shownHint.length >= 4 ? [shownHint.slice(0, 2), shownHint.slice(2, 4)] : []

  const hue = reign.accent
  return (
    <div
      className="shell"
      style={{
        ['--accent' as string]: `hsl(${hue} 88% 46%)`,
        ['--accent-ink' as string]: `hsl(${hue} 75% 26%)`,
        ['--accent-wash' as string]: `hsl(${hue} 90% 93%)`,
      }}
    >
      <header className="top">
        <div>
          <p className="eyebrow">
            <img src="/chess-board.png" alt="" width="28" height="28" />
            {home.title}
          </p>
          <h1>{courtTitle(reign)}</h1>
          <p className="lede">
            You play White. {king ? labelOf(king) : 'The king'} is your king. {reign.attacker.name || 'An enemy'} plays Black.
          </p>
          <label className="player-name">
            First name
            <input
              key={`${reign.seed}:${reign.playerName}`}
              defaultValue={reign.playerName}
              maxLength={40}
              onBlur={(event) => {
                const next = event.target.value.trim()
                if (!next) {
                  event.target.value = reign.playerName
                  return
                }
                update((current) => renamePlayer(current, next))
              }}
            />
          </label>
        </div>
        <div className="meters">
          <span className="chip">Battle {reign.battle}</span>
          <span className="chip">{attackerElo(reign.battle)} Elo</span>
          <span className="chip">Standing {reign.standing}</span>
          <span className="chip">Morale {reign.morale}</span>
          <span className="chip">Resignations {reign.resignationsLeft}</span>
          <span className="chip">Engine {engine}</span>
        </div>
      </header>

      {error ? <p className="error">{error}</p> : null}
      {pendingFen ? (
        <button type="button" disabled={busy} onClick={() => void askEnemy(reign)}>
          Ask the enemy again
        </button>
      ) : null}

      <div className="layout">
        <aside className="court court-left">
          <div className="court-head">
            <h2>Queenside</h2>
            <label>
              Sort
              <select value={sortBy} onChange={(event) => setSortBy(event.target.value as CourtSort)}>
                <option value="rank">Rank</option>
                <option value="elo">Elo</option>
                <option value="influence">Influence</option>
                <option value="lives">Lives</option>
                <option value="mood">Mood</option>
                <option value="name">Name</option>
              </select>
            </label>
          </div>
          {queenside.map((person) => tile(person))}
        </aside>
        <section className="stage">
          <section className="step">
            {reign.phase === 'council' ? (
              <>
                <h2>Before the battle</h2>
                <p>
                  {war.title}. {reign.attacker.name || 'An enemy'} comes for {reign.attacker.stake}.
                </p>
                <p className="hint">Choose one act. It is marked in the chronicle, and the others wait until the next battle.</p>
                {reign.councilAct ? (
                  <p className="hint">That is your act for this battle.</p>
                ) : (
                  <ul className="choices">
                    {acts.map((option) => (
                      <li key={option.id}>
                        <button type="button" className="tonal" onClick={() => update((current) => void chooseCouncil(current, option.id))}>
                          {option.label}
                        </button>
                        <span className="hint">{option.detail}</span>
                      </li>
                    ))}
                  </ul>
                )}
                <div className="actions">
                  <button type="button" className="primary" disabled={busy} onClick={() => void openBattle()}>
                    Open the battle
                  </button>
                </div>
              </>
            ) : null}
            {reign.phase === 'play' ? (
              <>
                <h2>Your move</h2>
                {counselOf(reign) ? <p className="hint">{counselOf(reign)}</p> : null}
                <div className="actions">
                  {reign.discourseHeld ? (
                    <button
                      type="button"
                      className="tonal"
                      onClick={() => {
                        setChat([])
                        setWords(0)
                        setClosed(false)
                        setDraft('')
                        update((current) => void openDiscourse(current))
                      }}
                    >
                      Discourse
                    </button>
                  ) : null}
                  <button type="button" disabled={!canResign(reign)} onClick={resign}>
                    Resign ({reign.resignationsLeft} left)
                  </button>
                </div>
              </>
            ) : null}
            {reign.phase === 'negotiate' ? (
              <>
                <h2>You resigned</h2>
                <p className="hint">Choose the terms. The reign continues.</p>
                <div className="actions">
                  <button type="button" className="tonal" onClick={() => update((current) => void negotiate(current, 'tribute'))}>
                    Tribute
                  </button>
                  <button type="button" className="tonal" onClick={() => update((current) => void negotiate(current, 'hostage'))}>
                    Hostage
                  </button>
                  <button
                    type="button"
                    className="tonal"
                    disabled={!bondAvailable(reign)}
                    onClick={() => update((current) => void negotiate(current, 'bond'))}
                  >
                    Bond the houses
                  </button>
                </div>
              </>
            ) : null}
            {reign.phase === 'reckoning' && reign.pendingPromotion ? (
              <>
                <h2>Name who rises</h2>
                <p className="hint">A win requires a promotion before the next battle.</p>
              </>
            ) : null}
            {reign.phase === 'reckoning' && !reign.pendingPromotion ? (
              <>
                <h2>After the battle</h2>
                <div className="actions">
                  {reign.lastResult === 'win' ? (
                    <button
                      type="button"
                      className="tonal"
                      disabled={reign.monumentThisBattle}
                      onClick={() => update((current) => void raiseMonument(current))}
                    >
                      Raise a monument
                    </button>
                  ) : null}
                  <button type="button" className="primary" onClick={() => update((current) => void advance(current))}>
                    Next battle
                  </button>
                </div>
              </>
            ) : null}
            {reign.phase === 'settled' ? (
              <>
                <h2>Terms are set</h2>
                <div className="actions">
                  <button type="button" className="primary" onClick={() => update((current) => void advance(current))}>
                    Next battle
                  </button>
                </div>
              </>
            ) : null}
            {reign.phase === 'ended' ? (
              <>
                <h2>The reign is over</h2>
                <p>{reign.endReason}</p>
              </>
            ) : null}
          </section>
          {reign.phase === 'play' || reign.phase === 'reckoning' || reign.phase === 'negotiate' || reign.phase === 'settled' ? (
            <div className="board-slot">
              <button type="button" className="board-mode" onClick={() => setView((current) => (current === 'flat' ? 'solid' : 'flat'))}>
                {view === 'flat' ? '3D' : 'Basic'}
              </button>
              {view === 'flat' ? (
                <FlatBoard fen={reign.fen} selected={selected} marks={marks} disabled={busy || reign.phase !== 'play'} onSquare={onSquare} />
              ) : (
                <Board fen={reign.fen} selected={selected} marks={marks} disabled={busy || reign.phase !== 'play'} onSquare={onSquare} />
              )}
            </div>
          ) : null}
          {reign.phase === 'play' ? (
            <Chronicle
              title="Orders and the war"
              events={reign.events.filter(
                (event) => event.battle === reign.battle && (event.scene === 'council' || event.scene === 'discourse'),
              )}
            />
          ) : null}
          {reign.phase === 'council' ? <Chronicle title="Before the battle" events={councilEvents(reign)} /> : null}
          {reign.phase === 'reckoning' || reign.phase === 'settled' || reign.phase === 'negotiate' ? (
            <Chronicle title="After the battle" events={reckoningEvents(reign)} />
          ) : null}
          {reign.phase === 'ended' ? <Chronicle title="The reign" events={reign.events} /> : null}
          {reign.phase === 'reckoning' && reign.pendingPromotion ? (
            <Promotion reign={reign} onChoose={(id) => update((current) => void promote(current, id))} />
          ) : null}
          {hand && reign.phase === 'play' ? (
            <Discourse
              name={labelOf(hand)}
              left={reign.commandsLeft}
              draft={draft}
              chat={chat}
              words={words}
              closed={closed}
              busy={busy}
              onDraft={setDraft}
              onSend={() => void sendSpeech()}
              onInsert={(phrase) => setDraft((value) => (value ? `${value} ${phrase}` : phrase))}
            />
          ) : null}
        </section>

        <aside className="court court-right">
          <div className="court-head">
            <h2>Kingside</h2>
          </div>
          {kingside.map((person) => tile(person))}
        </aside>
      </div>
      <p className="credit">
        <span>
          Portraits by Lisa Wischofsky. Chess board icon from{' '}
          <a href="https://www.flaticon.com/free-icon/chess-board_8246334">Flaticon</a>.
        </span>
        <button type="button" onClick={startNew}>
          New reign
        </button>
      </p>
    </div>
  )
}

function orderedCourt(reign: Reign, sortBy: CourtSort) {
  return [...reign.people].sort((a, b) => {
    const name = labelOf(a).localeCompare(labelOf(b))
    if (sortBy === 'elo') return b.elo - a.elo || name
    if (sortBy === 'influence') return b.influence - a.influence || name
    if (sortBy === 'lives') return b.lives - a.lives || b.elo - a.elo || name
    if (sortBy === 'name') return name
    if (sortBy === 'mood') {
      return MOOD_ORDER.indexOf(moodLevel(a, reign)) - MOOD_ORDER.indexOf(moodLevel(b, reign)) || name
    }
    const rankA = OFFICES.findIndex((office) => office.office === a.office)
    const rankB = OFFICES.findIndex((office) => office.office === b.office)
    return rankA - rankB
  })
}

function Chronicle({ title, events }: { title: string; events: { id: number; text: string; highlight?: boolean }[] }) {
  return (
    <section className="chronicle">
      <h2>{title}</h2>
      {events.map((event) => (
        <p key={event.id} className={event.highlight ? 'act' : undefined}>
          {event.text}
        </p>
      ))}
    </section>
  )
}

function Promotion({ reign, onChoose }: { reign: Reign; onChoose: (id: string) => void }) {
  const majors = reign.people.filter((person) => person.alive && !person.exiled)
  return (
    <section className="chronicle">
      <h2>Name the one who rises</h2>
      <div className="actions">
        {majors.map((person) => (
          <button key={person.id} type="button" onClick={() => onChoose(person.id)}>
            {labelOf(person)} · life
          </button>
        ))}
        {reign.pawns.map((pawn) => (
          <button key={pawn.id} type="button" onClick={() => onChoose(pawn.id)}>
            {labelOf(pawn)} · heir of the {pawn.file} file
          </button>
        ))}
      </div>
    </section>
  )
}

function Discourse({
  name,
  left,
  draft,
  chat,
  words,
  closed,
  busy,
  onDraft,
  onSend,
  onInsert,
}: {
  name: string
  left: number
  draft: string
  chat: ChatLine[]
  words: number
  closed: boolean
  busy: boolean
  onDraft: (value: string) => void
  onSend: () => void
  onInsert: (phrase: string) => void
}) {
  const orders = ['swear the feud', 'break the oath', 'private counsel', 'exile ', 'recall ', 'favor ', 'notice the a file', 'name heir ']
  return (
    <section className="discourse">
      <h2>{name}, the Hand</h2>
      <p>
        {left} orders left. Words {words}/512. An order in this talk changes the court. Chess, lives, and the battle do not
        move because the Hand speaks.
      </p>
      <div className="actions">
        {orders.map((phrase) => (
          <button key={phrase} type="button" onClick={() => onInsert(phrase)}>
            {phrase}
          </button>
        ))}
      </div>
      {chat.map((line, index) => (
        <p key={`${line.role}-${index}`} className={line.role}>
          {line.content}
        </p>
      ))}
      <textarea value={draft} onChange={(event) => onDraft(event.target.value)} rows={3} disabled={busy} />
      <button type="button" disabled={busy || draft.trim().length === 0} onClick={onSend}>
        {closed ? 'Send the order' : 'Speak'}
      </button>
    </section>
  )
}
