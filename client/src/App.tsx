import { useCallback, useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import {
  demo,
  getCourses,
  getDemoEnrollment,
  getGrades,
  messageOf,
  readSession,
  refreshSession,
  semester,
  year,
} from './portal'
import type { Course, Session } from './portal'
import { Icon } from './components/Icon'
import { Header } from './components/Header'
import globe from './assets/tango-globe.svg'
import { CourseCatalog, CourseDetails, CourseList } from './components/Courses'
import { Login } from './components/Login'
import { GradeUpload } from './components/GradeUpload'

export type Page = 'catalog' | 'enrollment' | 'grades'
function locationPage(): Page {
  const hash = window.location.hash.slice(1)
  return hash === 'enrollment' || hash === 'grades' ? hash : 'catalog'
}

function useResource<T>(load: () => Promise<T>, enabled = true) {
  const [version, setVersion] = useState(0)
  const [result, setResult] = useState<{
    data?: T
    error?: string
    version: number
  }>({ version: -1 })
  useEffect(() => {
    if (!enabled) return
    let active = true
    load()
      .then((data) => {
        if (active) setResult({ data, version })
      })
      .catch((error) => {
        if (active) setResult({ error: messageOf(error), version })
      })
    return () => {
      active = false
    }
  }, [load, version, enabled])
  return {
    ...(result.version === version ? result : {}),
    retry: () => setVersion((v) => v + 1),
  }
}
function Resource<T>({
  value,
  children,
}: {
  value: { data?: T; error?: string; retry: () => void }
  children: (data: T) => ReactNode
}) {
  if (value.error)
    return (
      <div className="service-error" role="alert">
        <p>{value.error}</p>
        <button className="text-link" onClick={value.retry}>
          Try again
        </button>
      </div>
    )
  if (value.data === undefined)
    return (
      <p className="loading" role="status">
        Loading…
      </p>
    )
  return children(value.data)
}

function Portal({
  session,
  changeSession,
  notice,
  announce,
}: {
  session: Session | null
  changeSession: (session: Session | null) => void
  notice: string
  announce: (text: string) => void
}) {
  const [page, setPage] = useState<Page>(locationPage)
  const [loginOpen, setLoginOpen] = useState(false)
  const [selected, setSelected] = useState<Course | null>(null)
  const faculty = session?.user.role === 'faculty'
  const student = session?.user.role === 'student'
  const catalog = useResource(
    useCallback(() => getCourses(session), [session]),
    (demo || !!session) &&
      (page === 'catalog' || (!demo && student && page === 'enrollment')),
  )
  const demoEnrollment = useResource(
    getDemoEnrollment,
    demo && student && page !== 'grades',
  )
  const enrollment = demo
    ? demoEnrollment
    : {
        ...catalog,
        data: catalog.data?.filter((course) =>
          session?.confirmedCourseIds?.includes(course.id),
        ),
      }
  const grades = useResource(
    useCallback(() => getGrades(session!), [session]),
    page === 'grades' && student,
  )
  useEffect(() => {
    const route = () => {
      setPage(locationPage())
      setSelected(null)
      window.scrollTo({ top: 0 })
    }
    window.addEventListener('hashchange', route)
    return () => window.removeEventListener('hashchange', route)
  }, [])
  const title = {
    catalog: 'Course catalog',
    enrollment: demo ? 'My enrollment' : 'Enrollment receipts',
    grades: faculty ? 'Upload grades' : 'My grades',
  }[page]
  const subtitle =
    page === 'catalog'
      ? 'Explore courses and plan your enrollment for the semester.'
      : page === 'enrollment'
        ? demo
          ? 'Review the courses in your current enrollment.'
          : 'Courses the gateway confirmed during this sign-in.'
        : faculty
          ? 'Submit grade records for the courses you teach.'
          : 'View your grades from previous academic terms.'
  const showLogin = () => {
    setSelected(null)
    setLoginOpen(true)
  }
  const recordsLink = (
    <a className="grade-link" href="#grades">
      <span className="grade-icon">
        <Icon name={faculty ? 'upload' : 'cap'} size={22} />
      </span>
      <span>
        <strong>{faculty ? 'Grade uploads' : 'Academic records'}</strong>
        <small>
          {faculty ? 'Submit course grades' : 'View your grade history'}
        </small>
      </span>
      <Icon name="right" size={16} />
    </a>
  )
  return (
    <>
      <a
        className="skip-link"
        href="#main-content"
        onClick={(e) => {
          e.preventDefault()
          document.getElementById('main-content')?.focus()
        }}
      >
        Skip to content
      </a>
      <Header
        page={page}
        session={session}
        showLogin={showLogin}
        signedOut={(message) => {
          window.location.hash = 'catalog'
          changeSession(null)
          announce(message)
        }}
      />
      <main className="workspace" id="main-content" tabIndex={-1}>
        <section className="hero">
          <div className="hero-art" aria-hidden="true">
            <div className="wave wave-back" />
            <div className="wave wave-front" />
            <div className="globe-scene">
              <span className="orbit" />
              <img className="globe" src={globe} alt="" />
              <span className="orbit orbit-front" />
              <i className="bubble bubble-one" />
              <i className="bubble bubble-two" />
              <i className="bubble bubble-three" />
            </div>
          </div>
          <div className="hero-content">
            <div className="portal-label">
              <span />
              {faculty
                ? 'Faculty portal'
                : session
                  ? 'Student portal'
                  : 'Academic portal'}
            </div>
            <h1>{title}</h1>
            <p>{subtitle}</p>
            {demo && (
              <div className="term">
                <Icon name="calendar" size={15} />
                {semester}
                <i />
                {year}
              </div>
            )}
          </div>
        </section>
        <div className="content-grid">
          <div className="primary-column">
            {!session && (!demo || page !== 'catalog') ? (
              <div className="empty-state">
                <Icon name="book" size={27} />
                <h2>
                  Sign in to view{' '}
                  {page === 'catalog'
                    ? 'the course catalog'
                    : page === 'grades'
                      ? 'your grades'
                      : 'your enrollment'}
                </h2>
                <button className="primary" onClick={showLogin}>
                  Sign in
                </button>
              </div>
            ) : page === 'catalog' ? (
              <Resource value={catalog}>
                {(courses) => (
                  <CourseCatalog courses={courses} select={setSelected} />
                )}
              </Resource>
            ) : page === 'enrollment' ? (
              faculty ? (
                <div className="empty-state">
                  <h2>Enrollment is available to students</h2>
                  <a href="#catalog" className="text-link">
                    Browse the catalog
                  </a>
                </div>
              ) : (
                <Resource value={enrollment}>
                  {(courses) => (
                    <>
                      <div className="section-heading">
                        <Icon name="book" size={20} />
                        <h2>
                          {demo ? 'Enrolled courses' : 'Confirmed this sign-in'}
                        </h2>
                        <span className="count">{courses.length}</span>
                      </div>
                      {courses.length ? (
                        <CourseList courses={courses} select={setSelected} />
                      ) : (
                        <div className="empty-state">
                          <h3>
                            {demo
                              ? 'No enrolled courses yet'
                              : 'No new confirmations this sign-in'}
                          </h3>
                          <a href="#catalog" className="text-link">
                            Browse the catalog
                          </a>
                        </div>
                      )}
                    </>
                  )}
                </Resource>
              )
            ) : faculty ? (
              <GradeUpload session={session!} />
            ) : (
              <Resource value={grades}>
                {(items) => (
                  <>
                    <div className="section-heading">
                      <Icon name="cap" size={21} />
                      <h2>Grade history</h2>
                      <span className="count">{items.length}</span>
                    </div>
                    {items.length ? (
                      <div className="panel table-scroll">
                        <table>
                          <thead>
                            <tr>
                              <th>Course</th>
                              <th>Academic term</th>
                              <th>Grade</th>
                            </tr>
                          </thead>
                          <tbody>
                            {items.map((g, i) => (
                              <tr key={i}>
                                <td>
                                  <span className="course-code">
                                    {g.courseCode}
                                  </span>
                                  {g.title && (
                                    <strong className="grade-title">
                                      {g.title}
                                    </strong>
                                  )}
                                </td>
                                <td>{g.term || '—'}</td>
                                <td>
                                  <span className="grade-value">{g.grade}</span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <div className="empty-state">
                        <h3>No grades posted yet</h3>
                      </div>
                    )}
                  </>
                )}
              </Resource>
            )}
          </div>
          <aside>
            {student && page !== 'grades' && (
              <section className="summary panel">
                <div className="summary-title">
                  <span className="summary-icon">
                    <Icon name="summary" size={19} />
                  </span>
                  <h2>{demo ? 'Enrollment summary' : 'Enrollment receipts'}</h2>
                </div>
                <Resource value={enrollment}>
                  {(items) => (
                    <>
                      <div className="metrics">
                        <div>
                          <strong>
                            {items.length.toString().padStart(2, '0')}
                          </strong>
                          <span>
                            {demo
                              ? 'Enrolled courses'
                              : 'Confirmed this sign-in'}
                          </span>
                        </div>
                        {demo && items.every((c) => c.units !== undefined) && (
                          <div>
                            <strong>
                              {items
                                .reduce((n, c) => n + (c.units || 0), 0)
                                .toString()
                                .padStart(2, '0')}
                            </strong>
                            <span>Total units</span>
                          </div>
                        )}
                      </div>
                      <h3 className="mini-heading">
                        {demo ? 'Your courses' : 'Confirmed courses'}
                      </h3>
                      {items.length ? (
                        <ul className="mini-list">
                          {items.map((c) => (
                            <li key={c.id}>
                              <span className="mini-check">
                                <Icon name="check" size={11} />
                              </span>
                              <button onClick={() => setSelected(c)}>
                                <strong>{c.code}</strong>
                                <span>{c.title}</span>
                              </button>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="muted">
                          {demo
                            ? 'Your enrolled courses will appear here.'
                            : 'New enrollments confirmed during this sign-in appear here.'}
                        </p>
                      )}
                      <a
                        className="primary"
                        href={
                          page === 'enrollment' ? '#catalog' : '#enrollment'
                        }
                      >
                        {page === 'enrollment'
                          ? 'Browse course catalog'
                          : demo
                            ? 'View my enrollment'
                            : 'View receipts'}
                        <Icon name="arrow" size={16} />
                      </a>
                    </>
                  )}
                </Resource>
              </section>
            )}
            {page !== 'grades' ? (
              recordsLink
            ) : (
              <a className="grade-link" href="#catalog">
                <span className="grade-icon">
                  <Icon name="grid" size={20} />
                </span>
                <span>
                  <strong>Course catalog</strong>
                  <small>Browse course offerings</small>
                </span>
                <Icon name="right" size={16} />
              </a>
            )}
          </aside>
        </div>
      </main>
      <footer>
        <span>ChooChooBrains</span>
        <span>{demo ? 'Demo workspace' : 'Academic portal'}</span>
      </footer>
      {selected && (
        <CourseDetails
          key={selected.id}
          course={catalog.data?.find((c) => c.id === selected.id) || selected}
          session={session}
          enrolled={!!enrollment.data?.some((c) => c.id === selected.id)}
          close={() => setSelected(null)}
          signIn={showLogin}
          saved={() => {
            catalog.retry()
            if (demo) demoEnrollment.retry()
            else {
              const current = readSession()
              if (current && current.token === session?.token)
                changeSession(current)
            }
            setSelected(null)
            announce('Enrolled in ' + selected.title + '.')
          }}
        />
      )}
      {loginOpen && (
        <Login
          close={() => setLoginOpen(false)}
          complete={(s) => {
            window.location.hash = 'catalog'
            setLoginOpen(false)
            changeSession(s)
            announce('Signed in as ' + s.user.name + '.')
          }}
        />
      )}
      {notice && (
        <div className="toast" role="status">
          {notice}
          <button aria-label="Dismiss message" onClick={() => announce('')}>
            <Icon name="close" size={15} />
          </button>
        </div>
      )}
    </>
  )
}
export default function App() {
  const [session, setSession] = useState(readSession)
  const [notice, announce] = useState('')
  useEffect(() => {
    const expired = () => {
      setSession(null)
      announce('Your session has expired. Please sign in again.')
    }
    window.addEventListener('choochoobrains:expired', expired)
    let active = true
    const saved = readSession()
    if (!demo && saved?.token) {
      refreshSession(saved)
        .then((current) => {
          if (active && current) setSession(current)
        })
        .catch(() => {
          if (active && readSession()?.token === saved.token)
            announce('Account details could not be refreshed.')
        })
    }
    return () => {
      active = false
      window.removeEventListener('choochoobrains:expired', expired)
    }
  }, [])
  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => announce(''), 5500)
    return () => window.clearTimeout(timer)
  }, [notice])
  return (
    <Portal
      key={session?.user.id || 'guest'}
      session={session}
      changeSession={setSession}
      notice={notice}
      announce={announce}
    />
  )
}
