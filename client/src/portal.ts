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

const sessionKey = 'campusfolio.session.' + apiUrl

export const isOpen = (course: Course) =>
  course.slots > 0 && course.isOpen !== false
export const messageOf = (error: unknown) =>
  error instanceof Error
    ? error.message
    : 'Something went wrong. Please try again.'

export function readSession(): Session | null {
  const saved = sessionStorage.getItem(sessionKey)
  if (saved === null) return null
  try {
    const session = JSON.parse(saved) as Session | null
    if (
      !session?.user?.name ||
      !session.user.id ||
      !['student', 'faculty'].includes(session.user.role)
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
  email: string,
  password: string,
): Promise<Session> {
  const result = await request<{ token: string; user: GatewayUser }>(
    '/auth/login',
    undefined,
    { email: email.trim(), password },
  )
  if (!result?.token)
    throw new Error('The gateway did not return a session token.')
  const session = { token: result.token, user: gatewayUser(result.user) }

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
    await request('/auth/logout', session.token, {})
  } finally {
    sessionStorage.setItem(sessionKey, 'null')
  }
}

export async function getCourses(session: Session | null): Promise<Course[]> {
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

export async function enroll(session: Session, courseId: string) {
  if (session.user.role !== 'student')
    throw new Error('Sign in as a student to enroll.')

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

export async function getGrades(session: Session): Promise<Grade[]> {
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

export async function uploadGrades(
  session: Session,
  rows: ImportRow[],
  start: number,
  confirmed: (count: number) => void,
  signal: AbortSignal,
) {
  if (session.user.role !== 'faculty')
    throw new Error('Sign in as faculty to upload grades.')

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
