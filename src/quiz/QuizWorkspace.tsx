import { useEffect, useState, type ReactNode } from 'react'
import type { Sheet } from 'read-excel-file/browser'
import { MediaUpload } from './MediaUpload'
import { listQuizzes, saveQuiz } from './library'
import { editQuestion, mediaKind, newQuestion, validateQuestion, type QuestionDraft, type Quiz, type QuizQuestion } from './model'
import { columnFields, detectMapping, importQuestions, inferColumns, readWorkbook, usableMapping, type ColumnMap, type SheetMapping } from './workbook'
import './quiz.css'

export type QuizMode = 'manual' | 'import' | 'library'
type Draft = { id: string; title: string; questions: QuestionDraft[] }

function newDraft(questions: QuestionDraft[], title = ''): Draft {
  return { id: crypto.randomUUID(), title, questions }
}

export function QuizWorkspace({ mode, close }: { mode: QuizMode; close: () => void }) {
  const [draft, setDraft] = useState<Draft | null>(() => mode === 'manual' ? newDraft([newQuestion()]) : null)
  const [notice, setNotice] = useState('')

  return (
    <section className="quiz-workspace" aria-labelledby="workspace-title">
      <header className="quiz-toolbar">
        <div>
          <p className="eyebrow">HOSTITEĽSKÝ PANEL</p>
          <h1 id="workspace-title">{draft ? (draft.questions.some(({ sourceRow }) => sourceRow !== undefined) ? 'Náhľad importu' : 'Editor kvízu')
            : mode === 'import' && !notice ? 'Import z Excelu' : 'Moje kvízy'}</h1>
        </div>
        <button type="button" className="button quiz-secondary" onClick={close}>
          {draft ? 'Zrušiť úpravy' : 'Späť na prehľad'}
        </button>
      </header>
      {notice && <p role="status">{notice}</p>}
      {draft ? (
        <QuizEditor initial={draft} onSave={async (quiz) => {
          await saveQuiz(quiz)
          setNotice(`Kvíz „${quiz.title}“ je uložený v tomto prehliadači.`)
          setDraft(null)
        }} />
      ) : mode === 'import' && !notice ? (
        <WorkbookPicker onImport={(questions, title) => setDraft(newDraft(questions, title))} />
      ) : (
        <QuizLibrary open={(quiz) => {
          setNotice('')
          setDraft({ id: quiz.id, title: quiz.title, questions: quiz.questions.map(editQuestion) })
        }} />
      )}
    </section>
  )
}

function QuizLibrary({ open }: { open: (quiz: Quiz) => void }) {
  const [quizzes, setQuizzes] = useState<Quiz[] | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    listQuizzes().then(
      (result) => { if (active) setQuizzes(result.sort((a, b) => a.title.localeCompare(b.title, 'sk'))) },
      () => { if (active) setError('Knižnicu sa nepodarilo načítať. Skontroluj, či prehliadač povoľuje lokálne úložisko.') },
    )
    return () => { active = false }
  }, [])
  if (error) return <p role="alert" className="quiz-error">{error}</p>
  if (!quizzes) return <p role="status">Načítavam knižnicu…</p>
  if (!quizzes.length) return <p>Zatiaľ tu nemáš uložený kvíz.</p>
  return (
    <ul className="quiz-list">
      {quizzes.map((quiz) => (
        <li key={quiz.id}>
          <button className="button quiz-secondary" type="button" onClick={() => open(quiz)}>
            {quiz.title} <span>(otázky: {quiz.questions.length})</span>
          </button>
        </li>
      ))}
    </ul>
  )
}

function WorkbookPicker({ onImport }: { onImport: (questions: QuestionDraft[], title: string) => void }) {
  const [source, setSource] = useState<{ sheets: Sheet[]; title: string; mapping: SheetMapping } | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function load(file: File) {
    setBusy(true)
    setError('')
    setSource(null)
    try {
      const sheets = await readWorkbook(file)
      if (!sheets.some(({ data }) => data.length)) throw new Error('Excel neobsahuje žiadne údaje.')
      const title = file.name.replace(/\.xlsx$/i, '')
      const { mapping, confident } = detectMapping(sheets)
      if (confident) onImport(importQuestions(sheets, mapping), title)
      else setSource({ sheets, title, mapping })
    } catch (cause) {
      setError(cause instanceof Error ? `Import sa nepodaril: ${cause.message}` : 'Súbor sa nepodarilo načítať.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="quiz-panel">
      <p>Vyber alebo sem presuň súbor .xlsx. Podporované sú hárky „Otázky pre Kahoot“ a šablóna AhaSlides.</p>
      <p className="quiz-muted">Súbor sa spracuje v prehliadači a nikam sa nenahráva.</p>
      <label className="quiz-drop"
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => {
          event.preventDefault()
          const file = event.dataTransfer.files[0]
          if (file && !busy) void load(file)
        }}>
        <span>Súbor Excel (.xlsx)</span>
        <input type="file" accept=".xlsx" disabled={busy} onChange={(event) => {
          const file = event.currentTarget.files?.[0]
          event.currentTarget.value = ''
          if (file) void load(file)
        }} />
      </label>
      {busy && <p role="status">Načítavam zošit…</p>}
      {error && <p role="alert" className="quiz-error">{error}</p>}
      {source && <MappingEditor key={source.title} {...source} submit={(mapping) => {
        try {
          onImport(importQuestions(source.sheets, mapping), source.title)
        } catch (cause) {
          setError(cause instanceof Error ? cause.message : 'Náhľad sa nepodarilo pripraviť.')
        }
      }} />}
    </div>
  )
}

function MappingEditor({ sheets, mapping, submit }: {
  sheets: Sheet[]; mapping: SheetMapping; submit: (mapping: SheetMapping) => void
}) {
  const [selection, setSelection] = useState(mapping)
  const data = sheets.find(({ sheet }) => sheet === selection.sheet)?.data ?? []
  const headers = data[selection.headerIndex] ?? []
  const { columns } = selection
  function changeSheet(sheet: string, headerIndex: number) {
    const row = sheets.find((entry) => entry.sheet === sheet)?.data[headerIndex] ?? []
    setSelection({ sheet, headerIndex, columns: inferColumns(row, sheet) })
  }
  function setColumns(next: ColumnMap) {
    setSelection({ ...selection, columns: next })
  }
  function columnSelect(label: string, value: number | undefined, update: (index?: number) => void) {
    return (
      <label key={label}>{label}
        <select value={value ?? ''} onChange={(event) => update(event.target.value === '' ? undefined : Number(event.target.value))}>
          <option value="">— nepriradené —</option>
          {headers.map((cell, index) => <option key={index} value={index}>{index + 1}: {String(cell ?? '')}</option>)}
        </select>
      </label>
    )
  }
  return (
    <section className="quiz-mapping" aria-label="Priradenie stĺpcov">
      <h2>Priraď stĺpce</h2>
      <p>Hlavičku sa nepodarilo jednoznačne rozpoznať. Vyber hárok a priraď otázku, správnu odpoveď a aspoň dve možnosti.</p>
      <div className="quiz-fields">
        <label>Hárok
          <select value={selection.sheet} onChange={(event) => changeSheet(event.target.value, 0)}>
            {sheets.map(({ sheet }) => <option key={sheet}>{sheet}</option>)}
          </select>
        </label>
        <label>Riadok hlavičky
          <input type="number" min={1} max={Math.max(data.length, 1)} value={selection.headerIndex + 1}
            onChange={(event) => changeSheet(selection.sheet, Math.max(0, Number(event.target.value) - 1))} />
        </label>
        {columnSelect(columnFields.prompt, columns.prompt, (prompt) => setColumns({ ...columns, prompt }))}
        {columnSelect(columnFields.correct, columns.correct, (correct) => setColumns({ ...columns, correct }))}
        <label>Formát správnej odpovede
          <select value={columns.correctMode} onChange={(event) => setColumns({
            ...columns, correctMode: event.target.value === 'positions' ? 'positions' : 'text',
          })}>
            <option value="text">Text možnosti</option>
            <option value="positions">Pozície (1 až 8)</option>
          </select>
        </label>
        {Array.from({ length: 8 }, (_, index) => columnSelect(`Možnosť ${index + 1}`, columns.answers[index], (column) => {
          const answers = Array.from(columns.answers)
          answers[index] = column
          setColumns({ ...columns, answers })
        }))}
      </div>
      <details>
        <summary>Priradiť ďalšie údaje</summary>
        <div className="quiz-fields">
          {Object.entries(columnFields).filter(([key]) => key !== 'prompt' && key !== 'correct').map(([key, label]) => {
            const field = key as keyof typeof columnFields
            return columnSelect(label, columns[field], (index) => setColumns({ ...columns, [field]: index }))
          })}
        </div>
      </details>
      <button type="button" className="button button-primary" disabled={!usableMapping(columns)} onClick={() => submit(selection)}>
        Zobraziť náhľad
      </button>
    </section>
  )
}

function QuizEditor({ initial, onSave }: { initial: Draft; onSave: (quiz: Quiz) => Promise<void> }) {
  const [title, setTitle] = useState(initial.title)
  const [questions, setQuestions] = useState(initial.questions)
  const [skipped, setSkipped] = useState<string[]>([])
  const [editing, setEditing] = useState(initial.questions.length === 1 ? initial.questions[0].id : '')
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState('')
  const rows = questions.map((draft, index) => ({ draft, skipped: skipped.includes(draft.id), ...validateQuestion(draft, index + 1) }))
  const selected = rows.filter((row) => !row.skipped)
  const invalid = selected.filter((row) => row.errors.length).length
  const mediaCount = selected.filter(({ question }) =>
    [question?.media, question?.revealMedia].some((media) => media && media.provider !== 'none')).length
  const categories = [...new Set(selected.map(({ draft }) => draft.category.trim()).filter(Boolean))]

  async function save() {
    const valid = selected.map(({ question }, index) => question && { ...question, order: index + 1 })
      .filter((question): question is QuizQuestion => question !== undefined)
    if (!selected.length) {
      setError('Kvíz musí obsahovať aspoň jednu otázku.')
      return
    }
    if (!title.trim() || valid.length !== selected.length) {
      setError('Zadaj názov a oprav alebo preskoč neplatné otázky.')
      return
    }
    setSaving(true)
    setError('')
    try {
      await onSave({ id: initial.id, title: title.trim(), questions: valid })
    } catch {
      setError('Kvíz sa nepodarilo uložiť. Skontroluj, či prehliadač povoľuje lokálne úložisko, a skús znova.')
      setSaving(false)
    }
  }

  const updateQuestion = (id: string, change: (current: QuestionDraft) => QuestionDraft) =>
    setQuestions((current) => current.map((question) => question.id === id ? change(question) : question))

  function removeQuestion(id: string, label: string, prompt: string) {
    if (!window.confirm(`Odstrániť z kvízu?\n${label}${prompt.trim() ? `: ${prompt.trim()}` : ''}\nZmena sa prejaví až po uložení kvízu.`)) return
    setQuestions((current) => current.filter((question) => question.id !== id))
    setSkipped((current) => current.filter((skippedId) => skippedId !== id))
    setEditing((current) => current === id ? '' : current)
    setError('')
  }

  return (
    <fieldset className="quiz-editor" disabled={saving} aria-label="Upraviť kvíz">
      <div className="quiz-panel quiz-fields">
        <label>Názov kvízu
          <input value={title} onChange={(event) => setTitle(event.target.value)} />
        </label>
        <p className="quiz-muted" aria-live="polite">
          Otázky: {selected.length} · Chybné: {invalid} · Preskočené: {skipped.length} · S priamym klipom: {mediaCount}
        </p>
        {categories.length > 0 && <p className="quiz-muted">Kategórie: {categories.join(', ')}</p>}
      </div>
      <ol className="quiz-list">
        {rows.map(({ draft, errors, warnings, skipped: isSkipped }, index) => {
          const isEditing = editing === draft.id
          const rowLabel = draft.sourceRow ? `Riadok ${draft.sourceRow}` : `Otázka ${index + 1}`
          return (
            <li key={draft.id} className="quiz-panel quiz-row">
              <div className="quiz-toolbar">
                <button className="quiz-row-title" type="button" aria-expanded={isEditing} disabled={uploading}
                  onClick={() => setEditing(isEditing ? '' : draft.id)}>
                  <span>{rowLabel} · {isSkipped ? 'Preskočené' : errors.length ? 'Treba opraviť' : warnings.length ? 'Na kontrolu' : 'V poriadku'}</span>
                  {draft.prompt || 'Bez textu otázky'}
                </button>
                <div className="quiz-actions">
                  <button className="button quiz-secondary" type="button" disabled={uploading}
                    aria-label={`${isSkipped ? 'Obnoviť' : 'Preskočiť'}: ${rowLabel}`}
                    onClick={() => setSkipped((current) => isSkipped ? current.filter((id) => id !== draft.id) : [...current, draft.id])}>
                    {isSkipped ? 'Obnoviť' : 'Preskočiť'}
                  </button>
                  <button className="button quiz-secondary" type="button" disabled={uploading}
                    aria-label={`Odstrániť otázku: ${rowLabel}`}
                    onClick={() => removeQuestion(draft.id, rowLabel, draft.prompt)}>
                    Odstrániť otázku
                  </button>
                </div>
              </div>
              {isEditing && <QuestionEditor draft={draft} update={(next) => updateQuestion(draft.id, () => next)}
                uploading={uploading} setUploading={setUploading} applyUpload={(url, presentation, afterReveal) => {
                  updateQuestion(draft.id, (current) => afterReveal
                    ? current.revealClip ? { ...current, revealClip: { ...current.revealClip, url, presentation } } : current
                    : { ...current, url, presentation })
                }} />}
              {errors.length > 0 && <ul className="quiz-error quiz-issues">{errors.map((message) => <li key={message}>{message}</li>)}</ul>}
              {warnings.length > 0 && <ul className="quiz-muted quiz-issues">{warnings.map((message) => <li key={message}>{message}</li>)}</ul>}
            </li>
          )
        })}
      </ol>
      <div className="quiz-actions">
        <button className="button quiz-secondary" type="button" disabled={uploading} onClick={() => {
          const question = newQuestion()
          setQuestions([...questions, question])
          setEditing(question.id)
        }}>Pridať otázku</button>
        <button className="button button-primary" type="button" disabled={uploading} onClick={() => void save()}>
          {saving ? 'Ukladám…' : 'Uložiť kvíz'}
        </button>
      </div>
      {uploading && <p role="status">Nahrávam súbor…</p>}
      {error && <p role="alert" className="quiz-error">{error}</p>}
    </fieldset>
  )
}

function QuestionEditor({ draft, update, uploading, setUploading, applyUpload }: {
  draft: QuestionDraft
  update: (next: QuestionDraft) => void
  uploading: boolean
  setUploading: (uploading: boolean) => void
  applyUpload: (url: string, presentation: QuestionDraft['presentation'], afterReveal: boolean) => void
}) {
  function field(label: string, key: 'round' | 'category' | 'time' | 'url' | 'start' | 'end' | 'guidance', type = 'text') {
    return <label>{label}<input type={type} value={draft[key]} onChange={(event) => update({ ...draft, [key]: event.target.value })} /></label>
  }
  function group(title: string, children: ReactNode) {
    return <fieldset className="quiz-fields quiz-question-group"><legend>{title}</legend>{children}</fieldset>
  }
  return (
    <div className="quiz-question-editor">
      <label>Text otázky
        <textarea rows={2} value={draft.prompt} onChange={(event) => update({ ...draft, prompt: event.target.value })} />
      </label>
      {group('Možnosti a správne odpovede', <>
        {draft.options.map((option, index) => (
          <div className="quiz-option" key={index}>
            <label>Možnosť {index + 1}<input value={option} onChange={(event) => update({
              ...draft, options: draft.options.map((value, slot) => slot === index ? event.target.value : value),
            })} /></label>
            <label className="quiz-check"><input type="checkbox" checked={draft.correctIndexes.includes(index)}
              onChange={(event) => update({
                ...draft, correctIndexes: event.target.checked
                  ? [...draft.correctIndexes.filter((slot) => slot >= 0 && slot < draft.options.length && draft.options[slot].trim()), index]
                  : draft.correctIndexes.filter((slot) => slot !== index),
              })} /> Správna: možnosť {index + 1}</label>
          </div>
        ))}
        {draft.options.length < 8 && <button className="button quiz-secondary" type="button"
          onClick={() => update({ ...draft, options: [...draft.options, ''] })}>Pridať možnosť</button>}
      </>)}
      <div className="quiz-fields">
        {field('Čas na odpoveď (s)', 'time')}
        {field('Kolo', 'round')}
        {field('Kategória', 'category')}
        <label className="quiz-check"><input type="checkbox" checked={draft.speedBonus}
          onChange={(event) => update({ ...draft, speedBonus: event.target.checked })} /> Bonus za rýchlosť</label>
      </div>
      <label>Poznámka pre hostiteľa
        <textarea rows={2} value={draft.note} onChange={(event) => update({ ...draft, note: event.target.value })} />
      </label>
      {group('Hudobná ukážka', <>
        {field('Priamy odkaz na klip', 'url', 'url')}
        {field('Začiatok (sekundy alebo mm:ss)', 'start')}
        {field('Koniec (sekundy alebo mm:ss)', 'end')}
        <label>Prehrať
          <select value={mediaKind(draft.url) === 'youtube' ? 'afterReveal' : draft.stage} onChange={(event) => update({
            ...draft, stage: event.target.value === 'afterReveal' ? 'afterReveal' : 'duringQuestion',
          })}>
            <option value="duringQuestion" disabled={mediaKind(draft.url) === 'youtube'}>Počas otázky</option>
            <option value="afterReveal" disabled={!!draft.revealClip && mediaKind(draft.url) !== 'youtube'}>Po odhalení odpovede</option>
          </select>
        </label>
        <label>Spôsob prehrávania
          <select value={draft.presentation} disabled={uploading} onChange={(event) => update({
            ...draft, presentation: event.target.value === 'audio' ? 'audio' : 'video',
          })}>
            <option value="video">Video</option><option value="audio">Zvuk</option>
          </select>
        </label>
        {draft.presentation === 'video' && <MediaUpload kind="video" uploading={uploading}
          setUploading={setUploading} onUploaded={(url) => applyUpload(url, 'video', false)} />}
        <MediaUpload kind="audio" uploading={uploading}
          setUploading={setUploading} onUploaded={(url) => applyUpload(url, 'audio', false)} />
        {draft.presentation === 'audio' && <p className="quiz-muted">
          Pre ukážku bez obrazu použi priamy mediálny odkaz. YouTube sa prehráva iba s viditeľným prehrávačom.
        </p>}
        {field('Pokyny k médiám', 'guidance')}
        {mediaKind(draft.url) === 'youtube' && <p className="quiz-muted">YouTube je dostupný iba po odhalení odpovede.</p>}
        {!draft.revealClip && draft.stage === 'duringQuestion' && mediaKind(draft.url) !== 'youtube' &&
          <button type="button" className="button quiz-secondary" onClick={() => update({ ...draft, revealClip: {
            url: draft.url, start: draft.start, end: draft.end, presentation: draft.presentation,
          } })}>Pridať ukážku po odhalení</button>}
      </>)}
      {draft.revealClip && <RevealClipEditor clip={draft.revealClip} uploading={uploading} setUploading={setUploading}
        onUploaded={(url, presentation) => applyUpload(url, presentation, true)}
        onChange={(revealClip) => update({ ...draft, revealClip })} />}
    </div>
  )
}

function RevealClipEditor({ clip, onChange, uploading, setUploading, onUploaded }: {
  clip: NonNullable<QuestionDraft['revealClip']>; onChange: (clip: QuestionDraft['revealClip']) => void
  uploading: boolean; setUploading: (uploading: boolean) => void
  onUploaded: (url: string, presentation: QuestionDraft['presentation']) => void
}) {
  return <fieldset className="quiz-fields quiz-question-group">
    <legend>Ukážka po odhalení odpovede</legend>
    <label>Odkaz na klip po odhalení
      <input type="url" value={clip.url} onChange={(event) => onChange({ ...clip, url: event.target.value })} />
    </label>
    <label>Začiatok klipu po odhalení (sekundy alebo mm:ss)
      <input value={clip.start} onChange={(event) => onChange({ ...clip, start: event.target.value })} />
    </label>
    <label>Koniec klipu po odhalení (sekundy alebo mm:ss)
      <input value={clip.end} onChange={(event) => onChange({ ...clip, end: event.target.value })} />
    </label>
    <label>Spôsob prehrávania po odhalení
      <select value={clip.presentation} disabled={uploading} onChange={(event) => onChange({
        ...clip, presentation: event.target.value === 'audio' ? 'audio' : 'video',
      })}>
        <option value="video">Video</option><option value="audio">Zvuk</option>
      </select>
    </label>
    {clip.presentation === 'video' && <MediaUpload kind="video" uploading={uploading}
      setUploading={setUploading} onUploaded={(url) => onUploaded(url, 'video')} />}
    <MediaUpload kind="audio" uploading={uploading}
      setUploading={setUploading} onUploaded={(url) => onUploaded(url, 'audio')} />
    <button type="button" className="button quiz-secondary" disabled={uploading}
      onClick={() => onChange(undefined)}>Odstrániť ukážku po odhalení</button>
  </fieldset>
}
