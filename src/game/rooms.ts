import { signInAnonymously } from 'firebase/auth'
import { get, ref, remove, runTransaction, serverTimestamp, set, type Database } from 'firebase/database'
import { auth, database } from '../firebase'
import type { Quiz } from '../quiz/model'
import {
  advanceGame, initialState, makeRoomCode, roomCodePattern, roomLifetimeMs,
  type Answer, type GameState, type HostAction, type LiveGame, type PrivateQuiz, type Profile, type RoomMeta,
} from './game'

let signingIn: Promise<string> | undefined
export type RoomAction = HostAction | 'next-and-open' | 'next-and-open-clip-audio' | 'next-and-open-clip-video'

export function roomDatabase(): Database {
  if (!database) throw new Error('Živé miestnosti vyžadujú nastavenie Firebase.')
  return database
}

export async function roomIdentity() {
  if (!auth) throw new Error('Živé miestnosti vyžadujú nastavenie Firebase.')
  const instance = auth
  await instance.authStateReady()
  if (instance.currentUser) return instance.currentUser.uid
  signingIn ??= signInAnonymously(instance).then(({ user }) => user.uid).finally(() => { signingIn = undefined })
  return signingIn
}

export function roomRef(code: string, path = '') {
  if (!roomCodePattern.test(code)) throw new Error('Zadaj platný osemmiestny kód miestnosti.')
  return ref(roomDatabase(), `rooms/${code}${path ? `/${path}` : ''}`)
}

export async function createRoom(quiz: Quiz, questions: Quiz['questions'], speedBonus: boolean, now: number) {
  if (!questions.length) throw new Error('Vyber aspoň jednu otázku.')
  const hostUid = await roomIdentity()
  const code = makeRoomCode()
  await set(roomRef(code), {
    meta: {
      hostUid, title: quiz.title.trim().slice(0, 200), questionCount: questions.length,
      createdAt: serverTimestamp(), expiresAt: Math.trunc(now) + roomLifetimeMs,
    },
    private: JSON.parse(JSON.stringify({ questions, speedBonus })),
    live: { state: initialState },
  })
  return code
}

export async function joinRoom(code: string, uid: string, name: string) {
  const meta = (await get(roomRef(code, 'meta'))).val() as RoomMeta | null
  if (!meta) throw new Error('Miestnosť neexistuje alebo ju hostiteľ zatvoril.')
  if (meta.hostUid === uid) throw new Error('Tento prehliadač už je hostiteľom miestnosti. Na hranie použi iný prehliadač alebo zariadenie.')
  const profileRef = roomRef(code, `profiles/${uid}`)
  const existing = (await get(profileRef)).val() as Profile | null
  if (existing) return existing
  const profile = { name: name.trim() }
  if (!profile.name || profile.name.length > 24) throw new Error('Zadaj prezývku s 1 až 24 znakmi.')
  await set(profileRef, profile)
  return profile
}

export async function storeAnswer(code: string, uid: string, questionId: string, mask: number) {
  await set(roomRef(code, `answers/${questionId}/${uid}`), { mask, at: serverTimestamp() })
}

export async function updateGame(
  code: string, state: GameState, quiz: PrivateQuiz, action: RoomAction, shareNote = false,
) {
  let expectedRevision = state.revision
  const liveRef = roomRef(code, 'live')
  const commit = async (action: HostAction, answers?: Record<string, Answer>) => {
    const result = await runTransaction(liveRef, (live: LiveGame | null) => {
      if (!live || live.state.revision !== expectedRevision) return
      const next = advanceGame(live, quiz, action, 0, answers, shareNote)
      if (!next) return
      if (live.state.phase === 'preview' && next.state.phase === 'answering') {
        return { ...next, state: { ...next.state, openedAt: serverTimestamp() } }
      }
      return next
    }, { applyLocally: false })
    if (!result.committed) throw new Error('Stav hry sa zmenil. Skontroluj aktuálnu otázku a skús znova.')
  }

  if (action === 'next-and-open' || action === 'next-and-open-clip-audio' || action === 'next-and-open-clip-video') {
    await commit('question')
    expectedRevision += 1
    return commit(action === 'next-and-open-clip-audio' ? 'open-clip-audio'
      : action === 'next-and-open-clip-video' ? 'open-clip-video' : 'open')
  }

  const revealing = action === 'reveal' || action === 'reveal-with-clip'
  if ((revealing || action === 'finish') && state.phase === 'answering') {
    await commit('lock')
    expectedRevision += 1
  }
  const answers = revealing && state.question
    ? (await get(roomRef(code, `answers/${state.question.id}`))).val() as Record<string, Answer> | null
    : null
  await commit(action, answers ?? undefined)
}

export function deleteRoom(code: string) {
  return remove(roomRef(code))
}
