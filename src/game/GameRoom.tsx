import { useEffect, useState, type FormEvent } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { firebaseReady } from '../firebase'
import { listQuizzes } from '../quiz/library'
import type { Quiz } from '../quiz/model'
import {
  answerDeadline, answerMask, inviteUrl, rankPlayers, roomCodePattern,
  type Answer, type GameState, type LiveGame, type PrivateQuiz, type Profile, type RoomMeta,
} from './game'
import { useConnection, useExpired, usePresence, useRoomValue } from './hooks'
import { ClipPlayer } from './ClipPlayer'
import { clipForPhase } from './clip'
import { createRoom, deleteRoom, joinRoom, roomIdentity, storeAnswer, updateGame, type RoomAction } from './rooms'
import './game.css'

function errorMessage(cause: unknown, fallback: string) {
  return cause instanceof Error && !('code' in cause) && !/permission denied/i.test(cause.message)
    ? cause.message : fallback
}

function RoomPanel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="quiz-workspace game-room">
      <p className="eyebrow">ŽIVÝ HUDOBNÝ KVÍZ</p>
      <h1>{title}</h1>
      {children}
    </section>
  )
}

const firebaseHint = 'Živá hra ešte nie je pripojená k Firebase. Spusti lokálne emulátory alebo nastav projekt podľa návodu.'

export function RoomSetup({ close }: { close: () => void }) {
  return <RoomPanel title="Nová miestnosť">
    <button className="button quiz-secondary" type="button" onClick={close}>Späť na prehľad</button>
    {firebaseReady ? <SetupForm /> : <p className="game-message" role="alert">{firebaseHint}</p>}
  </RoomPanel>
}

function SetupForm() {
  const [quizzes, setQuizzes] = useState<Quiz[]>()
  const [id, setId] = useState('')
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    void listQuizzes().then((items) => {
      if (!active) return
      setQuizzes(items)
      setId(items[0]?.id ?? '')
    }).catch(() => { if (active) setError('Knižnicu kvízov sa nepodarilo načítať.') })
    return () => { active = false }
  }, [])
  const quiz = quizzes?.find((item) => item.id === id)
  return (
    <div className="quiz-panel game-section">
      {error && <p role="alert" className="quiz-error">{error}</p>}
      {quizzes?.length ? (
        <label>Uložený kvíz
          <select value={id} onChange={(event) => setId(event.target.value)}>
            {quizzes.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
          </select>
        </label>
      ) : !error && <p>{quizzes ? 'Najprv vytvor alebo importuj a ulož aspoň jeden kvíz.' : 'Načítavam uložené kvízy…'}</p>}
      {quiz && <CreateRoomForm key={quiz.id} quiz={quiz} />}
    </div>
  )
}

function CreateRoomForm({ quiz }: { quiz: Quiz }) {
  const groups = [...new Set(quiz.questions.map(({ category }) => category ?? ''))]
  const [categories, setCategories] = useState(groups)
  const [speed, setSpeed] = useState(true)
  const [busy, setBusy] = useState(false)
  const [ready, setReady] = useState(false)
  const [error, setError] = useState('')
  const connection = useConnection()
  useEffect(() => {
    let active = true
    void roomIdentity().then(() => { if (active) setReady(true) })
      .catch(() => { if (active) setError('Do Firebase sa nepodarilo prihlásiť. Skontroluj pripojenie a obnov stránku.') })
    return () => { active = false }
  }, [])
  const questions = quiz.questions.filter(({ category }) => categories.includes(category ?? ''))

  async function create(event: FormEvent) {
    event.preventDefault()
    if (busy || !connection.connected || connection.offset === null) return
    setBusy(true)
    setError('')
    try {
      const code = await createRoom(quiz, questions, speed, Date.now() + connection.offset)
      window.location.hash = `host=${code}`
    } catch (cause) {
      setError(errorMessage(cause, 'Miestnosť sa nepodarilo vytvoriť. Skontroluj pripojenie alebo limit projektu Firebase.'))
      setBusy(false)
    }
  }

  return (
    <form className="game-form" onSubmit={(event) => void create(event)}>
      <fieldset className="quiz-question-group" disabled={busy}>
        <legend>Kategórie</legend>
        {groups.map((category) => <label key={category} className="quiz-check">
          <input type="checkbox" checked={categories.includes(category)} onChange={(event) => setCategories(
            event.target.checked ? [...categories, category] : categories.filter((value) => value !== category),
          )} /> {category || 'Bez kategórie'}
        </label>)}
      </fieldset>
      <label className="quiz-check"><input type="checkbox" checked={speed} disabled={busy}
        onChange={(event) => setSpeed(event.target.checked)} /> Povoliť bonus za rýchlosť pre označené otázky</label>
      <p role="status">Otázky: {questions.length} · {connection.connected && ready ? 'Pripojené' : 'Pripájam k Firebase…'}</p>
      {(error || connection.error) && <p role="alert" className="quiz-error">{error || connection.error}</p>}
      <button className="button button-primary" disabled={busy || !ready || !connection.connected || !questions.length}>
        {busy ? 'Vytváram…' : 'Vytvoriť miestnosť'}
      </button>
    </form>
  )
}

export function JoinRoomForm({ initialCode = '' }: { initialCode?: string }) {
  const [code, setCode] = useState(initialCode)
  const [error, setError] = useState('')
  return (
    <form className="game-form" onSubmit={(event) => {
      event.preventDefault()
      const normalized = code.trim().toUpperCase()
      if (!roomCodePattern.test(normalized)) {
        setError('Zadaj platný osemmiestny kód miestnosti.')
        return
      }
      window.location.hash = `join=${normalized}`
    }}>
      <label htmlFor="join-code" className="field-label">KÓD MIESTNOSTI</label>
      <input id="join-code" className="room-input" value={code} autoCapitalize="characters" autoComplete="off"
        spellCheck={false} onChange={(event) => { setCode(event.target.value.toUpperCase()); setError('') }} maxLength={8}
        placeholder="napr. A7K2B9FM" disabled={!firebaseReady} />
      <button className="button button-primary join-button" disabled={!firebaseReady}>Nájsť miestnosť</button>
      {(error || !firebaseReady) && <p role="alert" className="quiz-error">{error || firebaseHint}</p>}
    </form>
  )
}

export function GameRoom({ code, role }: { code: string; role: 'host' | 'join' }) {
  const back = <a href={`#${role}`}>{role === 'host' ? 'Späť na prehľad' : 'Zadať iný kód'}</a>
  if (!firebaseReady) return <RoomPanel title="Živá hra nie je nastavená"><p role="alert">{firebaseHint}</p>{back}</RoomPanel>
  if (!roomCodePattern.test(code)) return <RoomPanel title="Neplatný kód"><p role="alert">Kód miestnosti má osem znakov.</p>{back}</RoomPanel>
  return <ConnectRoom code={code} role={role} back={back} />
}

function ConnectRoom({ code, role, back }: { code: string; role: 'host' | 'join'; back: React.ReactNode }) {
  const [uid, setUid] = useState('')
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    void roomIdentity().then((identity) => { if (active) setUid(identity) }).catch(() => {
      if (active) setError('Nepodarilo sa prihlásiť anonymne. Skontroluj nastavenie Firebase a obnov stránku.')
    })
    return () => { active = false }
  }, [])
  const meta = useRoomValue<RoomMeta>(code, 'meta', !!uid)
  const connection = useConnection()
  const expired = useExpired(meta.value?.expiresAt, connection.offset)
  const connectionText = connection.connected ? 'Pripojené' : 'Bez spojenia — čakám na obnovenie…'
  const status = <p className="game-connection" role="status">{connection.error || connectionText}</p>
  if (error || meta.error) return <RoomPanel title="Miestnosť sa nedá otvoriť"><p role="alert">{error || meta.error}</p>{back}</RoomPanel>
  if (meta.loading) return <RoomPanel title="Načítavam miestnosť…">{status}{back}</RoomPanel>
  if (!meta.value || expired) return <RoomPanel title="Miestnosť je zatvorená">
    <p>Tento kód už nie je aktívny.</p>
    {expired && meta.value?.hostUid === uid && <ExpiredCleanup code={code} connected={connection.connected} />}
    {back}
  </RoomPanel>
  if ((role === 'host') !== (meta.value.hostUid === uid)) return <RoomPanel title="Nesprávny režim">
    <p>{role === 'host' ? 'Túto miestnosť môže ovládať len jej hostiteľ.' : 'Hostiteľ nemôže zároveň hrať v rovnakom prehliadači.'}</p>{back}
  </RoomPanel>

  return <RoomPanel title={meta.value.title}>
    {status}
    {role === 'host' ? <HostGame code={code} meta={meta.value} connected={connection.connected} offset={connection.offset} /> :
      <PlayerGate code={code} uid={uid} connected={connection.connected} offset={connection.offset} back={back} />}
  </RoomPanel>
}

function ExpiredCleanup({ code, connected }: { code: string; connected: boolean }) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  return <div className="game-section">
    <p>Hra vypršala. Môžeš vymazať uložené skóre, odpovede a mená hráčov.</p>
    <button type="button" className="button quiz-secondary" disabled={busy || !connected} onClick={() => {
      setBusy(true)
      setError('')
      void deleteRoom(code).catch(() => { setBusy(false); setError('Miestnosť sa nepodarilo vymazať.') })
    }}>Vymazať údaje miestnosti</button>
    {error && <p role="alert" className="quiz-error">{error}</p>}
  </div>
}

function PlayerGate({ code, uid, connected, offset, back }: {
  code: string; uid: string; connected: boolean; offset: number | null; back: React.ReactNode
}) {
  const profile = useRoomValue<Profile>(code, `profiles/${uid}`)
  const [name, setName] = useState('')
  const [joining, setJoining] = useState(false)
  const [error, setError] = useState('')
  async function join(event: FormEvent) {
    event.preventDefault()
    if (!connected || joining) return
    setJoining(true)
    setError('')
    try {
      await joinRoom(code, uid, name)
    } catch (cause) {
      setError(errorMessage(cause, 'Pripojenie neprešlo. Hra už mohla začať alebo sa miestnosť zatvorila.'))
    } finally {
      setJoining(false)
    }
  }
  if (profile.error) return <><p role="alert">{profile.error}</p>{back}</>
  if (profile.loading) return <p role="status">Overujem prezývku…</p>
  if (profile.value) return <PlayerGame code={code} uid={uid} name={profile.value.name} connected={connected}
    offset={offset} joining={joining} />
  return <form className="quiz-panel game-form" onSubmit={(event) => void join(event)}>
    <p>Zadaj prezývku. Hráči sa pripájajú pred začiatkom hry.</p>
    <label>Prezývka
      <input required maxLength={24} value={name} onChange={(event) => setName(event.target.value)} />
    </label>
    <button className="button button-primary" disabled={!connected || joining || !name.trim()}>
      {joining ? 'Pripájam…' : 'Pripojiť sa k hre'}
    </button>
    {error && <p role="alert" className="quiz-error">{error}</p>}
    {back}
  </form>
}

function HostGame({ code, meta, connected, offset }: { code: string; meta: RoomMeta; connected: boolean; offset: number | null }) {
  const live = useRoomValue<LiveGame>(code, 'live')
  const quiz = useRoomValue<PrivateQuiz>(code, 'private')
  const profiles = useRoomValue<Record<string, Profile>>(code, 'profiles')
  const presence = useRoomValue<Record<string, Record<string, true>>>(code, 'presence')
  const state = live.value?.state
  const answers = useRoomValue<Record<string, Answer>>(code, `answers/${state?.question?.id ?? ''}`, !!state?.question)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [showNote, setShowNote] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [clipMode, setClipMode] = useState<{ questionId: string; mode: 'audio' | 'video' }>()
  const [playRevealFor, setPlayRevealFor] = useState<string>()
  const url = inviteUrl(code, new URL(window.location.href))

  async function command(action: RoomAction | 'delete') {
    if (!connected || busy || !state || !quiz.value) return false
    setBusy(true)
    setError('')
    try {
      if (action === 'delete') {
        await deleteRoom(code)
        window.location.hash = 'host'
      } else {
        if (action === 'question' || action.startsWith('next-and-open')) setShowNote(false)
        await updateGame(code, state, quiz.value, action, showNote)
      }
      return true
    } catch (cause) {
      setError(errorMessage(cause, 'Zmenu sa nepodarilo uložiť. Skontroluj pripojenie a skús znova.'))
      return false
    } finally {
      setBusy(false)
    }
  }
  const readError = live.error || quiz.error || profiles.error || presence.error || answers.error
  if (readError) return <p role="alert" className="quiz-error">{readError}</p>
  if (!state || !quiz.value) return <p role="status">Načítavam stav hry…</p>
  const current = quiz.value.questions[state.index]
  const submittedAnswers = Object.values(answers.value ?? {})
  const availableClip = clipForPhase(current, state.phase)
  const canReveal = state.phase === 'answering' || state.phase === 'locked'
  const revealClip = canReveal ? clipForPhase(current, 'revealed') : undefined
  const presentation = availableClip?.provider === 'youtube' ? 'video'
    : clipMode && clipMode.questionId === current?.id ? clipMode.mode : availableClip?.presentation ?? 'video'
  const next = quiz.value.questions[state.index + 1]
  const canAdvance = (state.phase === 'revealed' || state.phase === 'leaderboard') && !!next
  const nextClip = canAdvance ? clipForPhase(next, 'preview') : undefined
  const playerList = Object.entries(profiles.value ?? {})
  const connectedCount = playerList.filter(([uid]) => !!presence.value?.[uid]).length
  const disabled = busy || !connected
  const control = (label: string, action: RoomAction, primary = false) => (
    <button type="button" className={`button ${action === 'leaderboard' ? 'game-leaderboard-button' : primary ? 'button-primary' : 'quiz-secondary'}`}
      disabled={disabled} onClick={() => void command(action)}>{label}</button>
  )
  return (
    <div className="game-layout">
      <div className="quiz-panel">
        <h2>Miestnosť <code>{code}</code></h2>
        <label>Odkaz pre hráčov<input readOnly value={url} onFocus={(event) => event.currentTarget.select()} /></label>
        <button className="button quiz-secondary game-section" type="button" onClick={() => {
          if (!navigator.clipboard) {
            setError('Prehliadač nepovoľuje kopírovanie. Skopíruj odkaz z poľa vyššie.')
            return
          }
          void navigator.clipboard.writeText(url).then(() => { setNotice('Odkaz je skopírovaný.'); setError('') })
            .catch(() => setError('Odkaz sa nepodarilo skopírovať. Skopíruj ho z poľa vyššie.'))
        }}>Kopírovať odkaz</button>
        {notice && <p role="status">{notice}</p>}
        {state.phase === 'lobby' && (
          <figure className="game-join-qr">
            <QRCodeSVG value={url} size={280} level="M" marginSize={4} role="img" title="QR kód na pripojenie k hre" />
            <figcaption>Naskenuj kód fotoaparátom v mobile a pripoj sa k hre.</figcaption>
          </figure>
        )}
        <h3>Hráči ({connectedCount} online / {playerList.length})</h3>
        {playerList.length === 0 ? <p>Čakáme na hráčov.</p> : (
          <ul>{playerList.map(([uid, player]) => <li key={uid}>{player.name} · {presence.value?.[uid] ? 'online' : 'offline'}</li>)}</ul>
        )}
      </div>
      <div className="quiz-panel">
        <p className="eyebrow">{phaseLabel(state.phase)}</p>
        {state.phase === 'answering' && <HostClock state={state} offset={offset} />}
        {(state.phase === 'revealed' || state.phase === 'leaderboard' || state.phase === 'finished') &&
          <HostStandings profiles={profiles.value} live={live.value} phase={state.phase} />}
        {state.question && current && <>
          {state.phase === 'preview' ? (
            <p>Pripájanie je uzavreté. Otázka {state.index + 1} / {meta.questionCount} sa zobrazí po spustení časovača.</p>
          ) : <>
            <p>Otázka {state.index + 1} / {meta.questionCount}{current.round ? ` · Kolo ${current.round}` : ''}
              {current.category ? ` · ${current.category}` : ''}</p>
            <h2>{current.prompt}</h2>
            <ul>{current.options.map((option, index) => {
              const optionMask = 1 << index
              const correct = !!(state.reveal && (state.reveal.mask & optionMask))
              const votes = state.reveal && !answers.loading
                ? submittedAnswers.filter(({ mask }) => (mask & optionMask) !== 0).length
                : undefined
              return <li key={index}>
                <span className={correct ? 'game-host-correct' : undefined}>{option}{correct ? ' ✓ správne' : ''}</span>
                {votes !== undefined && <span className="game-host-votes">Počet hlasov: {votes}</span>}
              </li>
            })}</ul>
            {state.reveal && answers.loading && <p role="status">Načítavam počty hlasov…</p>}
            <p>Prijaté odpovede: {submittedAnswers.length} / {playerList.length}</p>
          </>}
          {state.reveal && current.presenterNote && <p><strong>Poznámka pre hostiteľa:</strong> {current.presenterNote}</p>}
          {availableClip?.provider === 'none' && <p className="quiz-muted">Ukážka nemá platný odkaz alebo časový rozsah.</p>}
        </>}
        {/* Keep the same media element when the next question becomes current, so playback can start in the click handler. */}
        {[
          state.question && availableClip && availableClip.provider !== 'none' && (
            <ClipPlayer key={`${state.question.id}:${availableClip.stage}`}
              clip={{ ...availableClip, presentation: availableClip.provider === 'youtube' ? 'video' : availableClip.presentation }}
              title="Ukážka na tomto zariadení"
              autoPlay={state.phase === 'revealed' && playRevealFor === state.question.id}
              timer={state.phase === 'preview' && !state.clip ? { disabled, start: () => command('open') } : undefined} />
          ),
          next && nextClip?.provider === 'direct' && (
            <ClipPlayer key={`${next.id}:${nextClip.stage}`} clip={nextClip}
              title="Ukážka na tomto zariadení" autoPlay={false} pending
              timer={{ disabled, label: 'Ďalšia otázka a časovač – prehrať tu', start: () => command('next-and-open') }} />
          ),
        ]}
        {state.question && current && <>
          {availableClip && availableClip.provider !== 'none' && !state.clip && <>
            <label>Čo uvidia hráči
              <select value={presentation} onChange={(event) => setClipMode({
                questionId: current.id, mode: event.target.value === 'audio' ? 'audio' : 'video',
              })}>
                <option value="video">Video so zvukom</option>
                <option value="audio" disabled={availableClip.provider === 'youtube'}>Len zvuk</option>
              </select>
            </label>
            {availableClip.provider === 'youtube' && <p className="quiz-muted">YouTube vyžaduje viditeľný prehrávač. Pre režim bez obrazu použi priamy mediálny odkaz.</p>}
            {control('Pustiť hráčom', presentation === 'audio' ? 'clip-audio' : 'clip-video')}
            {state.phase === 'preview' && availableClip.provider === 'direct' &&
              control('Spustiť časovač a pustiť hráčom', presentation === 'audio' ? 'open-clip-audio' : 'open-clip-video', true)}
          </>}
          {state.clip && control('Zastaviť u hráčov', 'clip-stop')}
          {state.phase === 'preview' && availableClip && availableClip.provider !== 'none' &&
            <p className="quiz-muted">Keď ukážka dohrá na zdieľanej obrazovke alebo u hráčov, spusti časovač.</p>}
        </>}
        {['answering', 'locked'].includes(state.phase) && current?.presenterNote && (
          <label className="quiz-check"><input type="checkbox" checked={showNote}
            onChange={(event) => setShowNote(event.target.checked)} /> Zobraziť poznámku hráčom po odhalení</label>
        )}
        <div className="quiz-actions">
          {state.phase === 'lobby' && control('Spustiť kvíz', 'question', true)}
          {state.phase === 'preview' && control('Spustiť časovač', 'open', true)}
          {state.phase === 'answering' && control('Uzavrieť odpovede', 'lock')}
          {canReveal && control('Odhaliť odpoveď', 'reveal', true)}
          {state.question && revealClip && revealClip.provider !== 'none' && <>
            <button type="button" className="button button-primary" disabled={disabled} onClick={() => {
              const questionId = state.question?.id
              void command('reveal').then((ok) => { if (ok) setPlayRevealFor(questionId) })
            }}>Odhaliť odpoveď a prehrať ukážku tu</button>
            {control('Odhaliť odpoveď a pustiť ukážku hráčom', 'reveal-with-clip')}
          </>}
          {canAdvance && control('Ďalšia otázka a časovač', 'next-and-open', true)}
          {nextClip?.provider === 'direct' && <>
            {control('Ďalšia otázka a časovač – pustiť hráčom',
              nextClip.presentation === 'audio' ? 'next-and-open-clip-audio' : 'next-and-open-clip-video', true)}
            {control('Pripraviť ďalšiu otázku', 'question')}
          </>}
          {state.phase === 'revealed' && control(next && next.round !== current?.round ? 'Poradie po kole' : 'Zobraziť poradie', 'leaderboard')}
          {state.phase !== 'finished' && control('Ukončiť hru', 'finish', !next && state.phase === 'leaderboard')}
        </div>
        <div className="quiz-actions game-section">
          {!confirmDelete ? <button type="button" className="button quiz-secondary" disabled={disabled}
            onClick={() => setConfirmDelete(true)}>Zatvoriť a vymazať miestnosť</button> : <>
            <p>Vymažú sa skóre, odpovede aj mená hráčov. Uložený kvíz zostane v knižnici.</p>
            <button type="button" className="button quiz-secondary" disabled={disabled} onClick={() => void command('delete')}>Áno, vymazať miestnosť</button>
            <button type="button" className="button quiz-secondary" onClick={() => setConfirmDelete(false)}>Nevymazať</button>
          </>}
        </div>
        {error && <p role="alert" className="quiz-error">{error}</p>}
      </div>
    </div>
  )
}

function phaseLabel(phase: GameState['phase']) {
  return {
    lobby: 'Čakáreň', preview: 'Príprava otázky', answering: 'Odpovedáme',
    locked: 'Odpovede uzavreté', revealed: 'Správna odpoveď', leaderboard: 'Priebežné poradie', finished: 'Koniec hry',
  }[phase]
}

function HostStandings({ profiles, live, phase }: {
  profiles: Record<string, Profile> | null; live: LiveGame | null; phase: 'revealed' | 'leaderboard' | 'finished'
}) {
  const ranked = rankPlayers(profiles ?? {}, live?.scores ?? {})
  const leaders = ranked.slice(0, 3)
  const remaining = phase === 'leaderboard' ? ranked.slice(3) : []
  return <>
    <section className="game-podium" aria-labelledby="game-podium-title">
      <h2 id="game-podium-title">{phase === 'finished' ? 'Konečné poradie' : 'Stupne víťazov'}</h2>
      {leaders.length === 0 ? <p>Zatiaľ nie sú žiadne výsledky.</p> : (
        <ol className="game-podium-steps" role="list">{leaders.map(({ uid, name, points, place }) => (
          <li key={uid} value={place} data-place={place}>
            <strong className="game-podium-name">{name}</strong>
            <div className="game-podium-pillar">
              <span className="game-podium-medal">{place}.</span>
              <strong>{points} b.</strong>
            </div>
          </li>
        ))}</ol>
      )}
    </section>
    {remaining.length > 0 && <section className="game-standings" aria-labelledby="game-standings-title">
      <h3 id="game-standings-title">Ďalšie umiestnenia</h3>
      <ol role="list">{remaining.map(({ uid, name, points, place }) => (
        <li key={uid} value={place}><span>{place}.</span><span>{name}</span><strong>{points} b.</strong></li>
      ))}</ol>
    </section>}
  </>
}

function PlayerGame({ code, uid, name, connected, offset, joining }: {
  code: string; uid: string; name: string; connected: boolean; offset: number | null; joining: boolean
}) {
  const live = useRoomValue<LiveGame>(code, 'live', !joining)
  const profiles = useRoomValue<Record<string, Profile>>(code, 'profiles', !joining)
  const presenceError = usePresence(code, uid, connected && !joining)
  const [autoPlayClips, setAutoPlayClips] = useState(false)
  const state = live.value?.state
  const error = live.error || profiles.error
  if (error) return <p role="alert" className="quiz-error">{error} <a href="#join">Zadať iný kód</a></p>
  if (!state) return <p role="status">Načítavam hru…</p>
  const showResult = state.phase === 'revealed' || state.phase === 'leaderboard' || state.phase === 'finished'
  const result = showResult && profiles.value
    ? rankPlayers(profiles.value, live.value?.scores ?? {}).find((player) => player.uid === uid)
    : undefined
  return (
    <div className="quiz-panel">
      {presenceError && <p role="status" className="quiz-error">{presenceError}</p>}
      <p className="game-player-name">Hráš ako <strong>{name}</strong>.</p>
      <p className="eyebrow">{phaseLabel(state.phase)}</p>
      {!state.clip && <label className="quiz-check">
        <input type="checkbox" checked={autoPlayClips} onChange={(event) => setAutoPlayClips(event.target.checked)} />
        Skúsiť automaticky prehrať ukážky, ktoré pustí hostiteľ (aj YouTube)
      </label>}
      {state.phase === 'lobby' && <p>Počkaj, kým hostiteľ spustí kvíz.</p>}
      {state.phase === 'preview' && <p>Otázka a možnosti sa zobrazia, keď hostiteľ spustí časovač.</p>}
      {state.clip && <ClipPlayer key={`${state.index}:${state.clip.stage}`} clip={state.clip} autoPlay={autoPlayClips} />}
      {state.phase !== 'preview' && state.question && <PlayerQuestion key={state.question.id} code={code} uid={uid} state={state}
        question={state.question} connected={connected} offset={offset} />}
      {showResult && <section className="game-section" aria-labelledby="game-result-title">
        <h2 id="game-result-title">{state.phase === 'finished' ? 'Tvoj konečný výsledok' : 'Tvoj výsledok'}</h2>
        {result ? <>
          <p>Tvoje body: <strong>{result.points}</strong></p>
          <p>Tvoje miesto: <strong>{result.place}.</strong></p>
        </> : <p role="status">{profiles.loading ? 'Načítavam umiestnenie…' : 'Tvoj výsledok nie je dostupný.'}</p>}
      </section>}
    </div>
  )
}

function useRemaining(state: GameState, offset: number | null) {
  const [now, setNow] = useState(() => Date.now())
  const deadline = answerDeadline(state)
  useEffect(() => {
    if (state.phase !== 'answering') return
    const timer = window.setInterval(() => setNow(Date.now()), 200)
    return () => window.clearInterval(timer)
  }, [state.phase])
  return deadline === undefined || offset === null ? 0 : Math.max(0, Math.min(
    state.question?.time ?? 0, Math.ceil((deadline - now - offset) / 1000),
  ))
}

function HostClock({ state, offset }: { state: GameState; offset: number | null }) {
  const remaining = useRemaining(state, offset)
  return <p className="game-timer">Zostáva: <strong>{remaining} s</strong></p>
}

function PlayerQuestion({ code, uid, state, question, connected, offset }: {
  code: string; uid: string; state: GameState; question: NonNullable<GameState['question']>;
  connected: boolean; offset: number | null;
}) {
  const receipt = useRoomValue<Answer>(code, `answers/${question.id}/${uid}`)
  const [picks, setPicks] = useState<number[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const deadline = answerDeadline(state)
  const remaining = useRemaining(state, offset)

  async function submit(selection: number[]) {
    if (!selection.length || !allowed || offset === null || deadline === undefined) return
    if (Date.now() + offset >= deadline) {
      setError('Čas na odpoveď sa skončil.')
      return
    }
    if (!question.multi) setPicks(selection)
    setBusy(true)
    setError('')
    try {
      await storeAnswer(code, uid, question.id, answerMask(selection))
    } catch {
      if (!question.multi) setPicks([])
      setError('Odpoveď sa nepodarilo uložiť. Čas mohol vypršať alebo už bola odoslaná.')
    } finally {
      setBusy(false)
    }
  }
  const allowed = !receipt.value && !receipt.error && !receipt.loading && !busy && connected && state.phase === 'answering' && remaining > 0
  const revealed = state.reveal
  return (
    <form className="game-form" onSubmit={(event) => {
      event.preventDefault()
      if (question.multi) void submit(picks)
    }}>
      <h2>{question.prompt}</h2>
      {state.phase === 'answering' && <p className="game-timer">Zostáva: <strong>{remaining} s</strong></p>}
      <p>{question.multi ? 'Vyber všetky správne možnosti a potvrď výber.' : 'Ťuknutím na možnosť ju hneď odošleš.'}</p>
      <div className="game-options" role="group" aria-label="Možnosti odpovede">
        {question.options.map((option, index) => {
          const selected = receipt.value && !busy ? !!(receipt.value.mask & (1 << index)) : picks.includes(index)
          const correct = !!(revealed && (revealed.mask & (1 << index)))
          return <button type="button" key={index} aria-pressed={selected}
            className={`button game-option${correct ? ' game-correct' : ''}`} disabled={!allowed} onClick={() => {
              if (question.multi) setPicks(selected ? picks.filter((pick) => pick !== index) : [...picks, index])
              else void submit([index])
            }}>
            <span className="game-option-letter" aria-hidden="true">{'ABCDEFGH'[index]}</span>
            <span className="game-option-text">{option}{correct ? ' ✓ správne' : ''}</span>
            {selected && <span aria-hidden="true">✓</span>}
          </button>
        })}
      </div>
      {question.multi && state.phase === 'answering' && !receipt.value && remaining > 0 && (
        <button className="button button-primary" disabled={!allowed || !picks.length}>{busy ? 'Odosielam…' : 'Odoslať odpoveď'}</button>
      )}
      {!question.multi && busy && <p role="status">Odosielam odpoveď…</p>}
      {receipt.value && !busy && !revealed && <p role="status">Odpoveď je uložená. Počkaj na odhalenie.</p>}
      {!receipt.value && (state.phase === 'locked' || (state.phase === 'answering' && remaining === 0)) && (
        <p role="status">Čas na odpoveď sa skončil. Počkaj na odhalenie.</p>
      )}
      {revealed && !receipt.loading && !receipt.error && <p role="status">{!receipt.value ? 'Bez odpovede.' :
        receipt.value.mask === revealed.mask ? 'Správna odpoveď!' : 'Nesprávna odpoveď.'}</p>}
      {revealed?.note && <p>{revealed.note}</p>}
      {(error || receipt.error) && <p role="alert" className="quiz-error">{error || receipt.error}</p>}
    </form>
  )
}
