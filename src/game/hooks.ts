import { useEffect, useState } from 'react'
import { onDisconnect, onValue, push, ref, remove, set } from 'firebase/database'
import { roomDatabase, roomRef } from './rooms'

type Reading<T> = { value: T | null; loading: boolean; error: string }
const waiting = { value: null, loading: true, error: '' }

export function useRoomValue<T>(code: string, path: string, enabled = true): Reading<T> {
  const [result, setResult] = useState<Reading<T> & { key: string }>()
  const key = `${code}/${path}`
  useEffect(() => {
    if (!enabled) return
    return onValue(roomRef(code, path),
      (snapshot) => setResult({ key, value: snapshot.val(), loading: false, error: '' }),
      () => setResult({ key, value: null, loading: false, error: 'Údaje miestnosti nie sú dostupné.' }),
    )
  }, [code, enabled, key, path])
  return enabled && result?.key === key ? result : waiting
}

export function useConnection() {
  const [connected, setConnected] = useState(false)
  const [offset, setOffset] = useState<number | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    const db = roomDatabase()
    const failed = () => setError('Nepodarilo sa zistiť stav pripojenia.')
    const stopConnection = onValue(ref(db, '.info/connected'), (snapshot) => setConnected(snapshot.val() === true), failed)
    const stopOffset = onValue(ref(db, '.info/serverTimeOffset'), (snapshot) => setOffset(snapshot.val()), failed)
    return () => { stopConnection(); stopOffset() }
  }, [])
  return { connected, offset, error }
}

export function useExpired(expiresAt: number | undefined, offset: number | null) {
  const [expiredAt, setExpiredAt] = useState<number>()
  useEffect(() => {
    if (expiresAt === undefined || offset === null) return
    const timer = window.setTimeout(() => setExpiredAt(expiresAt), Math.max(0, expiresAt - (Date.now() + offset)))
    return () => window.clearTimeout(timer)
  }, [expiresAt, offset])
  return expiresAt !== undefined && expiresAt === expiredAt
}

export function usePresence(code: string, uid: string, connected: boolean) {
  const [error, setError] = useState('')
  useEffect(() => {
    if (!connected) return
    const connection = push(roomRef(code, `presence/${uid}`))
    const disconnected = onDisconnect(connection)
    let active = true
    void disconnected.remove().then(async () => {
      if (!active) return
      await set(connection, true)
      if (active) setError('')
    }).catch(() => {
      if (active) setError('Nepodarilo sa zobraziť stav hráča.')
    })
    return () => {
      active = false
      void remove(connection).catch(() => console.warn('Nepodarilo sa vymazať stav pripojenia hráča.'))
    }
  }, [code, connected, uid])
  return error
}
