import { lazy, Suspense, useEffect, useState } from 'react'
import { firebaseReady, usingEmulators } from './firebase'
import { QuizWorkspace, type QuizMode } from './quiz/QuizWorkspace'
import { audioStorage, audioStorageConfigured, isAudioLoginCallback } from './quiz/audioStorage'
import './App.css'

type Screen = 'host' | 'join'
type HostMode = QuizMode | 'room' | null
const GameRoom = lazy(() => import('./game/GameRoom').then(({ GameRoom }) => ({ default: GameRoom })))
const JoinRoomForm = lazy(() => import('./game/GameRoom').then(({ JoinRoomForm }) => ({ default: JoinRoomForm })))
const RoomSetup = lazy(() => import('./game/GameRoom').then(({ RoomSetup }) => ({ default: RoomSetup })))

function currentRoute(): { screen: Screen; code: string } {
  const [page, code = ''] = window.location.hash.slice(1).split('=', 2)
  return { screen: page === 'join' ? 'join' : 'host', code: code.toUpperCase() }
}

function App() {
  const [{ screen, code }, setRoute] = useState(currentRoute)
  const [hostMode, setHostMode] = useState<HostMode>(null)
  const [audioLogin, setAudioLogin] = useState<{ error: boolean; message: string }>()

  useEffect(() => {
    const syncScreen = () => setRoute(currentRoute())

    window.addEventListener('hashchange', syncScreen)
    return () => window.removeEventListener('hashchange', syncScreen)
  }, [])

  useEffect(() => {
    if (!audioStorageConfigured || !isAudioLoginCallback(window.location.hash)) return
    let active = true
    const complete = (error: boolean) => {
      if (!active) return
      if (isAudioLoginCallback(window.location.hash)) {
        window.history.replaceState(window.history.state, '', `${window.location.pathname}${window.location.search}`)
      }
      setAudioLogin({ error, message: error
        ? 'Prihlasovací odkaz pre úložisko nefunguje. Vyžiadaj si nový v editore.'
        : 'Si prihlásený do úložiska zvuku. Ak máš editor otvorený v inej karte, vráť sa do nej.' })
    }
    void audioStorage().then(async (client) => {
      const { data, error } = await client.auth.getSession()
      complete(!!error || !data.session)
    }).catch(() => complete(true))
    return () => { active = false }
  }, [])

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="#host" aria-label="Hudobný kvíz – domov" onClick={(event) => {
          if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
          setHostMode(null)
          window.scrollTo(0, 0)
        }}>
          <span className="brand-mark" aria-hidden="true">
            <span />
          </span>
          <span className="brand-copy">
            <strong>SONG CLUB</strong>
            <span>HUDOBNÝ KVÍZ</span>
          </span>
        </a>

        <nav className="mode-switch" aria-label="Vybrať režim">
          <a
            href="#host"
            className={screen === 'host' ? 'mode-link is-active' : 'mode-link'}
            aria-current={screen === 'host' ? 'page' : undefined}
          >
            Pre hostiteľa
          </a>
          <a
            href="#join"
            className={screen === 'join' ? 'mode-link is-active' : 'mode-link'}
            aria-current={screen === 'join' ? 'page' : undefined}
          >
            Pripojiť sa
          </a>
        </nav>

        <div className={firebaseReady ? 'setup-status is-ready' : 'setup-status'}>
          <span className="status-dot" aria-hidden="true" />
          <span>{firebaseReady ? 'Firebase pripravený' : 'Lokálne nastavenie'}</span>
        </div>
      </header>

      <main className="main-content">
        {audioLogin && <p role={audioLogin.error ? 'alert' : 'status'}>{audioLogin.message}</p>}
        <Suspense fallback={<p role="status">Načítavam…</p>}>
          <div hidden={screen !== 'host' || !!code}><HostHome mode={hostMode} setMode={setHostMode} /></div>
          {code ? <GameRoom key={`${screen}=${code}`} code={code} role={screen} /> :
            screen === 'join' && <JoinHome />}
        </Suspense>
      </main>

      <footer className="footer">
        <span>Hudba spája, aj keď ste každý inde.</span>
        <span className="footer-detail">
          {usingEmulators ? 'Lokálne emulátory zapnuté' : 'Zatiaľ bez pripojenej hry'}
        </span>
      </footer>
    </div>
  )
}

function HostHome({ mode, setMode }: { mode: HostMode; setMode: (mode: HostMode) => void }) {
  if (mode === 'room') return <RoomSetup close={() => setMode(null)} />
  if (mode) return <QuizWorkspace mode={mode} close={() => setMode(null)} />

  return (
    <>
      <section className="welcome-row">
        <div>
          <p className="eyebrow"><span /> PRÍPRAVA KVÍZU</p>
          <h1>Večery, na ktoré sa <span>spomína.</span></h1>
          <p className="intro-copy">
            Hudobný kvíz pre rodinu a priateľov — každý hrá zo svojho mobilu,
            nech je kdekoľvek.
          </p>
        </div>
        <div className="welcome-note">
          <span className="note-spark" aria-hidden="true">✦</span>
          <span>Jeden kvíz.<br />Veľa spoločných spomienok.</span>
        </div>
      </section>

      <section className="host-grid" aria-label="Príprava kvízu">
        <div className="setup-card">
          <div className="setup-card-copy">
            <span className="step-label">TVOJ HOSTITEĽSKÝ PANEL <span>01 / 03</span></span>
            <h2>Začni výberom<br />svojho kvízu.</h2>
            <p>
              Pridaj vlastné otázky alebo načítaj kvíz z Excelu. Otázky si môžeš
              skontrolovať, doplniť klipy a uložiť do knižnice.
            </p>
            <div className="quiz-actions">
              <button className="button button-primary" type="button" onClick={() => setMode('manual')}>Vytvoriť kvíz ručne</button>
              <button className="button quiz-secondary" type="button" onClick={() => setMode('import')}>Importovať XLSX</button>
              <button className="button quiz-secondary" type="button" onClick={() => setMode('library')}>Moje kvízy</button>
            </div>
          </div>
          <div className="record-art" aria-hidden="true">
            <div className="record record-one"><span /></div>
            <div className="record record-two"><span /></div>
            <div className="record-label">PLAY<br />TOGETHER</div>
            <span className="art-star star-one">✳</span>
            <span className="art-star star-two">✦</span>
          </div>
          <div className="setup-card-foot">
            <span><i /> BEZ ÚČTOV PRE HRÁČOV</span>
            <span>HRAJTE ODKIAĽKOĽVEK</span>
          </div>
        </div>

        <aside className="room-card">
          <div className="room-card-top">
            <span className="room-icon" aria-hidden="true">⌁</span>
            <span className="room-tag">MIESTNOSŤ</span>
          </div>
          <p className="room-overline">TVOJA ĎALŠIA HRA</p>
          <h2>Zatiaľ<br />žiadna hra.</h2>
          <p className="room-copy">
            Keď budeš pripravený, vytvoríš miestnosť a pozveš ostatných.
          </p>
          <div className="room-code" aria-label="Kód miestnosti zatiaľ nie je k dispozícii">
            <span>—</span><span>—</span><span>—</span><span>—</span>
          </div>
          <div className="room-card-foot">
            <button type="button" className="button button-primary" onClick={() => setMode('room')}>Nová miestnosť</button>
          </div>
        </aside>
      </section>

      <section className="how-section">
        <div className="section-heading">
          <div>
            <p className="eyebrow">JEDNODUCHO A SPOLU</p>
            <h2>Večer má svoj rytmus.</h2>
          </div>
          <span className="section-count">01 — 03</span>
        </div>
        <div className="steps-grid">
          <StepCard number="01" title="Vyber otázky" description="Načítaj svoj hudobný kvíz a priprav si večer." icon="♫" />
          <StepCard number="02" title="Pozvi partiu" description="Pošli link alebo kód. Hrá sa aj na diaľku." icon="↗" />
          <StepCard number="03" title="Hrajte spolu" description="Každý odpovedá a počúva zo svojho mobilu." icon="✳" />
        </div>
      </section>
    </>
  )
}

function StepCard({
  number,
  title,
  description,
  icon,
}: {
  number: string
  title: string
  description: string
  icon: string
}) {
  return (
    <article className="step-card">
      <div className="step-card-top">
        <span className="step-number">{number}</span>
        <span className="step-icon" aria-hidden="true">{icon}</span>
      </div>
      <h3>{title}</h3>
      <p>{description}</p>
    </article>
  )
}

function JoinHome() {
  return (
    <section className="join-page">
      <div className="join-card">
        <div className="join-decoration" aria-hidden="true">
          <div className="join-record"><span /></div>
          <span className="join-note note-a">♪</span>
          <span className="join-note note-b">♫</span>
        </div>
        <p className="eyebrow"><span /> HRÁČSKY REŽIM</p>
        <h1>Máš pozvánku<br />na <span>hudobný kvíz?</span></h1>
        <p className="intro-copy">
          Zadaj kód miestnosti od hostiteľa a pridaj sa k hre — bez registrácie.
        </p>
        <JoinRoomForm />
      </div>
      <div className="join-side-note">
        <span className="side-note-mark" aria-hidden="true">♫</span>
        <p>Najlepšie odpovede<br />prichádzajú v dobrej spoločnosti.</p>
      </div>
    </section>
  )
}

export default App
