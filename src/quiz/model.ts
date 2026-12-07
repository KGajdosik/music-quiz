export type PlaybackStage = 'duringQuestion' | 'afterReveal'
export type Presentation = 'audio' | 'video'
export const defaultClipSeconds = 15

export type QuizQuestion = {
  id: string
  order: number
  round?: number
  category?: string
  prompt: string
  options: string[]
  correctIndexes: number[]
  timeLimitSeconds: number
  points: number
  speedBonus: boolean
  presenterNote?: string
  media?: {
    provider: 'youtube' | 'direct' | 'none'
    url?: string
    startSeconds?: number
    endSeconds?: number
    playbackStage: PlaybackStage
    presentation: Presentation
    guidance?: string
  }
}

export type Quiz = { id: string; title: string; questions: QuizQuestion[] }

export type QuestionDraft = {
  id: string
  sourceRow?: number
  prompt: string
  options: string[]
  correctIndexes: number[]
  time: string
  round: string
  category: string
  note: string
  speedBonus: boolean
  url: string
  start: string
  end: string
  stage: PlaybackStage
  presentation: Presentation
  guidance: string
}

export function newQuestion(): QuestionDraft {
  return {
    id: crypto.randomUUID(), prompt: '', options: ['', ''], correctIndexes: [],
    time: '20', round: '', category: '', note: '', speedBonus: false,
    url: '', start: '', end: '', stage: 'duringQuestion', presentation: 'video', guidance: '',
  }
}

export function editQuestion(question: QuizQuestion): QuestionDraft {
  const { media } = question
  return {
    id: question.id, prompt: question.prompt, options: question.options,
    correctIndexes: question.correctIndexes, time: String(question.timeLimitSeconds),
    round: String(question.round ?? ''), category: question.category ?? '',
    note: question.presenterNote ?? '', speedBonus: question.speedBonus,
    url: media?.url ?? '', start: String(media?.startSeconds ?? ''),
    end: String(media?.endSeconds ?? ''), stage: media?.playbackStage ?? 'duringQuestion',
    presentation: media?.presentation ?? 'video', guidance: media?.guidance ?? '',
  }
}

export function mediaKind(value: string): 'none' | 'youtube' | 'direct' | 'search' | 'invalid' {
  if (!value.trim()) return 'none'
  if (!URL.canParse(value.trim())) return 'invalid'
  const url = new URL(value.trim())
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return 'invalid'
  const host = url.hostname.replace(/^(www\.|m\.|music\.)/, '')
  if (['youtube.com', 'youtube-nocookie.com', 'youtu.be'].includes(host)) {
    if (host === 'youtube.com' && /^\/(results|search)\/?$/.test(url.pathname)) return 'search'
    return youtubeId(url) ? 'youtube' : 'invalid'
  }
  return /\.(mp4|webm|mp3|ogg|wav|m4a)$/i.test(url.pathname) ? 'direct' : 'invalid'
}

export function youtubeId(url: URL): string | undefined {
  const host = url.hostname.replace(/^(www\.|m\.|music\.)/, '')
  if (!['youtube.com', 'youtube-nocookie.com', 'youtu.be'].includes(host)) return
  const id = host === 'youtu.be'
    ? url.pathname.match(/^\/([^/]+)\/?$/)?.[1]
    : url.pathname === '/watch'
      ? url.searchParams.get('v')
      : url.pathname.match(/^\/(?:embed|shorts|live)\/([^/]+)\/?$/)?.[1]
  if (id && /^[\w-]{11}$/.test(id)) return id
}

export function seconds(value: string): number | undefined {
  const text = value.trim().replace(',', '.')
  if (/^\d+(?:\.\d+)?$/.test(text) && Number.isFinite(Number(text))) return Number(text)
  const match = /^(\d+):([0-5]\d(?:\.\d+)?)$/.exec(text)
  if (match) {
    const result = Number(match[1]) * 60 + Number(match[2])
    if (Number.isFinite(result)) return result
  }
}

export function validateQuestion(draft: QuestionDraft, order: number) {
  const errors: string[] = []
  const warnings: string[] = []
  const prompt = draft.prompt.trim()
  const slots = draft.options.flatMap((text, index) => text.trim() ? [{ text: text.trim(), index }] : [])
  const options = slots.map(({ text }) => text)
  const correctIndexes = draft.correctIndexes.map((index) => slots.findIndex((slot) => slot.index === index))
  const parsedTime = seconds(draft.time)
  const timeLimitSeconds = parsedTime ?? 20
  const round = draft.round.trim() ? Number(draft.round) : undefined
  const startSeconds = seconds(draft.start)
  const endSeconds = seconds(draft.end)
  const url = draft.url.trim()
  const kind = mediaKind(url)

  if (!prompt || prompt.length > 300) errors.push('Otázka musí mať 1 až 300 znakov.')
  if (options.length < 2 || options.length > 8) errors.push('Zadaj 2 až 8 možností.')
  if (new Set(options.map((text) => text.normalize('NFC').toLocaleLowerCase('sk'))).size !== options.length) {
    errors.push('Možnosti sa opakujú.')
  }
  if (!correctIndexes.length || correctIndexes.includes(-1)) errors.push('Označ platnú správnu odpoveď.')
  if (correctIndexes.length > 1) warnings.push('Otázka má viac správnych odpovedí.')
  if (draft.time.trim() && (parsedTime === undefined || !Number.isSafeInteger(parsedTime) || parsedTime < 1)) {
    errors.push('Čas na odpoveď musí byť kladný celý počet sekúnd.')
  }
  if (round !== undefined && (!Number.isSafeInteger(round) || round < 1)) errors.push('Kolo musí byť kladné celé číslo.')
  if ((draft.start.trim() && startSeconds === undefined) || (draft.end.trim() && endSeconds === undefined)
    || (endSeconds !== undefined && endSeconds <= (startSeconds ?? 0))) {
    errors.push('Zadaj platný začiatok a koniec klipu; koniec musí byť neskôr.')
  }
  if (!draft.time.trim()) warnings.push('Chýba čas na odpoveď; použije sa 20 sekúnd.')
  if (!draft.category.trim()) warnings.push('Chýba kategória.')
  if (!draft.note.trim()) warnings.push('Chýba poznámka pre hostiteľa.')
  if (kind === 'none') warnings.push('Chýba priamy odkaz na klip.')
  if (kind === 'search') warnings.push('Odkaz vedie na vyhľadávanie YouTube. Vyber priamy odkaz na oficiálny klip.')
  if (kind === 'invalid') warnings.push('Odkaz nie je rozpoznaný ako priamy odkaz na klip.')
  if ((kind === 'youtube' || kind === 'direct') && (startSeconds === undefined || endSeconds === undefined)) {
    warnings.push(`Časový rozsah klipu nie je úplný. Chýbajúci začiatok bude 0 s; ak chýba koniec, ukážka potrvá najviac ${defaultClipSeconds} s.`)
  }

  const question: QuizQuestion | undefined = errors.length ? undefined : {
    id: draft.id, order, prompt, options, correctIndexes, timeLimitSeconds, round,
    category: draft.category.trim() || undefined, presenterNote: draft.note.trim() || undefined,
    points: 1000, speedBonus: draft.speedBonus,
    media: url || draft.guidance || startSeconds !== undefined || endSeconds !== undefined
      || draft.stage !== 'duringQuestion' || draft.presentation !== 'video'
      ? {
          provider: kind === 'youtube' || kind === 'direct' ? kind : 'none',
          url: url || undefined, startSeconds, endSeconds, playbackStage: draft.stage,
          presentation: draft.presentation, guidance: draft.guidance.trim() || undefined,
        }
      : undefined,
  }
  return { errors, warnings, question }
}
