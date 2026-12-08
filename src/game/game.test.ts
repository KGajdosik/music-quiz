import { describe, expect, it } from 'vitest'
import type { QuizQuestion } from '../quiz/model'
import { liveClip } from './clip'
import { advanceGame, initialState, pointsForAnswer, rankPlayers } from './game'

const question: QuizQuestion = {
  id: 'q1', order: 1, prompt: 'Ktoré možnosti?', options: ['a', 'b', 'c'],
  correctIndexes: [0, 2], timeLimitSeconds: 20, points: 1000, speedBonus: true, presenterNote: 'Súkromná poznámka',
}

describe('game progression', () => {
  it('publishes only the question until reveal, then scores once and shares a note only if enabled', () => {
    const quiz = { questions: [question], speedBonus: true }
    const preview = advanceGame({ state: initialState }, quiz, 'question', 0)!
    expect(preview.state.question).toEqual({ id: 'q1', prompt: question.prompt, options: question.options, time: 20, multi: true, maxMask: 7 })
    const answering = advanceGame(preview, quiz, 'open', 5000)!
    expect(advanceGame(answering, quiz, 'reveal', 0)).toBeUndefined()
    const locked = advanceGame(answering, quiz, 'lock', 0)!
    const receipts = { eva: { mask: 5, at: 15000 }, jan: { mask: 1, at: 6000 } }
    const revealed = advanceGame(locked, quiz, 'reveal', 0, receipts)!
    expect(revealed.state.reveal).toEqual({ mask: 5 })
    expect(revealed.scores).toEqual({ eva: { points: 1250, correct: 1, responseMs: 10000 } })
    expect(advanceGame(revealed, quiz, 'reveal', 0, receipts)).toBeUndefined()
    expect(advanceGame(locked, quiz, 'reveal', 0, receipts, true)?.state.reveal?.note).toBe(question.presenterNote)
    expect(advanceGame(revealed, quiz, 'finish', 0)?.state.question).toBeUndefined()
  })

  it('excludes late, early and partial multi-select answers and honors the speed setting', () => {
    expect(pointsForAnswer(question, { mask: 5, at: 10000 }, 5000, false)).toBe(1000)
    expect(pointsForAnswer(question, { mask: 5, at: 25000 }, 5000, true)).toBe(0)
    expect(pointsForAnswer(question, { mask: 5, at: 4999 }, 5000, true)).toBe(0)
    expect(pointsForAnswer(question, { mask: 1, at: 5000 }, 5000, true)).toBe(0)
  })

  it.each(['duringQuestion', 'afterReveal'] as const)('publishes the %s clip only on host command in its selected phase', (playbackStage) => {
    const url = 'https://example.com/song.mp3'
    const quiz = { questions: [{ ...question, media: {
      provider: 'direct' as const, url, startSeconds: 4.25, endSeconds: 9.75, playbackStage,
      presentation: 'audio' as const, guidance: 'Never publish these notes',
    } }], speedBonus: false }
    const preview = advanceGame({ state: initialState }, quiz, 'question', 0)!
    const open = advanceGame(preview, quiz, 'open', 1)!
    const lock = advanceGame(open, quiz, 'lock', 0)!
    const reveal = advanceGame(lock, quiz, 'reveal', 0)!
    const clip = { provider: 'direct', url, start: 4.25, end: 9.75, stage: playbackStage, presentation: 'audio' }
    const eligible = playbackStage === 'duringQuestion' ? preview : reveal
    const ineligible = playbackStage === 'duringQuestion' ? reveal : preview
    expect(eligible.state.clip).toBeUndefined()
    expect(advanceGame(ineligible, quiz, 'clip-audio', 0)).toBeUndefined()
    const playing = advanceGame(eligible, quiz, 'clip-audio', 0)!
    expect(playing.state.clip).toEqual(clip)
    expect(advanceGame(playing, quiz, 'clip-stop', 0)?.state).toEqual({
      ...eligible.state, revision: playing.state.revision + 1,
    })
    if (playbackStage === 'duringQuestion') {
      expect(advanceGame(eligible, quiz, 'open-clip-video', 5000)?.state).toEqual({
        ...eligible.state, revision: eligible.state.revision + 1, phase: 'answering', openedAt: 5000,
        clip: { ...clip, presentation: 'video' },
      })
      expect(advanceGame(playing, quiz, 'open-clip-video', 5000)).toBeUndefined()
      const answering = advanceGame(playing, quiz, 'open', 1)!
      expect(answering.state.clip).toEqual(clip)
      expect(advanceGame(answering, quiz, 'lock', 0)?.state.clip).toBeUndefined()
    } else {
      expect(advanceGame(preview, quiz, 'open-clip-audio', 5000)).toBeUndefined()
      expect(advanceGame(playing, quiz, 'leaderboard', 0)?.state.clip).toBeUndefined()
    }
  })

  it('defaults incomplete ranges and does not publish a search or invalid source URL', () => {
    const media = { provider: 'youtube', playbackStage: 'duringQuestion', presentation: 'video', startSeconds: 6 } as const
    const legacy = { ...media, url: 'https://www.youtube.com/watch?v=M7lc1UVf-VE' }
    expect(liveClip(legacy, 'duringQuestion')).toBeUndefined()
    expect(liveClip(legacy, 'afterReveal')).toMatchObject({ provider: 'youtube', start: 6, end: 21 })
    expect(liveClip({ ...media, url: 'https://www.youtube.com/results?search_query=test' }, 'duringQuestion'))
      .toEqual({ provider: 'none', stage: 'duringQuestion', presentation: 'video' })
  })

  it('publishes separate sources for the same question without disclosing the reveal source early', () => {
    const quiz = { speedBonus: false, questions: [{ ...question,
      media: { provider: 'direct', url: 'https://example.com/first.mp3', playbackStage: 'duringQuestion', presentation: 'audio' },
      revealMedia: { provider: 'direct', url: 'https://example.com/second.mp3', playbackStage: 'afterReveal', presentation: 'audio' },
    }] } satisfies Parameters<typeof advanceGame>[1]
    const preview = advanceGame({ state: initialState }, quiz, 'question', 0)!
    const playing = advanceGame(preview, quiz, 'clip-audio', 0)!
    expect(playing.state.clip).toMatchObject({ url: 'https://example.com/first.mp3' })
    expect(JSON.stringify(playing)).not.toContain('second.mp3')
    const open = advanceGame(playing, quiz, 'open', 1)!
    const locked = advanceGame(open, quiz, 'lock', 0)!
    const revealed = advanceGame(locked, quiz, 'reveal', 0)!
    expect(advanceGame(revealed, quiz, 'clip-audio', 0)?.state.clip)
      .toMatchObject({ url: 'https://example.com/second.mp3' })
  })

  it('ranks by accuracy then reliable response time and preserves exact ties', () => {
    const profiles = { a: { name: 'A' }, b: { name: 'B' }, c: { name: 'C' }, d: { name: 'D' } }
    const scores = {
      a: { points: 2000, correct: 1, responseMs: 1 },
      b: { points: 2000, correct: 2, responseMs: 10 },
      c: { points: 2000, correct: 2, responseMs: 5 },
      d: { points: 2000, correct: 2, responseMs: 5 },
    }
    expect(rankPlayers(profiles, scores).map(({ uid, place }) => [uid, place])).toEqual([
      ['c', 1], ['d', 1], ['b', 3], ['a', 4],
    ])
  })
})
