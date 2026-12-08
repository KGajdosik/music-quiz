import { describe, expect, it } from 'vitest'
import { advanceGame, initialState, makeRoomCode, roomLifetimeMs, type GameState, type LiveGame, type PrivateQuiz } from './game'

const emulatorEnabled = import.meta.env.VITE_RUN_FIREBASE_TESTS === '1'
const namespace = 'demo-family-music-quiz-default-rtdb'
const timestamp = { '.sv': 'timestamp' }

async function identity(): Promise<{ localId: string; idToken: string }> {
  const response = await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-api-key', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ returnSecureToken: true }),
  })
  if (!response.ok) throw new Error(`Auth emulator returned ${response.status}`)
  return response.json()
}

async function database(code: string, path: string, token?: string, data?: unknown) {
  const url = new URL(`http://127.0.0.1:9000/rooms/${code}${path ? `/${path}` : ''}.json`)
  url.searchParams.set('ns', namespace)
  if (token) url.searchParams.set('auth', token)
  return fetch(url, data === undefined ? {} : { method: 'PUT', body: JSON.stringify(data) })
}

async function allowed(pending: Promise<Response>) {
  const response = await pending
  expect(response.status, await response.clone().text()).toBe(200)
  return response
}

async function denied(pending: Promise<Response>) {
  const response = await pending
  expect([401, 403], await response.clone().text()).toContain(response.status)
}

const quiz: PrivateQuiz = {
  speedBonus: false,
  questions: [{
    id: 'q1', order: 1, prompt: 'Kto?', options: ['Eva', 'Jan'], correctIndexes: [0],
    timeLimitSeconds: 30, points: 1000, speedBonus: false, presenterNote: 'Tajná poznámka',
  }],
}

async function setup(privateQuiz = quiz) {
  const [host, alice, bob, outsider] = await Promise.all([identity(), identity(), identity(), identity()])
  const code = makeRoomCode()
  const write = (live: LiveGame) => allowed(database(code, 'live', host.idToken, live))
  await allowed(database(code, '', host.idToken, {
    meta: { hostUid: host.localId, title: 'Skúška', questionCount: 1, createdAt: timestamp, expiresAt: Date.now() + roomLifetimeMs },
    private: privateQuiz, live: { state: initialState },
  }))
  return { code, host, alice, bob, outsider, write }
}

describe.skipIf(!emulatorEnabled)('Realtime Database authorization', () => {
  it('joins anonymously, locks one timely answer per UID, reveals scores, and deletes the room', async () => {
    const { code, host, alice, bob, outsider, write } = await setup()
    try {
      const profile = (id: string) => `profiles/${id}`
      const answer = (id: string) => `answers/q1/${id}`
      await denied(database(code, 'meta'))
      await denied(database(code, 'live', outsider.idToken))
      await denied(database(code, profile(bob.localId), alice.idToken, { name: 'Podvod' }))
      await allowed(database(code, profile(alice.localId), alice.idToken, { name: 'Alica' }))
      await allowed(database(code, profile(bob.localId), bob.idToken, { name: 'Boris' }))
      await denied(database(code, profile(alice.localId), alice.idToken, { name: 'Nové meno' }))
      await denied(database(code, '', alice.idToken))
      await denied(database(code, 'private', alice.idToken))
      await denied(database(code, 'live/scores', alice.idToken, { [alice.localId]: { points: 9000 } }))
      await denied(database(code, 'live/state/phase', alice.idToken, 'finished'))
      const prefix = advanceGame({ state: initialState }, quiz, 'question', 0)!
      await denied(database(code, 'live', host.idToken, {
        state: { ...prefix.state, question: { ...prefix.state.question, correctMask: 1 } },
      }))
      await write(prefix)
      const view = await (await allowed(database(code, 'live', alice.idToken))).json()
      expect(view.state.question).toEqual(prefix.state.question)
      expect(view.state.reveal).toBeUndefined()
      expect(JSON.stringify(view)).not.toContain('Tajná poznámka')
      await denied(database(code, answer(alice.localId), alice.idToken, { mask: 1, at: timestamp }))
      await denied(database(code, profile(outsider.localId), outsider.idToken, { name: 'Neskoro' }))
      const open = advanceGame(prefix, quiz, 'open', 0)!
      const opened = await (await allowed(database(code, 'live', host.idToken, {
        state: { ...open.state, openedAt: timestamp },
      }))).json() as LiveGame
      await denied(database(code, answer(alice.localId), alice.idToken, { mask: 1, at: opened.state.openedAt! - 1 }))
      await denied(database(code, answer(alice.localId), alice.idToken, { mask: 3, at: timestamp }))
      await denied(database(code, answer(bob.localId), alice.idToken, { mask: 1, at: timestamp }))
      await allowed(database(code, answer(alice.localId), alice.idToken, { mask: 1, at: timestamp }))
      await allowed(database(code, answer(bob.localId), bob.idToken, { mask: 2, at: timestamp }))
      await denied(database(code, answer(alice.localId), alice.idToken, { mask: 2, at: timestamp }))
      await denied(database(code, answer(bob.localId), alice.idToken))
      const own = await (await allowed(database(code, answer(alice.localId), alice.idToken))).json()
      expect(own.mask).toBe(1)
      const locked = advanceGame(opened, quiz, 'lock', 0)!
      await write(locked)
      const receipts = await (await allowed(database(code, 'answers/q1', host.idToken))).json()
      await write(advanceGame(locked, quiz, 'reveal', 0, receipts, true)!)
      const final = await (await allowed(database(code, 'live', bob.idToken))).json()
      expect(final.state.reveal).toEqual({ mask: 1, note: 'Tajná poznámka' })
      expect(final.scores[alice.localId].points).toBe(1000)
      expect(final.scores[bob.localId]).toBeUndefined()
      await denied(database(code, '', bob.idToken, null))
    } finally {
      await allowed(database(code, '', host.idToken, null))
    }
    expect(await (await allowed(database(code, 'meta', alice.idToken))).json()).toBeNull()
  })

  it('denies answers after the server deadline even while phase still says answering', async () => {
    const quick = { ...quiz, questions: [{ ...quiz.questions[0], timeLimitSeconds: 1 }] }
    const { code, host, alice, write } = await setup(quick)
    try {
      await allowed(database(code, `profiles/${alice.localId}`, alice.idToken, { name: 'Alica' }))
      const preview = advanceGame({ state: initialState }, quick, 'question', 0)!
      await write(preview)
      const opening: GameState = advanceGame(preview, quick, 'open', 0)!.state
      await allowed(database(code, 'live', host.idToken, { state: { ...opening, openedAt: timestamp } }))
      await new Promise((resolve) => setTimeout(resolve, 1100))
      await denied(database(code, `answers/q1/${alice.localId}`, alice.idToken, { mask: 1, at: timestamp }))
    } finally {
      await allowed(database(code, '', host.idToken, null))
    }
  })

  it('keeps a post-reveal clip private and rejects invalid phases, ranges and player edits', async () => {
    const url = 'https://example.com/answer.mp4'
    const withClip: PrivateQuiz = { ...quiz, questions: [{ ...quiz.questions[0], media: {
      provider: 'direct', url, playbackStage: 'afterReveal', presentation: 'video', startSeconds: 3, endSeconds: 7,
    } }] }
    const { code, host, alice, write } = await setup(withClip)
    try {
      await allowed(database(code, `profiles/${alice.localId}`, alice.idToken, { name: 'Alica' }))
      const preview = advanceGame({ state: initialState }, withClip, 'question', 0)!
      const clip = { provider: 'direct', url, stage: 'afterReveal', presentation: 'video', start: 3, end: 7 }
      await denied(database(code, 'live', host.idToken, { state: { ...preview.state, clip } }))
      await denied(database(code, 'live', host.idToken, { state: { ...preview.state, clip: {
        ...clip, provider: 'youtube', url: 'https://youtu.be/M7lc1UVf-VE', stage: 'duringQuestion',
      } } }))
      await write(preview)
      expect(await (await allowed(database(code, 'live', alice.idToken))).text()).not.toContain(url)
      const open = advanceGame(preview, withClip, 'open', 0)!
      const opened = await (await allowed(database(code, 'live', host.idToken, {
        state: { ...open.state, openedAt: timestamp },
      }))).json() as LiveGame
      const lock = advanceGame(opened, withClip, 'lock', 0)!
      await write(lock)
      const reveal = advanceGame(lock, withClip, 'reveal', 0)!
      await write(reveal)
      expect(await (await allowed(database(code, 'live/state/clip', alice.idToken))).json()).toBeNull()
      const playing = advanceGame(reveal, withClip, 'clip-video', 0)!
      for (const invalid of [{ ...clip, end: 2 }, { ...clip, url: 'javascript:alert(1)' }]) {
        await denied(database(code, 'live', host.idToken, { state: { ...playing.state, clip: invalid } }))
      }
      await denied(database(code, 'live', alice.idToken, playing))
      await write(playing)
      const visible = await (await allowed(database(code, 'live/state/clip', alice.idToken))).json()
      expect(visible).toEqual(clip)
      const stopped = advanceGame(playing, withClip, 'clip-stop', 0)!
      await denied(database(code, 'live', alice.idToken, stopped))
      await write(stopped)
      expect(await (await allowed(database(code, 'live/state/clip', alice.idToken))).json()).toBeNull()
    } finally {
      await allowed(database(code, '', host.idToken, null))
    }
  })
})
