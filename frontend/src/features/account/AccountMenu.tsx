import { Link, useLocation } from 'react-router'
import { Button, buttonClass } from '../../ui/Button'
import { useLogOut, useMe } from './account'

export function AccountMenu() {
  const { user, isPending } = useMe()
  const logOut = useLogOut()
  const { pathname } = useLocation()
  if (isPending) return null

  if (!user) {
    if (pathname === '/login' || pathname === '/register') return null
    return (
      <nav aria-label="Account" className="flex *:px-2 sm:gap-1 sm:*:px-3">
        <Link to="/login" state={{ from: pathname }} className={buttonClass('quiet')}>
          Log in
        </Link>
        <Link to="/register" state={{ from: pathname }} className={buttonClass('solid')}>
          Sign up
        </Link>
      </nav>
    )
  }

  return (
    <nav aria-label="Account" className="flex items-center *:px-2 sm:gap-1 sm:*:px-3">
      <span className="hidden max-w-28 truncate xl:max-w-48 text-muted lg:block">{user.displayName}</span>
      <Button variant="quiet" disabled={logOut.isPending} onClick={() => logOut.mutate()}>
        {logOut.isError ? 'Try logging out again' : 'Log out'}
      </Button>
    </nav>
  )
}
