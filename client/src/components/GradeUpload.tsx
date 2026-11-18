import { useEffect, useRef, useState } from 'react'
import { demo, messageOf, uploadGrades } from '../portal'
import type { ImportRow, Session } from '../portal'
import { Icon } from './Icon'

const codeHeader = 'studentId,courseCode,grade,term'
const idHeader = 'studentId,courseId,grade,term'
const sample = demo
  ? codeHeader + '\n3,CCPROG3,1.25,First semester 2026-2027\n'
  : idHeader + '\n4,2,1.25,1st Sem 2026-2027\n'
const isId = (text: string) =>
  /^\d+$/.test(text) && Number(text) > 0 && Number(text) <= 2147483647

function parseGrades(text: string): ImportRow[] {
  // Parse quoted fields, escaped quotes, and either common line ending.
  const table: string[][] = []
  let row: string[] = [],
    field = '',
    quoted = false,
    closedQuote = false
  const source = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
  for (let i = 0; i <= source.length; i++) {
    const char = source[i]
    if (quoted) {
      if (char === undefined)
        throw new Error('The file contains an unclosed quotation mark.')
      if (char === '"' && source[i + 1] === '"') {
        field += '"'
        i++
      } else if (char === '"') {
        quoted = false
        closedQuote = true
      } else field += char
    } else if (char === ',' || char === '\n' || char === undefined) {
      row.push(field.trim())
      field = ''
      closedQuote = false
      if (char !== ',') {
        if (row.some(Boolean)) table.push(row)
        row = []
      }
    } else if (char === '"' && !field && !closedQuote) quoted = true
    else if (char === '"' || closedQuote)
      throw new Error(
        'Check the quotation marks on row ' + (table.length + 1) + '.',
      )
    else field += char
  }
  const header = table.shift()?.join(',')
  if (header !== codeHeader && header !== idHeader)
    throw new Error(
      'Use the column headers from the sample CSV, in the same order.',
    )
  if (!table.length) throw new Error('The file needs at least one grade.')
  const seen = new Set<string>()
  return table.map((cells, i) => {
    if (
      cells.length !== 4 ||
      cells.some((cell) => !cell) ||
      cells[2].length > 5 ||
      cells[3].length > 50
    )
      throw new Error(
        'Check the four fields in row ' +
          (i + 2) +
          '. Grades may contain up to five characters and terms up to 50.',
      )
    const [id, course, grade, term] = cells
    if (!isId(id) || (header === idHeader && !isId(course)))
      throw new Error('Row ' + (i + 2) + ' requires positive numeric IDs.')
    const studentId = String(Number(id))
    const ref =
      header === idHeader
        ? { courseId: Number(course) }
        : { courseCode: course.toUpperCase() }
    const key = JSON.stringify([studentId, ref, term])
    if (seen.has(key))
      throw new Error(
        'Row ' + (i + 2) + ' repeats a student, course, and term.',
      )
    seen.add(key)
    return { studentId, ...ref, grade, term }
  })
}
export function GradeUpload({ session }: { session: Session }) {
  const [rows, setRows] = useState<ImportRow[]>([])
  const [error, setError] = useState('')
  const [receipt, setReceipt] = useState('')
  const [busy, setBusy] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const [savedCount, setSavedCount] = useState(0)
  const pending = useRef<AbortController | null>(null)
  useEffect(() => () => pending.current?.abort(), [])
  return (
    <section className="panel upload-panel">
      <h2>Upload a grade file</h2>
      <p className="muted">
        Choose a CSV with a student ID, course ID or code, grade, and term for
        each record.
      </p>
      <a
        download="grades-template.csv"
        className="text-link"
        href={'data:text/csv;charset=utf-8,' + encodeURIComponent(sample)}
      >
        <Icon name="file" size={16} />
        Download sample CSV
      </a>
      {demo && (
        <p className="hint">
          The sample uses an enrolled student from this demo workspace.
        </p>
      )}
      <label className="file-input">
        <Icon name="upload" size={25} />
        <span>Select a CSV file</span>
        <input
          ref={input}
          type="file"
          accept=".csv,text/csv"
          disabled={busy}
          onChange={async (e) => {
            const file = e.target.files?.[0]
            setError('')
            setReceipt('')
            setSavedCount(0)
            setRows([])
            if (!file) return
            setBusy(true)
            try {
              if (file.size > 1024 * 1024)
                throw new Error('Choose a CSV smaller than 1 MB.')
              setRows(parseGrades(await file.text()))
            } catch (err) {
              setError(messageOf(err))
            } finally {
              setBusy(false)
            }
          }}
        />
      </label>
      {rows.length > 0 && (
        <>
          <h3>
            Preview · {rows.length} {rows.length === 1 ? 'record' : 'records'}
          </h3>
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Student ID</th>
                  <th>Course</th>
                  <th>Grade</th>
                  <th>Term</th>
                </tr>
              </thead>
              <tbody>
                {rows.slice(0, 10).map((r, i) => (
                  <tr key={i}>
                    <td>{r.studentId}</td>
                    <td>{'courseId' in r ? '#' + r.courseId : r.courseCode}</td>
                    <td>{r.grade}</td>
                    <td>{r.term}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {rows.length > 10 && (
            <p className="hint">Showing the first 10 records.</p>
          )}
          {savedCount > 0 && (
            <p className="hint" role="status">
              {savedCount} of {rows.length} grades confirmed.
            </p>
          )}
          <button
            className="primary"
            disabled={busy}
            onClick={async () => {
              setBusy(true)
              setError('')
              try {
                const controller = new AbortController()
                pending.current = controller
                await uploadGrades(
                  session,
                  rows,
                  savedCount,
                  setSavedCount,
                  controller.signal,
                )
                setReceipt(
                  rows.length +
                    (rows.length === 1
                      ? ' grade uploaded.'
                      : ' grades uploaded.'),
                )
                setRows([])
                if (input.current) input.current.value = ''
              } catch (err) {
                setError(messageOf(err))
              } finally {
                setBusy(false)
              }
            }}
          >
            <Icon name="upload" size={16} />
            {busy
              ? 'Uploading…'
              : savedCount
                ? 'Resume upload'
                : 'Upload grades'}
          </button>
        </>
      )}
      {error && (
        <p className="error-text" role="alert">
          {error}
        </p>
      )}
      {receipt && (
        <p className="success-text" role="status">
          <Icon name="check" size={16} />
          {receipt}
        </p>
      )}
    </section>
  )
}
