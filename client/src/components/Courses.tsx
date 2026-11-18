import { useState } from 'react'
import type { Course, Session } from '../portal'
import { demo, enroll, isOpen, messageOf } from '../portal'
import { Dialog } from './Dialog'
import { Icon } from './Icon'
import type { IconName } from './Icon'

const subjects: Record<string, [IconName, string]> = {
  STDISCM: ['layers', 'mint'],
  CS101: ['layers', 'mint'],
  STADVDB: ['database', 'lilac'],
  CSNETWK: ['network', 'blue'],
  CCPROG3: ['code', 'peach'],
  HCI101: ['monitor', 'rose'],
  CSSE101: ['workflow', 'sand'],
}
export function CourseIcon({ course }: { course: Course }) {
  const [icon, color] = subjects[course.code] || ['book', 'mint']
  return (
    <span className={'course-icon ' + color}>
      <Icon name={icon} size={27} />
    </span>
  )
}
export function Status({ course }: { course: Course }) {
  const open = isOpen(course)
  return (
    <span className={'status ' + (open ? 'open' : 'full')}>
      <i />
      {open ? 'Open' : course.slots <= 0 ? 'Full' : 'Closed'}
    </span>
  )
}
function Metadata({ course }: { course: Course }) {
  return (
    <span className="course-meta">
      {course.units !== undefined && (
        <>
          <span>
            <Icon name="book" size={14} />
            {course.units} units
          </span>
          <i />
        </>
      )}
      <span>
        <Icon name="users" size={15} />
        {course.slots} {course.slots === 1 ? 'seat' : 'seats'} available
      </span>
    </span>
  )
}
export function CourseList({
  courses,
  select,
}: {
  courses: Course[]
  select: (course: Course) => void
}) {
  return (
    <ul className="course-list">
      {courses.map((course) => (
        <li key={course.id}>
          <button
            className="course-card"
            onClick={() => select(course)}
            aria-label={'View ' + course.title}
          >
            <CourseIcon course={course} />
            <span className="course-info">
              <span className="course-code">{course.code}</span>
              <strong>{course.title}</strong>
              <Metadata course={course} />
            </span>
            <span className="card-end">
              <Status course={course} />
              <span className="row-arrow">
                <Icon name="right" size={15} />
              </span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  )
}
export function CourseCatalog({
  courses,
  select,
}: {
  courses: Course[]
  select: (course: Course) => void
}) {
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('All statuses')
  const search = query.trim().toLowerCase()
  const filtered = courses.filter(
    (course) =>
      (course.title + ' ' + course.code).toLowerCase().includes(search) &&
      (filter === 'All statuses' ||
        (filter === 'Open' ? isOpen(course) : !isOpen(course))),
  )
  return (
    <>
      <div className="section-heading">
        <Icon name="folder" size={21} />
        <h2>Course offerings</h2>
        <span className="count">{filtered.length}</span>
      </div>
      <div className="toolbar">
        <label className="search-box">
          <Icon name="search" size={18} />
          <input
            aria-label="Search courses"
            type="search"
            placeholder="Search by course name or code…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <label className="select-box">
          <Icon name="filter" size={16} />
          <select
            aria-label="Filter courses by status"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          >
            <option>All statuses</option>
            <option>Open</option>
            <option>Full or closed</option>
          </select>
          <Icon name="down" size={14} />
        </label>
      </div>
      {filtered.length ? (
        <CourseList courses={filtered} select={select} />
      ) : (
        <div className="empty-state">
          <Icon name="search" size={26} />
          <h3>
            {courses.length ? 'No matching courses' : 'No courses available'}
          </h3>
          {courses.length > 0 && (
            <button
              className="text-link"
              onClick={() => {
                setQuery('')
                setFilter('All statuses')
              }}
            >
              Clear search and filters
            </button>
          )}
        </div>
      )}
    </>
  )
}
export function CourseDetails({
  course,
  session,
  enrolled,
  close,
  signIn,
  saved,
}: {
  course: Course
  session: Session | null
  enrolled: boolean
  close: () => void
  signIn: () => void
  saved: () => void
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  return (
    <Dialog title={course.title} close={busy ? () => {} : close}>
      <div className="detail-icons">
        <CourseIcon course={course} />
        <Status course={course} />
      </div>
      <div className="course-code">{course.code}</div>
      <h2>{course.title}</h2>
      {course.description && <p className="muted">{course.description}</p>}
      <div className="detail-meta">
        <Metadata course={course} />
        {!demo && (
          <p>
            <span>Course ID</span>
            <strong>{course.id}</strong>
          </p>
        )}
        {course.instructor && (
          <p>
            <span>Faculty</span>
            <strong>{course.instructor}</strong>
          </p>
        )}
      </div>
      {error && (
        <p role="alert" className="error-text">
          {error}
        </p>
      )}
      {session?.user.role !== 'faculty' && (
        <button
          className="primary"
          disabled={busy || enrolled || !isOpen(course)}
          onClick={async () => {
            if (!session) {
              signIn()
              return
            }
            setBusy(true)
            setError('')
            try {
              await enroll(session, course.id)
              saved()
            } catch (err) {
              setError(messageOf(err))
              setBusy(false)
            }
          }}
        >
          {enrolled ? (
            <>
              <Icon name="check" size={16} />
              Already enrolled
            </>
          ) : busy ? (
            'Enrolling…'
          ) : !isOpen(course) ? (
            'Enrollment closed'
          ) : session ? (
            'Enroll in course'
          ) : (
            'Sign in to enroll'
          )}
        </button>
      )}
    </Dialog>
  )
}
