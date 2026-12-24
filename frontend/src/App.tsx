import { useEffect, useRef, type RefObject } from 'react'
import { Link, Navigate, NavLink, Route, Routes, useLocation, useNavigationType } from 'react-router'
import { EngineCredit } from './EngineCredit'
import { useMe } from './features/account/account'
import { AccountMenu } from './features/account/AccountMenu'
import { AccountPage } from './features/account/AccountPage'
import { ForgotPasswordPage } from './features/account/ForgotPasswordPage'
import { ResetPasswordPage } from './features/account/ResetPasswordPage'
import { SettingsPage } from './features/account/SettingsPage'
import { ChessComPage } from './features/chesscom/ChessComPage'
import { GamePage } from './features/game/GamePage'
import { HealthStatus } from './features/health/HealthStatus'
import { HomePage } from './features/home/HomePage'
import { LessonPage } from './features/lessons/LessonPage'
import { LessonsPage } from './features/lessons/LessonsPage'
import { GamesPage } from './features/library/GamesPage'
import { MentorPage } from './features/mentor/MentorPage'
import { OpeningPage } from './features/openings/OpeningPage'
import { OpeningsPage } from './features/openings/OpeningsPage'
import { ProgressPage } from './features/progress/ProgressPage'
import { PuzzlesPage } from './features/puzzles/PuzzlesPage'

export default function App() {
  const main = useRef<HTMLElement>(null)
  useNewPage(main)
  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:top-3 focus:left-4 focus:z-50 focus:rounded-md focus:bg-ivory focus:px-4 focus:py-2 focus:text-canvas"
      >
        Skip to the content
      </a>
      <header className="flex flex-wrap items-center gap-x-6 px-4 pt-3 pb-3 lg:h-17 lg:flex-nowrap lg:px-8 lg:py-0">
        <h1 className="font-serif text-xl sm:text-2xl">
          <Link to="/">ChessMentor</Link>
        </h1>
        <MainMenu />
        <div className="order-2 ml-auto">
          <AccountMenu />
        </div>
      </header>
      <main ref={main} id="main" tabIndex={-1} className="flex-1 px-4 pb-6 outline-none lg:px-8">
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/board" element={<GamePage />} />
          <Route path="/mentor" element={<MentorPage />} />
          <Route path="/lessons" element={<LessonsPage />} />
          <Route path="/lessons/:slug" element={<LessonPage />} />
          <Route path="/openings" element={<OpeningsPage />} />
          <Route path="/openings/:slug" element={<OpeningPage />} />
          <Route path="/puzzles" element={<PuzzlesPage />} />
          <Route path="/progress" element={<ProgressPage />} />
          <Route path="/games" element={<GamesPage />} />
          <Route path="/games/chess-com" element={<ChessComPage />} />
          <Route path="/login" element={<AccountPage key="login" kind="login" />} />
          <Route path="/register" element={<AccountPage key="register" kind="register" />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route path="/account" element={<SettingsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      <footer className="flex flex-wrap justify-between gap-x-8 gap-y-2 px-4 pb-4 lg:px-8">
        <HealthStatus />
        <EngineCredit />
      </footer>
    </div>
  )
}

/**
 * A browser starts a new page at the top and tells screen readers about it. Here the page
 * changes without loading, so this does the same.
 */
function useNewPage(main: RefObject<HTMLElement | null>) {
  const { pathname } = useLocation()
  const navigation = useNavigationType()
  const shown = useRef(pathname)
  useEffect(() => {
    if (shown.current === pathname) return
    shown.current = pathname
    // Going back returns to where the reader was.
    if (navigation !== 'POP') window.scrollTo(0, 0)
    // Some pages choose a better place themselves, such as their first field.
    if (!main.current?.contains(document.activeElement)) main.current?.focus({ preventScroll: true })
  }, [pathname, navigation, main])
}

/** Sits beside the name on wide screens and below it on small ones. */
function MainMenu() {
  const { user } = useMe()
  const pages = [
    { to: '/board', label: 'Board' },
    { to: '/mentor', label: 'Mentor' },
    { to: '/lessons', label: 'Lessons' },
    { to: '/openings', label: 'Openings' },
    { to: '/puzzles', label: 'Puzzles' },
    // Saved games need an account, games from Chess.com don't.
    { to: user ? '/games' : '/games/chess-com', label: 'My games' },
    ...(user ? [{ to: '/progress', label: 'Progress' }] : []),
  ]
  return (
    <nav
      aria-label="Main"
      // The links don't fit in one row on a phone, so they make two.
      className="order-3 -mx-1.5 grid w-full grid-cols-3 sm:-mx-3 sm:flex lg:order-1 lg:mx-0 lg:w-auto"
    >
      {pages.map(({ to, label }) => (
        <NavLink
          key={to}
          to={to}
          className="inline-flex h-11 items-center rounded-md px-1.5 whitespace-nowrap sm:px-3 text-muted transition-colors duration-150 hover:text-ivory aria-[current=page]:font-semibold aria-[current=page]:text-ivory"
        >
          {label}
        </NavLink>
      ))}
    </nav>
  )
}
