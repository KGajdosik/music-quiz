import type { QuizQuestion } from '../quiz/model'
import { clipForPhase, type LiveClip } from './clip'

export const roomCodePattern = /^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{8}$/
export const roomLifetimeMs = 6 * 60 * 60 * 1000

export type RoomMeta = { hostUid: string; title: string; questionCount: number; createdAt: number; expiresAt: number }
export type Profile = { name: string }
export type Answer = { mask: number; at: number }
export type Scores = Record<string, { points: number; correct: number; responseMs: number }>
export type Phase = 'lobby' | 'preview' | 'answering' | 'locked' | 'revealed' | 'leaderboard' | 'finished'
export type PublicQuestion = {
  id: string; prompt: string; options: string[]; time: number; multi: boolean; maxMask: number
}
export type GameState = {
  phase: Phase; index: number; revision: number; question?: PublicQuestion
  openedAt?: number; reveal?: { mask: number; note?: string }; clip?: LiveClip
}
export type LiveGame = { state: GameState; scores?: Scores }
export type PrivateQuiz = { questions: QuizQuestion[]; speedBonus: boolean }
export type HostAction = 'question' | 'open' | 'open-clip-audio' | 'open-clip-video' | 'lock' | 'reveal' | 'leaderboard' | 'finish'
  | 'reveal-with-clip' | 'clip-video' | 'clip-audio' | 'clip-stop'

export const initialState: GameState = { phase: 'lobby', index: -1, revision: 0 }

export function makeRoomCode() {
  const alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'
  return Array.from(crypto.getRandomValues(new Uint8Array(8)), (value) => alphabet[value & 31]).join('')
}

export function inviteUrl(code: string, url: URL) {
  return new URL(`#join=${code}`, url).href
}

export function answerMask(indexes: number[]) {
  return indexes.reduce((mask, index) => mask | (1 << index), 0)
}

export function publicQuestion(question: QuizQuestion): PublicQuestion {
  return {
    id: question.id, prompt: question.prompt, options: question.options,
    time: question.timeLimitSeconds, multi: question.correctIndexes.length > 1,
    maxMask: (1 << question.options.length) - 1,
  }
}

export function answerDeadline(state: GameState): number | undefined {
  return state.openedAt === undefined || !state.question ? undefined : state.openedAt + state.question.time * 1000
}

export function pointsForAnswer(question: QuizQuestion, answer: Answer, openedAt: number, speedBonus: boolean) {
  const elapsed = answer.at - openedAt
  if (elapsed < 0 || elapsed >= question.timeLimitSeconds * 1000 || answer.mask !== answerMask(question.correctIndexes)) return 0
  const bonus = speedBonus && question.speedBonus
    ? Math.floor(500 * (1 - elapsed / (question.timeLimitSeconds * 1000))) : 0
  return question.points + bonus
}

export function rankPlayers(profiles: Record<string, Profile>, scores: Scores) {
  const entries = Object.entries(profiles).map(([uid, { name }]) => ({
    uid, name, ...(scores[uid] ?? { points: 0, correct: 0, responseMs: 0 }),
  }))
  const compare = (a: typeof entries[number], b: typeof entries[number]) =>
    b.points - a.points || b.correct - a.correct || a.responseMs - b.responseMs
  entries.sort((a, b) => compare(a, b) || a.name.localeCompare(b.name, 'sk'))
  let place = 0
  return entries.map((entry, index) => {
    if (index === 0 || compare(entries[index - 1], entry)) place = index + 1
    return { ...entry, place }
  })
}

export function advanceGame(
  live: LiveGame, quiz: PrivateQuiz, action: HostAction, openAt: number,
  answers: Record<string, Answer> = {}, shareNote = false,
): LiveGame | undefined {
  const { state } = live
  const revision = state.revision + 1
  switch (action) {
    case 'question': {
      if (!['lobby', 'revealed', 'leaderboard'].includes(state.phase)) return
      const index = state.index + 1
      const question = quiz.questions[index]
      if (!question) return
      return { ...live, state: { phase: 'preview', index, revision, question: publicQuestion(question) } }
    }
    case 'open':
      if (state.phase !== 'preview') return
      return { ...live, state: { ...state, revision, phase: 'answering', openedAt: openAt } }
    case 'open-clip-audio':
    case 'open-clip-video': {
      if (state.phase !== 'preview' || state.clip) return
      const clip = clipForPhase(quiz.questions[state.index], state.phase)
      if (clip?.provider !== 'direct') return
      return { ...live, state: { ...state, revision, phase: 'answering', openedAt: openAt,
        clip: { ...clip, presentation: action === 'open-clip-audio' ? 'audio' : 'video' } } }
    }
    case 'lock': {
      if (state.phase !== 'answering') return
      const locked: GameState = { ...state, revision, phase: 'locked' }
      delete locked.clip
      return { ...live, state: locked }
    }
    case 'reveal':
    case 'reveal-with-clip': {
      const question = quiz.questions[state.index]
      if (state.phase !== 'locked' || !question || state.openedAt === undefined) return
      const clip = action === 'reveal-with-clip' ? clipForPhase(question, 'revealed') : undefined
      if (action === 'reveal-with-clip' && (!clip || clip.provider === 'none')) return
      const openedAt = state.openedAt
      const scores = { ...live.scores }
      for (const [uid, answer] of Object.entries(answers)) {
        const points = pointsForAnswer(question, answer, openedAt, quiz.speedBonus)
        if (!points) continue
        const previous = scores[uid] ?? { points: 0, correct: 0, responseMs: 0 }
        scores[uid] = {
          points: previous.points + points,
          correct: previous.correct + 1,
          responseMs: previous.responseMs + (answer.at - openedAt),
        }
      }
      const reveal = {
        mask: answerMask(question.correctIndexes),
        ...(shareNote && question.presenterNote ? { note: question.presenterNote } : {}),
      }
      return { state: { ...state, revision, phase: 'revealed', reveal,
        ...(clip && { clip: { ...clip, presentation: clip.provider === 'youtube' ? 'video' : clip.presentation } }) }, scores }
    }
    case 'clip-video':
    case 'clip-audio': {
      if (state.clip) return
      const clip = clipForPhase(quiz.questions[state.index], state.phase)
      if (!clip || clip.provider === 'none' || (clip.provider === 'youtube' && action === 'clip-audio')) return
      return { ...live, state: { ...state, revision, clip: { ...clip, presentation: action === 'clip-audio' ? 'audio' : 'video' } } }
    }
    case 'clip-stop': {
      if (!state.clip) return
      const stopped = { ...state, revision }
      delete stopped.clip
      return { ...live, state: stopped }
    }
    case 'leaderboard':
      if (state.phase !== 'revealed') return
      return { ...live, state: { phase: 'leaderboard', revision, index: state.index } }
    case 'finish':
      if (!['lobby', 'preview', 'locked', 'revealed', 'leaderboard'].includes(state.phase)) return
      return { ...live, state: { phase: 'finished', revision, index: state.index } }
  }
}
