import { useCallback, useEffect, useRef, useState, type SyntheticEvent } from 'react'
import { mediaKind, youtubeId } from '../quiz/model'
import type { LiveClip } from './clip'
import { loadYouTube, type YouTubePlayer } from './youtube'

type PlayableClip = Exclude<LiveClip, { provider: 'none' }>
type TimerControl = { disabled: boolean; start: () => Promise<boolean>; label?: string }

function enforceRange(element: HTMLMediaElement, start: number, end: number) {
  if (element.currentTime >= end) element.pause()
  else if (!element.seeking && element.currentTime < start) element.currentTime = start
}

export function ClipPlayer({ clip, autoPlay, title = 'Hudobná ukážka', timer, pending = false }: {
  clip: LiveClip; autoPlay: boolean; title?: string; timer?: TimerControl; pending?: boolean
}) {
  if (clip.provider === 'none' || (clip.provider === 'youtube' && clip.stage !== 'afterReveal') || mediaKind(clip.url) !== clip.provider
    || !Number.isFinite(clip.start) || clip.start < 0 || !Number.isFinite(clip.end) || clip.end <= clip.start) {
    return <p className="quiz-muted">Hudobná ukážka nie je dostupná. Hostiteľ potrebuje platný priamy odkaz a časový rozsah.</p>
  }
  const url = new URL(clip.url)
  url.hash = `t=${clip.start},${clip.end}`
  const id = clip.provider === 'youtube' ? youtubeId(url) : undefined
  const fallback = id ? `https://www.youtube.com/watch?v=${id}&t=${Math.floor(clip.start)}s` : url.href
  return <section className={pending ? undefined : 'game-clip'} aria-label={pending ? undefined : title}>
    {!pending && <><h3>{title}</h3><p>Od {clip.start} s do {clip.end} s</p></>}
    {id ? <YouTubeClip clip={clip} id={id} autoPlay={autoPlay} />
      : <DirectClip clip={clip} src={url.href} autoPlay={autoPlay} timer={timer} pending={pending} />}
    {!pending && <details>
      <summary>Nefunguje prehrávač?</summary>
      <p>Mimo kvízu zdroj nemusí dodržať nastavený rozsah klipu.</p>
      <a href={fallback} target="_blank" rel="noreferrer">Otvoriť zdroj v novej karte</a>
    </details>}
  </section>
}

function DirectClip({ clip, src, autoPlay, timer, pending }: {
  clip: PlayableClip; src: string; autoPlay: boolean; timer?: TimerControl; pending: boolean
}) {
  const media = useRef<HTMLMediaElement | null>(null)
  const attachMedia = useCallback((element: HTMLMediaElement | null) => {
    if (!element) media.current?.pause()
    media.current = element
  }, [])
  const [playing, setPlaying] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!playing) return
    const timer = window.setInterval(() => {
      if (media.current) enforceRange(media.current, clip.start, clip.end)
    }, 25)
    return () => window.clearInterval(timer)
  }, [playing, clip.start, clip.end])

  const play = useCallback(() => {
    const element = media.current
    if (!element || !element.paused) return
    if (Number.isFinite(element.duration) && element.duration <= clip.start) {
      setError('Začiatok klipu je mimo dĺžky média.')
      return
    }
    if (element.ended || element.currentTime < clip.start || element.currentTime >= clip.end) {
      element.currentTime = clip.start
    }
    setError('')
    void element.play().catch((error: unknown) => setError(error instanceof DOMException && error.name === 'NotAllowedError'
      ? 'Prehliadač prehrávanie zablokoval. Ťukni na „Prehrať ukážku“.'
      : 'Ukážku sa nepodarilo spustiť. Skús znova alebo otvor zdroj.'))
  }, [clip.start, clip.end])

  useEffect(() => { if (autoPlay) play() }, [autoPlay, play])

  const events = {
    src, hidden: pending, preload: 'none' as const, disableRemotePlayback: true,
    onPlay: () => setPlaying(true), onPause: () => setPlaying(false), onEnded: () => setPlaying(false),
    onTimeUpdate: (event: SyntheticEvent<HTMLMediaElement>) => enforceRange(event.currentTarget, clip.start, clip.end),
    onLoadedMetadata: (event: SyntheticEvent<HTMLMediaElement>) => {
      const element = event.currentTarget
      if (element.duration <= clip.start) {
        element.pause()
        setError('Začiatok klipu je mimo dĺžky média.')
      }
    },
    onError: () => setError('Súbor sa nepodarilo načítať. Skontroluj odkaz alebo otvor zdroj.'),
  }
  return <>
    {clip.presentation === 'audio'
      ? <audio {...events} ref={attachMedia} />
      : <video {...events} ref={attachMedia} playsInline disablePictureInPicture />}
    {!pending && <button type="button" className="button quiz-secondary" onClick={() => {
      if (media.current?.paused) play()
      else media.current?.pause()
    }}>
      {playing ? 'Pozastaviť ukážku' : 'Prehrať ukážku'}
    </button>}
    {timer && <button type="button" className="button button-primary" disabled={timer.disabled} onClick={() => {
      const started = media.current?.paused ? media.current : null
      play()
      void timer.start().then((ok) => { if (!ok && started === media.current) started?.pause() })
    }}>{timer.label ?? 'Spustiť časovač a prehrať tu'}</button>}
    {!pending && error && <p role="alert" className="quiz-error">{error}</p>}
  </>
}

function YouTubeClip({ clip, id, autoPlay }: { clip: PlayableClip; id: string; autoPlay: boolean }) {
  const mount = useRef<HTMLDivElement>(null)
  const player = useRef<YouTubePlayer | null>(null)
  const [manualEnabled, setManualEnabled] = useState(false)
  const enabled = autoPlay || manualEnabled
  const [ready, setReady] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [error, setError] = useState('')
  const { start, end } = clip

  useEffect(() => {
    const container = mount.current
    if (!enabled || !container) return
    let active = true
    const unavailable = () => {
      if (active) setError('Video sa v kvíze nedá prehrať. Skús otvoriť zdroj v novej karte.')
    }
    const timeout = window.setTimeout(unavailable, 15000)
    void loadYouTube().then((api) => {
      if (!active) return
      const iframe = document.createElement('iframe')
      const embed = new URL(`https://www.youtube-nocookie.com/embed/${id}`)
      embed.search = new URLSearchParams({
        enablejsapi: '1', origin: window.location.origin, controls: '0', disablekb: '1', fs: '0',
        playsinline: '1', start: String(Math.floor(start)), end: String(Math.ceil(end)),
      }).toString()
      iframe.title = 'Prehrávač hudobnej ukážky YouTube'
      iframe.allow = 'autoplay; encrypted-media'
      iframe.referrerPolicy = 'strict-origin-when-cross-origin'
      iframe.src = embed.href
      container.append(iframe)
      player.current = new api.Player(iframe, {
        events: {
          onReady: ({ target }) => {
            if (!active) return
            window.clearTimeout(timeout)
            target.cueVideoById({ videoId: id, startSeconds: start, endSeconds: end })
            setError('')
            setReady(true)
          },
          onStateChange: ({ data, target }) => {
            if (!active) return
            setPlaying(data === 1 || data === 3)
            if (data === 1 && target.getCurrentTime() >= end) target.pauseVideo()
          },
          onError: () => {
            if (active) {
              setPlaying(false)
              unavailable()
            }
          },
          onAutoplayBlocked: () => {
            if (active) {
              setPlaying(false)
              setError('Prehliadač prehrávanie zablokoval. Ťukni na „Prehrať ukážku“ alebo priamo na video.')
            }
          },
        },
      })
    }).catch(unavailable)
    return () => {
      active = false
      window.clearTimeout(timeout)
      player.current?.destroy()
      player.current = null
      container.replaceChildren()
    }
  }, [enabled, id, start, end])

  useEffect(() => {
    if (autoPlay && ready) player.current?.loadVideoById({ videoId: id, startSeconds: start, endSeconds: end })
  }, [autoPlay, ready, id, start, end])

  useEffect(() => {
    if (!playing) return
    const timer = window.setInterval(() => {
      if (player.current && player.current.getCurrentTime() >= end) player.current.pauseVideo()
    }, 50)
    return () => window.clearInterval(timer)
  }, [playing, end])

  return <>
    {!enabled ? <button type="button" className="button quiz-secondary" onClick={() => setManualEnabled(true)}>
      Načítať prehrávač YouTube
    </button> : <>
      <div ref={mount} className={`game-youtube${clip.presentation === 'audio' ? ' game-youtube-compact' : ''}`} />
      <button type="button" className="button quiz-secondary" disabled={!ready} onClick={() => {
        if (playing) player.current?.pauseVideo()
        else {
          setError('')
          player.current?.loadVideoById({ videoId: id, startSeconds: start, endSeconds: end })
        }
      }}>{playing ? 'Zastaviť ukážku' : ready ? 'Prehrať ukážku' : 'Načítavam YouTube…'}</button>
    </>}
    {error && <p role="alert" className="quiz-error">{error}</p>}
  </>
}
