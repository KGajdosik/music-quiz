import type { Row, Sheet } from 'read-excel-file/browser'
import { mediaKind, newQuestion, type QuestionDraft } from './model'

export const columnFields = {
  prompt: 'Otázka', correct: 'Správna odpoveď', time: 'Čas na odpoveď', round: 'Kolo',
  category: 'Kategória', note: 'Poznámka pre hostiteľa', speed: 'Bonus za rýchlosť',
  number: 'Číslo otázky', url: 'Odkaz na klip', videoId: 'YouTube video ID',
  start: 'Začiatok klipu', end: 'Koniec klipu', range: 'Rozsah klipu',
  stage: 'Prehrať kedy', presentation: 'Zvuk alebo video', guidance: 'Pokyny k médiám',
}

export type ColumnField = keyof typeof columnFields
export type ColumnMap = Partial<Record<ColumnField, number>> & {
  answers: (number | undefined)[]
  correctMode: 'text' | 'positions'
}
export type SheetMapping = { sheet: string; headerIndex: number; columns: ColumnMap }

const aliases: Record<ColumnField, string> = {
  prompt: 'otazka|znenie otazky|text otazky|question|question text',
  correct: 'spravna odpoved|spravne odpovede|correct answer|correct answer s|correct answers|correct answer position s|correct answer positions',
  time: 'cas|cas s|cas sek|casovy limit|cas na odpoved|time limit|time limit s|time limit seconds|time limit sec|time seconds|time s',
  round: 'kolo|round',
  category: 'kategoria|category',
  note: 'komentar pre prezentujuceho|komentar pre moderatora|poznamka pre hostitela|komentar|presenter note|trivia',
  speed: 'faster answers get more points|speed scoring|speed bonus|bonus za rychlost',
  number: 'cislo|c|poradie|otazka c|c otazky|cislo otazky|question no|question number|question id|no|id',
  url: 'youtube|youtube url|youtube link|youtube odkaz|youtube embed|youtube embed url|youtube video url|odkaz|odkaz na youtube|najdeny youtube odkaz|zdroj|link|url|video url|media url|direct url|official url|priama url|priamy odkaz|priamy youtube odkaz|odkaz na video|odkaz na klip|youtube vyhladavanie|youtube search url|youtube search link',
  videoId: 'youtube id|youtube video id|video id',
  start: 'start|start s|start sec|start seconds|clip start|clip start s|zaciatok|zaciatok s|zaciatok klipu|zaciatok klipu s|od|od s|od sekundy',
  end: 'end|end s|end sec|end seconds|clip end|clip end s|koniec|koniec s|koniec klipu|koniec klipu s|do|do s|do sekundy',
  range: 'clip range|clip timing|time range|casovy rozsah|cas ukazky|rozsah klipu|cas klipu|casovanie|casovanie klipu',
  stage: 'playback stage|stage|faza|faza prehravania|prehrat|prehranie|kedy prehrat|kedy prehrat ukazku|kedy pustit|prehrat kedy',
  presentation: 'presentation|presentation mode|media type|typ media|typ ukazky|rezim|rezim prehravania',
  guidance: 'media priprava|media|media pokyny|pokyny k mediam|pokyny na prehravanie|instrukcie|poznamka|poznamka k mediam|media guidance|media instructions',
}

const fields = Object.keys(columnFields) as ColumnField[]
const normalize = (value: string) => value.normalize('NFD').replace(/\p{M}/gu, '')
  .toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
const text = (value: Row[number] | undefined) => value == null ? '' : String(value).trim()
const questionText = (value: string) => value.normalize('NFC').trim()
const mediaSheets = ['prehravanie otazky', 'ahaslides youtube map', 'zdroje skladieb']

export function inferColumns(row: Row, sheet: string): ColumnMap {
  const headers = row.map((cell) => normalize(text(cell)))
  const answers: ColumnMap['answers'] = []
  let hasNumberedAnswers = false
  for (const [index, label] of headers.entries()) {
    const match = /^(?:odpoved|answer|option|moznost) ([a-h1-8])$/.exec(label)
    if (!match) continue
    const key = match[1]
    const numbered = /^[1-8]$/.test(key)
    hasNumberedAnswers ||= numbered
    const slot = numbered ? Number(key) - 1 : key.charCodeAt(0) - 97
    answers[slot] ??= index
  }
  const correctMode = hasNumberedAnswers || normalize(sheet) === 'sheet1' ? 'positions' : 'text'
  const columns: ColumnMap = { answers: Array.from(answers), correctMode }
  for (const field of fields) {
    const matches = aliases[field].split('|')
    const index = headers.findIndex((header) => matches.includes(header))
    if (index !== -1) columns[field] = index
  }
  return columns
}

export function usableMapping(columns: ColumnMap): boolean {
  const required = [columns.prompt, columns.correct, ...columns.answers.filter((index) => index !== undefined)]
  return required.length >= 4 && required.every((index) => index !== undefined)
    && new Set(required).size === required.length
}

export function detectMapping(sheets: Sheet[]): { mapping: SheetMapping; confident: boolean } {
  const ranked = [...sheets].sort((a, b) => sheetRank(a.sheet) - sheetRank(b.sheet))
  const candidates = ranked.flatMap(({ sheet, data }) => data.slice(0, 25).map((row, headerIndex) => ({
    sheet, headerIndex, columns: inferColumns(row, sheet),
  })))
  const matches = candidates.filter(({ columns, sheet }) => usableMapping(columns) && !mediaSheets.includes(normalize(sheet)))
  const preferred = matches.filter(({ sheet }) => sheetRank(sheet) < 2)
  const selected = preferred.find(({ sheet }) => sheetRank(sheet) === 0) ?? preferred[0] ?? matches[0]
  return {
    mapping: selected ?? candidates.find(({ sheet }) => !mediaSheets.includes(normalize(sheet))) ?? candidates[0]
      ?? { sheet: ranked[0]?.sheet ?? '', headerIndex: 0, columns: inferColumns([], '') },
    confident: selected !== undefined && (preferred.length === 1
      || (preferred.length > 1 && preferred.filter(({ sheet }) => sheetRank(sheet) === 0).length === 1)
      || matches.length === 1),
  }
}

function sheetRank(sheet: string) {
  const key = normalize(sheet)
  return key === 'otazky pre kahoot' ? 0 : key === 'sheet1' ? 1 : 2
}

function read(row: Row, index?: number) {
  return index === undefined ? '' : text(row[index])
}

function findCorrect(raw: string, options: string[], mode: ColumnMap['correctMode']) {
  if (!raw) return []
  if (mode === 'positions') {
    return [...new Set(raw.split(/[,;]/).map((part) => /^[1-8]$/.test(part.trim()) ? Number(part) - 1 : -1))]
  }
  const match = options.map((option, index) => ({ option, index }))
    .filter(({ option }) => option && questionText(option).toLocaleLowerCase('sk') === questionText(raw).toLocaleLowerCase('sk'))
  return match.length === 1 ? [match[0].index] : []
}

function timing(row: Row, index?: number): string {
  const value = index === undefined ? undefined : row[index]
  if (value instanceof Date && value.getUTCFullYear() <= 1900) {
    return String(value.getUTCHours() * 3600 + value.getUTCMinutes() * 60 + value.getUTCSeconds())
  }
  return text(value)
}

function mediaFields(row: Row, columns: ColumnMap, headers: Row) {
  const guidance = read(row, columns.guidance)
  const urlColumns = headers.flatMap((cell, index) => {
    const header = normalize(text(cell))
    return header.includes('youtube') || /(?:url|odkaz|link)/.test(header) ? [index] : []
  })
  const urls = [read(row, columns.url), ...urlColumns.map((index) => read(row, index)), guidance]
    .flatMap((value) => value.match(/https?:\/\/[^\s<>"\])]+/gi) ?? [])
    .map((url) => url.replace(/[.,;]+$/, ''))
  const explicitUrl = read(row, columns.url)
  const videoId = read(row, columns.videoId)
  if (/^[\w-]{11}$/.test(videoId)) urls.push(`https://www.youtube.com/watch?v=${videoId}`)
  const direct = urls.find((url) => ['youtube', 'direct'].includes(mediaKind(url)))
  const range = read(row, columns.range).match(/^\s*(\d+(?::\d{2})?(?:[.,]\d+)?)\s*(?:[-–—]|až)\s*(\d+(?::\d{2})?(?:[.,]\d+)?)\s*s?$/i)
  const stage = normalize(read(row, columns.stage))
  const presentation = normalize(read(row, columns.presentation))
  return {
    url: direct ?? urls[0] ?? explicitUrl,
    start: timing(row, columns.start) || range?.[1] || '',
    end: timing(row, columns.end) || range?.[2] || '',
    stage: !stage ? undefined : /after|po (odpoved|odhalen|zobrazen|vyhodnoten)/.test(stage)
      ? 'afterReveal' as const : 'duringQuestion' as const,
    presentation: !presentation ? undefined : /audio|zvuk/.test(presentation) ? 'audio' as const : 'video' as const,
    guidance,
  }
}

function mediaIndex({ data, sheet }: Sheet) {
  const header = data.slice(0, 25).findIndex((row) => {
    const c = inferColumns(row, sheet)
    return (c.number !== undefined || c.prompt !== undefined)
      && [c.url, c.videoId, c.start, c.end, c.range, c.stage, c.guidance, c.presentation].some((index) => index !== undefined)
  })
  const headers = data[header] ?? []
  const columns = inferColumns(headers, sheet)
  const byNumber = new Map<string, Row>()
  const byPrompt = new Map<string, Row>()
  const duplicates = new Set<string>()
  if (header >= 0) {
    for (const row of data.slice(header + 1)) {
      const number = questionNumber(read(row, columns.number))
      const prompt = questionText(read(row, columns.prompt))
      if (number && !byNumber.has(number)) byNumber.set(number, row)
      if (prompt) {
        if (byPrompt.has(prompt)) duplicates.add(prompt)
        byPrompt.set(prompt, row)
      }
    }
  }
  return (number: string, prompt: string) => {
    const row = byNumber.get(number) ?? (duplicates.has(prompt) ? undefined : byPrompt.get(prompt))
    return row && mediaFields(row, columns, headers)
  }
}

function questionNumber(value: string) {
  const match = /^(?:#|č\.?\s*)?(\d+)[.)]?$/.exec(value)
  return match ? String(Number(match[1])) : value
}

export function importQuestions(sheets: Sheet[], mapping: SheetMapping): QuestionDraft[] {
  const data = sheets.find(({ sheet }) => sheet === mapping.sheet)?.data
  const { headerIndex, columns } = mapping
  if (!data?.[headerIndex] || !usableMapping(columns)) throw new Error('Vyber hárok, otázku, správnu odpoveď a aspoň dva rôzne stĺpce možností.')
  const sources = mediaSheets.flatMap((name) => {
    const source = sheets.find(({ sheet }) => sheet !== mapping.sheet && normalize(sheet) === name)
    return source ? [mediaIndex(source)] : []
  })
  const questions: QuestionDraft[] = []
  for (const [index, row] of data.slice(headerIndex + 1).entries()) {
    if (!row.some((cell) => text(cell))) continue
    const prompt = read(row, columns.prompt)
    const options = Array.from(columns.answers, (column) => read(row, column))
    while (options.length < 2) options.push('')
    const number = questionNumber(read(row, columns.number)) || String(questions.length + 1)
    const media = [
      mediaFields(row, columns, data[headerIndex]),
      ...sources.flatMap((lookup) => {
        const result = lookup(number, questionText(prompt))
        return result ? [result] : []
      }),
    ]
    const url = media.find((clip) => ['youtube', 'direct'].includes(mediaKind(clip.url)))?.url
      ?? media.find((clip) => clip.url)?.url ?? ''
    questions.push({
      ...newQuestion(), sourceRow: headerIndex + index + 2, prompt, options,
      correctIndexes: findCorrect(read(row, columns.correct), options, columns.correctMode),
      time: read(row, columns.time).replace(/\s*(?:s|sec|sek|seconds)$/i, ''),
      round: read(row, columns.round), category: read(row, columns.category),
      note: read(row, columns.note),
      speedBonus: /^(true|yes|1|ano|x)$/i.test(normalize(read(row, columns.speed))),
      url, start: media.find((clip) => clip.start)?.start ?? '', end: media.find((clip) => clip.end)?.end ?? '',
      stage: media.find((clip) => clip.stage)?.stage ?? 'duringQuestion',
      presentation: media.find((clip) => clip.presentation)?.presentation ?? 'video',
      guidance: [...new Set(media.map((clip) => clip.guidance).filter(Boolean))].join('\n'),
    })
  }
  if (!questions.length) throw new Error('Pod hlavičkou nie sú žiadne otázky.')
  return questions
}

export async function readWorkbook(file: File): Promise<Sheet[]> {
  if (!/\.xlsx$/i.test(file.name)) throw new Error('Vyber súbor vo formáte .xlsx.')
  const { default: readXlsx } = await import('read-excel-file/browser')
  return readXlsx(file)
}
