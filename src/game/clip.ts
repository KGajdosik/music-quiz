import { defaultClipSeconds, mediaKind, type QuizQuestion } from '../quiz/model'
import type { Phase } from './game'

export type LiveClip = {
  stage: NonNullable<QuizQuestion['media']>['playbackStage']
  presentation: NonNullable<QuizQuestion['media']>['presentation']
} & ({ provider: 'none' } | {
  provider: 'youtube' | 'direct'; url: string; start: number; end: number
})

export function liveClip(media: QuizQuestion['media'], stage: LiveClip['stage']): LiveClip | undefined {
  if (!media) return
  const { presentation } = media
  const url = media.url ?? ''
  const provider = mediaKind(url)
  if ((provider === 'youtube' ? 'afterReveal' : media.playbackStage) !== stage) return
  const start = media.startSeconds ?? 0
  const end = media.endSeconds ?? start + defaultClipSeconds
  if ((provider === 'youtube' || provider === 'direct') && Number.isFinite(start) && start >= 0
    && Number.isFinite(end) && end > start) {
    return { provider, stage, presentation, url: new URL(url).href, start, end }
  }

  return { provider: 'none', stage, presentation }
}

export function clipForPhase(question: QuizQuestion | undefined, phase: Phase) {
  if (phase === 'preview' || phase === 'answering') return liveClip(question?.media, 'duringQuestion')
  if (phase === 'revealed') return liveClip(question?.revealMedia ?? question?.media, 'afterReveal')
}
