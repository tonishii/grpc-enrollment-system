import { useState } from 'react'
import { accounts, demo, login, messageOf } from '../portal'
import type { Role, Session } from '../portal'
import { Dialog } from './Dialog'
import { Icon } from './Icon'

export function Login({
  complete,
  close,
}: {
  complete: (session: Session) => void
  close: () => void
}) {
  const [role, setRole] = useState<Role>('student')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  return (
    <Dialog title="Sign in to ChooChooBrains" close={busy ? () => {} : close}>
      <span className="dialog-icon">
        <Icon name="book" size={25} />
      </span>
      <h2>Sign in to ChooChooBrains</h2>
      <p className="muted">
        {demo
          ? 'Choose an account to explore the demo workspace.'
          : 'Use your university account to access the portal.'}
      </p>
      <form
        className="stack-form"
        onSubmit={async (e) => {
          e.preventDefault()
          setBusy(true)
          setError('')
          try {
            complete(await login(role, email, password))
          } catch (err) {
            setError(messageOf(err))
            setBusy(false)
          }
        }}
      >
        {demo ? (
          <fieldset className="account-choices">
            <legend>Demo account</legend>
            {(['student', 'faculty'] as const).map((value) => (
              <label className="account-choice" key={value}>
                <input
                  type="radio"
                  name="role"
                  checked={role === value}
                  onChange={() => setRole(value)}
                />
                <span>
                  <strong>{accounts[value].name}</strong>
                  <small>{value === 'student' ? 'Student' : 'Faculty'}</small>
                </span>
              </label>
            ))}
          </fieldset>
        ) : (
          <>
            <label>
              Email address
              <input
                type="email"
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </label>
            <label>
              Password
              <input
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </label>
          </>
        )}
        {error && (
          <p role="alert" className="error-text">
            {error}
          </p>
        )}
        <button className="primary" disabled={busy}>
          {busy ? 'Signing in…' : 'Sign in'}
          <Icon name="arrow" size={16} />
        </button>
      </form>
    </Dialog>
  )
}
