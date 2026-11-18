export type Role = 'student' | 'faculty'
export type User = { id: string; name: string; role: Role }
export type Session = {
  user: User
  token?: string
  confirmedCourseIds?: string[]
}
type GatewayUser = { id: number; fullName: string; role: Role }
type GatewayCourse = {
  id: number
  code: string
  title: string
  description: string
  maxSlots: number
  enrolledCount: number
  isOpen: boolean
}
export type Course = {
  id: string
  code: string
  title: string
  slots: number
  units?: number
  isOpen?: boolean
  description?: string
  instructor?: string
}
export type Grade = {
  courseCode: string
  grade: string
  title?: string
  term?: string
}
export type GradeRow = {
  studentId: string
  courseCode: string
  grade: string
  term: string
}

export type ImportRow = Omit<GradeRow, 'courseCode'> &
  ({ courseCode: string } | { courseId: number })

const apiUrl = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/$/, '')
export const demo = import.meta.env.MODE === 'demo'
export const semester = 'First semester'
export const year = 'AY 2026–2027'
export const accounts: Record<Role, User> = {
  student: { id: '3', name: 'John Doe', role: 'student' },
  faculty: { id: '2', name: 'Jane Doe', role: 'faculty' },
}

const catalog: Course[] = [
  {
    id: '1',
    code: 'STDISCM',
    title: 'Distributed Systems',
    slots: 24,
    units: 3,
    instructor: 'Dr. John Doe',
    description:
      'Explore fault tolerance, replication, and communication between services in a distributed system.',
  },
  {
    id: '2',
    code: 'STADVDB',
    title: 'Database Management Systems',
    slots: 18,
    units: 3,
    instructor: 'Prof. Jane Doe',
    description:
      'Study relational modeling, transaction processing, and query optimization.',
  },
  {
    id: '3',
    code: 'CSNETWK',
    title: 'Computer Networks',
    slots: 0,
    units: 3,
    instructor: 'Dr. John Doe',
    description:
      'Learn how network protocols, routing, and sockets connect computers.',
  },
  {
    id: '4',
    code: 'CCPROG3',
    title: 'Object-Oriented Programming',
    slots: 32,
    units: 3,
    instructor: 'Prof. Jane Doe',
    description:
      'Design software using classes, interfaces, and object-oriented patterns.',
  },
  {
    id: '5',
    code: 'HCI101',
    title: 'Human–Computer Interaction',
    slots: 12,
    units: 3,
    instructor: 'Dr. John Doe',
    description:
      'Apply usability research and interaction design to build accessible interfaces.',
  },
  {
    id: '6',
    code: 'CSSE101',
    title: 'Software Engineering',
    slots: 16,
    units: 3,
    instructor: 'Prof. Jane Doe',
    description:
      'Practice software design, testing, and delivery as part of a project team.',
  },
]
type DemoRecords = { added: string[]; grades: GradeRow[] }
const recordsKey = 'campusfolio.demo.records.v1'
const sessionKey = demo
  ? 'campusfolio.demo.session'
  : 'campusfolio.session.' + apiUrl
const initialEnrollment = ['4', '6']
function records(): DemoRecords {
  return JSON.parse(
    localStorage.getItem(recordsKey) || '{"added":[],"grades":[]}',
  )
}
function demoCourses(data: DemoRecords): Course[] {
  return catalog.map((course) => ({
    ...course,
    slots: course.slots - Number(data.added.includes(course.id)),
  }))
}
export const isOpen = (course: Course) =>
  course.slots > 0 && course.isOpen !== false
export const messageOf = (error: unknown) =>
  error instanceof Error
    ? error.message
    : 'Something went wrong. Please try again.'

export function readSession(): Session | null {
  const saved = sessionStorage.getItem(sessionKey)
  if (saved === null) return demo ? { user: accounts.student } : null
  try {
    const session = JSON.parse(saved) as Session | null
    if (
      !session?.user?.name ||
      !session.user.id ||
      !['student', 'faculty'].includes(session.user.role) ||
      (!demo && !session.token)
    )
      return null
    return session
  } catch {
    return null
  }
}

async function request<T>(
  path: string,
  token?: string,
  body?: unknown,
  signal?: AbortSignal,
): Promise<T | undefined> {
  let response: Response
  try {
    response = await fetch(apiUrl + path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: {
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...(token ? { Authorization: 'Bearer ' + token } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: signal
        ? AbortSignal.any([signal, AbortSignal.timeout(8000)])
        : AbortSignal.timeout(8000),
    })
  } catch {
    throw new Error('The service could not be reached. Please try again.')
  }
  if (!response.ok) {
    const data = await response.json().catch(() => null)
    const expired =
      response.status === 401 ||
      (response.status === 403 && data?.error === 'Token expired or invalid')
    if (expired && token && readSession()?.token === token) {
      sessionStorage.setItem(sessionKey, 'null')
      window.dispatchEvent(new Event('choochoobrains:expired'))
    }
    throw new Error(
      data?.error ||
        (response.status === 404
          ? 'This feature is unavailable on the gateway.'
          : 'The request could not be completed. Please try again.'),
    )
  }
  const content = await response.text()
  return content ? JSON.parse(content) : undefined
}

function gatewayUser(user?: GatewayUser): User {
  if (
    !user ||
    !Number.isInteger(user.id) ||
    !user.fullName?.trim() ||
    !['student', 'faculty'].includes(user.role)
  ) {
    throw new Error('The gateway returned an incomplete account.')
  }
  return { id: String(user.id), name: user.fullName, role: user.role }
}

export async function login(
  role: Role,
  email: string,
  password: string,
): Promise<Session> {
  let session: Session
  if (demo) {
    session = { user: accounts[role] }
  } else {
    const result = await request<{ token: string; user: GatewayUser }>(
      '/auth/login',
      undefined,
      { email: email.trim(), password },
    )
    if (!result?.token)
      throw new Error('The gateway did not return a session token.')
    session = { token: result.token, user: gatewayUser(result.user) }
  }
  sessionStorage.setItem(sessionKey, JSON.stringify(session))
  return session
}

export async function refreshSession(session: Session) {
  const result = await request<{ user: GatewayUser }>('/auth/me', session.token)
  const current = readSession()
  if (!current || current.token !== session.token) return null
  const refreshed = { ...current, user: gatewayUser(result?.user) }
  sessionStorage.setItem(sessionKey, JSON.stringify(refreshed))
  return refreshed
}

async function saveRecord(
  path: string,
  token: string | undefined,
  body: unknown,
  signal?: AbortSignal,
) {
  const result = await request<{ success: boolean; message: string }>(
    path,
    token,
    body,
    signal,
  )
  if (!result?.success)
    throw new Error(
      result?.message || 'The gateway did not confirm the change.',
    )
}
export async function logout(session: Session) {
  try {
    if (!demo) await request('/auth/logout', session.token, {})
  } finally {
    sessionStorage.setItem(sessionKey, 'null')
  }
}

export async function getCourses(session: Session | null): Promise<Course[]> {
  if (demo) return demoCourses(records())
  const courses = await request<GatewayCourse[]>('/courses', session?.token)
  if (!Array.isArray(courses))
    throw new Error('The gateway did not return a course list.')
  return courses.map((c) => ({
    id: String(c.id),
    code: c.code,
    title: c.title,
    description: c.description,
    slots: Math.max(0, c.maxSlots - c.enrolledCount),
    isOpen: c.isOpen,
  }))
}
export async function getDemoEnrollment(): Promise<Course[]> {
  const data = records()
  return demoCourses(data).filter((course) =>
    [...initialEnrollment, ...data.added].includes(course.id),
  )
}
export async function enroll(session: Session, courseId: string) {
  if (session.user.role !== 'student')
    throw new Error('Sign in as a student to enroll.')
  if (!demo) {
    await saveRecord('/courses/enroll', session.token, {
      courseId: Number(courseId),
    })
    const current = readSession()
    if (current && current.token === session.token) {
      const ids = new Set(current.confirmedCourseIds)
      ids.add(courseId)
      sessionStorage.setItem(
        sessionKey,
        JSON.stringify({ ...current, confirmedCourseIds: [...ids] }),
      )
    }
    return
  }
  const data = records()
  const course = demoCourses(data).find((item) => item.id === courseId)
  if (!course || !isOpen(course))
    throw new Error('This course is no longer open.')
  if ([...initialEnrollment, ...data.added].includes(courseId))
    throw new Error('You are already enrolled in this course.')
  data.added.push(courseId)
  localStorage.setItem(recordsKey, JSON.stringify(data))
}
export async function getGrades(session: Session): Promise<Grade[]> {
  if (!demo) {
    const grades = await request<(Grade & { courseTitle: string })[]>(
      '/grades',
      session.token,
    )
    if (!Array.isArray(grades))
      throw new Error('The gateway did not return a grade list.')
    return grades.map(({ courseCode, courseTitle, grade, term }) => ({
      courseCode,
      title: courseTitle,
      grade,
      term,
    }))
  }
  const previous = [
    {
      courseCode: 'CCPROG2',
      title: 'Programming with Linear Data Structures',
      grade: '1.25',
      term: 'Second semester · AY 2025–2026',
    },
    {
      courseCode: 'CCICOMP',
      title: 'Introduction to Computing',
      grade: '1.50',
      term: 'First semester · AY 2025–2026',
    },
  ]
  return [
    ...records()
      .grades.filter((row) => row.studentId === session.user.id)
      .map((row) => ({
        ...row,
        title: catalog.find((course) => course.code === row.courseCode)?.title,
      })),
    ...previous,
  ]
}
export async function uploadGrades(
  session: Session,
  rows: ImportRow[],
  start: number,
  confirmed: (count: number) => void,
  signal: AbortSignal,
) {
  if (session.user.role !== 'faculty')
    throw new Error('Sign in as faculty to upload grades.')
  if (!demo) {
    const remaining = rows.slice(start)
    // A file using numeric IDs needs only the grades service.
    const courses = remaining.some((row) => 'courseCode' in row)
      ? await getCourses(session)
      : []
    const byCode = new Map(
      courses.map((c) => [c.code.toUpperCase(), Number(c.id)]),
    )
    const payloads = remaining.map((row, index) => {
      const courseId =
        'courseId' in row ? row.courseId : byCode.get(row.courseCode)
      if (!courseId)
        throw new Error(
          'Unknown course code in record ' + (start + index + 1) + '.',
        )
      return {
        studentId: Number(row.studentId),
        courseId,
        grade: row.grade,
        term: row.term,
      }
    })
    for (const [index, payload] of payloads.entries()) {
      signal.throwIfAborted()
      try {
        await saveRecord('/grades/upload', session.token, payload, signal)
      } catch (error) {
        throw new Error(
          'Record ' + (start + index + 1) + ': ' + messageOf(error),
          { cause: error },
        )
      }
      confirmed(start + index + 1)
    }
    return
  }
  const data = records()
  for (const [index, row] of rows.entries()) {
    const course = catalog.find((item) =>
      'courseCode' in row
        ? item.code === row.courseCode
        : item.id === String(row.courseId),
    )
    if (course?.instructor !== 'Prof. Jane Doe')
      throw new Error(
        'Row ' + (index + 2) + ' must use a course assigned to your account.',
      )
    if (
      row.studentId !== accounts.student.id ||
      ![...initialEnrollment, ...data.added].includes(course.id)
    ) {
      throw new Error(
        'The student in row ' +
          (index + 2) +
          ' is not enrolled in this course.',
      )
    }
    data.grades = data.grades.filter(
      (g) =>
        g.studentId !== row.studentId ||
        g.courseCode !== course.code ||
        g.term !== row.term,
    )
    data.grades.unshift({
      studentId: row.studentId,
      courseCode: course.code,
      grade: row.grade,
      term: row.term,
    })
  }
  localStorage.setItem(recordsKey, JSON.stringify(data))
}
