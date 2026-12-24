import { NavLink } from 'react-router'

/** The title and the two lists of games. */
export function GamesTabs() {
  return (
    <>
      <h2 className="font-serif text-4xl">My games</h2>
      <nav aria-label="My games" className="mt-4 flex gap-1">
        {[
          { to: '/games', label: 'Saved' },
          { to: '/games/chess-com', label: 'Chess.com' },
        ].map(({ to, label }) => (
          <NavLink
            key={to}
            to={to}
            end
            className="inline-flex h-11 items-center rounded-md px-3 text-muted transition-colors duration-150 hover:text-ivory aria-[current=page]:bg-raised aria-[current=page]:font-semibold aria-[current=page]:text-ivory"
          >
            {label}
          </NavLink>
        ))}
      </nav>
    </>
  )
}
