import React, { useState } from 'react'
import { Upload } from 'lucide-react'
import { maxQuizTitleLength } from '../shared/questions.js'
import { importQuestions } from './question-import.js'

export function QuestionUpload({ quiz, onChange, onReady, onBusy }) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function load(event) {
    const file = event.target.files[0]
    event.target.value = ''
    if (!file) return
    setError('')
    setBusy(true)
    onBusy(true)
    try {
      const questions = await importQuestions(file)
      const title =
        file.name
          .replace(/\.[^.]+$/, '')
          .trim()
          .slice(0, maxQuizTitleLength) || 'Custom quiz'
      onReady({ title, questions })
    } catch (failure) {
      setError(
        failure.message ||
          'Could not read the file. Check the format and try again.',
      )
    } finally {
      setBusy(false)
      onBusy(false)
    }
  }

  return (
    <section className="panel question-upload" aria-labelledby="upload-heading">
      <h2 id="upload-heading">
        <Upload size={22} aria-hidden="true" /> Upload questions
      </h2>
      <p>
        Use an Excel (.xlsx), CSV, text PDF, or TXT file. Up to 100 questions
        and 5 MB.
      </p>
      <label htmlFor="question-file" className="upload-label">
        Question file
      </label>
      <input
        id="question-file"
        type="file"
        accept=".xlsx,.csv,.pdf,.txt"
        disabled={busy}
        onChange={load}
      />
      {busy && <p role="status">Reading questions…</p>}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {quiz && (
        <div className="quiz-preview">
          <p role="status">
            <strong>{quiz.questions.length} questions ready</strong>
          </p>
          <label htmlFor="quiz-title">Quiz title</label>
          <input
            id="quiz-title"
            value={quiz.title}
            maxLength={maxQuizTitleLength}
            onChange={(event) =>
              onChange({ ...quiz, title: event.target.value })
            }
          />
          <details>
            <summary>Preview questions</summary>
            <ol>
              {quiz.questions.map(
                ({ question, options, correctIndex }, index) => (
                  <li key={index}>
                    {question}
                    <small>Answer: {options[correctIndex]}</small>
                  </li>
                ),
              )}
            </ol>
          </details>
          <button
            type="button"
            className="button outline"
            onClick={() => onReady(quiz)}
            disabled={busy}
          >
            Use uploaded questions
          </button>
        </div>
      )}
      <details className="format-help">
        <summary>File format and sample CSV</summary>
        <p>
          Put <strong>Question, A, B, C, D, Correct</strong> on the first row of
          your spreadsheet. Put one question per row, with A–D in the Correct
          column. Excel imports the first sheet.
        </p>
        <a href="/question-template.csv" download>
          Download sample CSV
        </a>
        <p>
          For PDFs and TXT files, repeat this block. Export PDFs with selectable
          text, using one column.
        </p>
        <pre>
          {
            'Question: Which planet is known as the Red Planet?\nA: Venus\nB: Mars\nC: Jupiter\nD: Saturn\nCorrect: B'
          }
        </pre>
      </details>
    </section>
  )
}
