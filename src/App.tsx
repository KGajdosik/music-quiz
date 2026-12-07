import { useEffect, useState } from 'react'
import { firebaseReady, usingEmulators } from './firebase'
import './App.css'

type Screen = 'host' | 'join'

function App() {
  const [screen, setScreen] = useState<Screen>(() =>
    window.location.hash === '#join' ? 'join' : 'host',
  )

  useEffect(() => {
    const syncScreen = () => {
      setScreen(window.location.hash === '#join' ? 'join' : 'host')
    }

    window.addEventListener('hashchange', syncScreen)
    return () => window.removeEventListener('hashchange', syncScreen)
  }, [])

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="#host" aria-label="Rodinný hudobný kvíz – domov">
          <span className="brand-mark" aria-hidden="true">
            <span />
          </span>
          <span className="brand-copy">
            <strong>SONG CLUB</strong>
            <span>RODINNÝ HUDOBNÝ KVÍZ</span>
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
        {screen === 'host' ? <HostHome /> : <JoinHome />}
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

function HostHome() {
  return (
    <>
      <section className="welcome-row">
        <div>
          <p className="eyebrow"><span /> PRIPRAVUJEME ZÁKLAD</p>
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
              Načítaj otázky z Excelu. Pred hrou si ich môžeš skontrolovať a
              pripraviť hudobné ukážky.
            </p>
            <button className="button button-primary" type="button" disabled>
              Importovať XLSX
              <span aria-hidden="true">↗</span>
            </button>
            <p className="button-hint">Import otázok bude dostupný v ďalšom kroku.</p>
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
            <span className="status-dot" aria-hidden="true" />
            <span>ČAKÁ NA KVÍZ</span>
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
        <label className="field-label" htmlFor="room-code">KÓD MIESTNOSTI</label>
        <input
          id="room-code"
          className="room-input"
          type="text"
          inputMode="text"
          autoComplete="off"
          placeholder="napr. A7K2"
          maxLength={8}
          disabled
        />
        <button className="button button-primary join-button" type="button" disabled>
          Pripojiť sa k hre
          <span aria-hidden="true">→</span>
        </button>
        <p className="button-hint">Pripájanie sa zapne po vytvorení hostiteľskej miestnosti.</p>
      </div>
      <div className="join-side-note">
        <span className="side-note-mark" aria-hidden="true">♫</span>
        <p>Najlepšie odpovede<br />prichádzajú v dobrej spoločnosti.</p>
      </div>
    </section>
  )
}

export default App
