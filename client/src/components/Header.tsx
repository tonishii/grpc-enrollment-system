import { useEffect, useRef, useState } from 'react'
import { demo, logout } from '../portal'
import type { Session } from '../portal'
import { Brand, Icon } from './Icon'
import type { IconName } from './Icon'
import type { Page } from '../App'

export function Header({
  page,
  session,
  showLogin,
  signedOut,
}: {
  page: Page
  session: Session | null
  showLogin: () => void
  signedOut: (message: string) => void
}) {
  const faculty = session?.user.role === 'faculty'
  const menu = useRef<HTMLDetailsElement>(null)
  const [signingOut, setSigningOut] = useState(false)
  const openLogin = () => {
    if (menu.current) menu.current.open = false
    showLogin()
  }
  useEffect(() => {
    const outside = (e: PointerEvent) => {
      if (menu.current && !menu.current.contains(e.target as Node))
        menu.current.open = false
    }
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && menu.current?.open) {
        menu.current.open = false
        menu.current.querySelector('summary')?.focus()
      }
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('keydown', escape)
    }
  }, [])
  const nav: { page: Page; title: string; icon: IconName }[] = [
    { page: 'catalog', title: 'Course catalog', icon: 'grid' },
    ...(!faculty
      ? [
          {
            page: 'enrollment' as const,
            title: demo ? 'My enrollment' : 'Receipts',
            icon: 'book' as const,
          },
        ]
      : []),
    {
      page: 'grades',
      title: faculty ? 'Upload grades' : 'My grades',
      icon: 'cap',
    },
  ]
  return (
    <header className="topbar">
      <div className="topbar-inner">
        <a
          className="brand-link"
          href="#catalog"
          aria-label="ChooChooBrains home"
        >
          <Brand />
        </a>

        {session ? (
          <details className="account-menu" ref={menu}>
            <summary aria-label="Account menu">
              <span className="avatar">
                {session.user.name
                  .split(' ')
                  .filter(Boolean)
                  .slice(0, 2)
                  .map((word) => word[0])
                  .join('')}
              </span>
              <span className="account-name">
                <strong>{session.user.name}</strong>
                <small>{faculty ? 'Faculty' : 'Student'}</small>
              </span>
              <Icon name="down" size={14} />
            </summary>
            <div className="dropdown">
              {demo && (
                <>
                  <span className="menu-label">Demo workspace</span>
                  <button onClick={openLogin}>
                    <Icon name="users" size={16} />
                    Switch account
                  </button>
                </>
              )}
              <button
                disabled={signingOut}
                onClick={async () => {
                  setSigningOut(true)
                  let message = 'Signed out.'
                  try {
                    await logout(session)
                  } catch {
                    message =
                      'Signed out on this device. Gateway logout could not be confirmed.'
                  }
                  signedOut(message)
                }}
              >
                <Icon name="logout" size={16} />
                {signingOut ? 'Signing out…' : 'Sign out'}
              </button>
            </div>
          </details>
        ) : (
          <button className="sign-in" onClick={openLogin}>
            Sign in
            <Icon name="arrow" size={15} />
          </button>
        )}
      </div>
      <div className="nav-bar">
        <nav aria-label="Main navigation">
          {nav.map((item) => (
            <a
              className={page === item.page ? 'active' : ''}
              aria-current={page === item.page ? 'page' : undefined}
              key={item.page}
              href={'#' + item.page}
            >
              <Icon name={item.icon} size={17} />
              {item.title}
            </a>
          ))}
        </nav>
      </div>
    </header>
  )
}
