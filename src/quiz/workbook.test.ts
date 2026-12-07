import { describe, expect, it } from 'vitest'
import type { Sheet } from 'read-excel-file/browser'
import { newQuestion, validateQuestion } from './model'
import { detectMapping, importQuestions } from './workbook'

describe('Excel import', () => {
  it('keeps all 100 AhaSlides questions and maps positions across blank slots', () => {
    const sheets: Sheet[] = [{
      sheet: 'Sheet1',
      data: [
        ['Question', 'Answer 1', 'Answer 2', 'Answer 3', 'Answer 8', 'Correct answer(s)', 'Time limit', 'Faster answers get more points'],
        ...Array.from({ length: 100 }, (_, i) => [`Otázka ${i + 1}`, 'A', null, 'C', 'H', '3,8', 40, true]),
      ],
    }]
    const { mapping, confident } = detectMapping(sheets)
    expect(confident).toBe(true)
    const questions = importQuestions(sheets, mapping).map((draft, i) => validateQuestion(draft, i + 1).question)
    expect(questions).toHaveLength(100)
    expect(questions[99]).toMatchObject({
      order: 100, prompt: 'Otázka 100', options: ['A', 'C', 'H'], correctIndexes: [1, 2],
      timeLimitSeconds: 40, speedBonus: true,
    })
  })

  it('maps Kahoot answers by text and merges media by number, then exact prompt', () => {
    const sheets: Sheet[] = [
      { sheet: 'Otázky pre Kahoot', data: [
        ['Číslo otázky', 'Kolo', 'Kategória', 'Otázka', 'Odpoveď A', 'Odpoveď B', 'Správna odpoveď', 'Čas (s)', 'Komentár pre prezentujúceho'],
        [7, 2, 'Hity', 'Kto spieva?', 'Prvá', 'Druhá', ' druhá ', '30 s', 'Trivia'],
        [8, 3, 'Klipy', 'Iná otázka', 'Áno', 'Nie', 'Áno', 20, null],
      ] },
      { sheet: 'Prehrávanie - otázky', data: [
        ['Číslo otázky', 'Otázka', 'Rozsah klipu', 'Kedy prehrať', 'Typ média'],
        [7, 'Odlišný text', '0:12–0:24', 'Po odhalení', 'Zvuk'],
      ] },
      { sheet: 'AhaSlides YouTube map', data: [
        ['Otázka', 'YouTube URL'], ['Kto spieva?', 'https://youtu.be/abcdefghijk'],
        ['Iná otázka', 'https://example.com/clip.webm'],
      ] },
      { sheet: 'Zdroje skladieb', data: [
        ['Číslo otázky', 'YouTube URL'], [7, 'https://www.youtube.com/results?search_query=test'],
      ] },
    ]
    const [first, second] = importQuestions(sheets, detectMapping(sheets).mapping)
    expect(validateQuestion(first, 1).question).toMatchObject({
      round: 2, category: 'Hity', correctIndexes: [1], timeLimitSeconds: 30, presenterNote: 'Trivia',
      media: { provider: 'youtube', startSeconds: 12, endSeconds: 24, playbackStage: 'afterReveal', presentation: 'audio' },
    })
    expect(validateQuestion(second, 2).question?.media?.provider).toBe('direct')
  })

  it('keeps malformed rows with their Excel row number and does not treat search as playable', () => {
    const sheets: Sheet[] = [{ sheet: 'Sheet1', data: [
      ['Question', 'Answer 1', 'Answer 2', 'Correct answer(s)', 'Time limit', 'YouTube URL'],
      [],
      ['Chybná', 'A', 'a', '1,9', 'unknown', 'https://youtube.com/results?search_query=test'],
    ] }]
    const [draft] = importQuestions(sheets, detectMapping(sheets).mapping)
    expect(draft.sourceRow).toBe(3)
    const result = validateQuestion(draft, 1)
    expect(result.errors).toEqual([
      'Možnosti sa opakujú.',
      'Označ platnú správnu odpoveď.',
      'Čas na odpoveď musí byť kladný celý počet sekúnd.',
    ])
    expect(result.question).toBeUndefined()
    const fixed = validateQuestion({ ...draft, options: ['A', 'B'], correctIndexes: [0], time: '' }, 1)
    expect(fixed.warnings).toContain('Odkaz vedie na vyhľadávanie YouTube. Vyber priamy odkaz na oficiálny klip.')
    expect(fixed.question?.media?.provider).toBe('none')
  })

  it('prompts for mapping when unknown worksheet columns cannot be inferred', () => {
    const sheets: Sheet[] = [{ sheet: 'Naše otázky', data: [
      ['Nadpis', 'Prvá', 'Druhá', 'Kľúč'], ['Kto?', 'A', 'B', 'B'],
    ] }]
    const { mapping, confident } = detectMapping(sheets)
    expect(confident).toBe(false)
    const [draft] = importQuestions(sheets, { ...mapping, columns: {
      prompt: 0, answers: [1, 2], correct: 3, correctMode: 'text',
    } })
    expect(draft.correctIndexes).toEqual([1])
  })
})

describe('Shared question validation', () => {
  it('trims editor inputs, preserves the answer index, and rejects reversed clips', () => {
    const draft = {
      ...newQuestion(), prompt: '  Kto?  ', options: ['', ' Prvá ', 'Druhá'], correctIndexes: [2],
      url: 'https://example.com/clip.mp4', start: '25', end: '10',
    }
    expect(validateQuestion(draft, 1).question).toBeUndefined()
    expect(validateQuestion({ ...draft, end: '30' }, 1).question).toMatchObject({
      prompt: 'Kto?', options: ['Prvá', 'Druhá'], correctIndexes: [1],
      media: { provider: 'direct', startSeconds: 25, endSeconds: 30 },
    })
  })
})
