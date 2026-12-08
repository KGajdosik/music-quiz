import { useEffect, useState, type FormEvent } from 'react'
import { audioStorage, audioStorageConfigured } from './audioStorage'

export function MediaUpload({ kind, onUploaded, uploading, setUploading }: {
  kind: 'audio' | 'video'
  onUploaded: (url: string) => void
  uploading: boolean
  setUploading: (uploading: boolean) => void
}) {
  const [open, setOpen] = useState(false)
  const [signedIn, setSignedIn] = useState<boolean>()
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const video = kind === 'video'

  useEffect(() => {
    if (!open) return
    let active = true
    let unsubscribe: (() => void) | undefined
    void audioStorage().then((client) => {
      if (!active) return
      const { data } = client.auth.onAuthStateChange((_event, session) => setSignedIn(!!session))
      unsubscribe = () => data.subscription.unsubscribe()
    }).catch(() => { if (active) setError('Úložisko sa nepodarilo načítať. Skontroluj konfiguráciu.') })
    return () => { active = false; unsubscribe?.() }
  }, [open])

  async function sendLink(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const client = await audioStorage()
      const redirect = new URL(window.location.pathname, window.location.origin)
      const { error } = await client.auth.signInWithOtp({
        email: email.trim(), options: { shouldCreateUser: false, emailRedirectTo: redirect.href },
      })
      if (error) throw error
      setNotice('Ak je účet schválený, príde ti prihlasovací odkaz. Otvor ho v novej karte toho istého prehliadača.')
    } catch {
      setError('Odkaz sa nepodarilo odoslať. Použi schválený e-mail alebo to skús neskôr.')
    } finally {
      setBusy(false)
    }
  }

  async function upload(file: File) {
    setUploading(true)
    setNotice('')
    setError('')
    try {
      const [client, { uploadQuizMedia }] = await Promise.all([audioStorage(), import('./supabaseAudio')])
      onUploaded(await uploadQuizMedia(client, file, kind))
      setNotice(`${video ? 'Video je nahraté' : 'Zvuk je nahratý'}. Ulož kvíz, aby sa odkaz zachoval.`)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Súbor sa nepodarilo nahrať.')
    } finally {
      setUploading(false)
    }
  }

  if (!audioStorageConfigured) return null
  return <details onToggle={(event) => { if (event.currentTarget.open) setOpen(true) }}>
    <summary>{video ? 'Nahrať video súbor' : 'Nahrať zvukový súbor'}</summary>
    <p className="quiz-muted">Súbor si môže prehrať každý s odkazom. Nahraj iba súbor, ktorý smieš zdieľať.</p>
    {signedIn === undefined && !error && <p role="status">Overujem prístup k úložisku…</p>}
    {signedIn === false && <form onSubmit={(event) => void sendLink(event)}>
      <label>Schválený e-mail hostiteľa
        <input type="email" required value={email} onChange={(event) => setEmail(event.target.value)} />
      </label>
      <button className="button quiz-secondary" disabled={busy}>Poslať prihlasovací odkaz</button>
    </form>}
    {signedIn && <>
      <label>{video ? 'Video súbor (MP4 alebo WebM, max. 10 MB)' : 'Zvukový súbor (MP3, WAV, M4A alebo OGG, max. 10 MB)'}
        <input type="file" accept={video ? '.mp4,.webm' : '.mp3,.wav,.m4a,.ogg'} disabled={uploading} onChange={(event) => {
          const file = event.currentTarget.files?.[0]
          event.currentTarget.value = ''
          if (file) void upload(file)
        }} />
      </label>
      <button type="button" className="button quiz-secondary" disabled={uploading} onClick={() => {
        setError('')
        setNotice('')
        void audioStorage().then(async (client) => {
          const { error } = await client.auth.signOut({ scope: 'local' })
          if (error) throw error
        }).catch(() => setError('Odhlásenie z úložiska sa nepodarilo.'))
      }}>Odhlásiť z úložiska</button>
    </>}
    {notice && <p role="status">{notice}</p>}
    {error && <p role="alert" className="quiz-error">{error}</p>}
  </details>
}
