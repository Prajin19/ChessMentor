import { Link, useNavigate } from 'react-router'
import { buttonClass } from '../../ui/Button'
import { PageTitle } from '../../ui/PageTitle'
import { useMe } from '../account/account'
import { useVisitorPlayer } from '../chesscom/chesscom'
import { ProfileForm } from '../chesscom/ProfileForm'
import { chessAt } from '../game/game'
import { useGameStore } from '../game/gameStore'
import { useMentorStore } from '../mentor/mentorStore'
import { BoardObject, LessonsNotebook, OpeningsBook, ProgressMedal, PuzzleCard } from './objects'

/** A chess player's desk seen from above. Each object on it opens a part of the site. */
export function HomePage() {
  const line = useGameStore((state) => state.line)
  const started = line.moves.length > 0
  const playing = useMentorStore(({ game }) => game !== null && !game.result)

  return (
    <div className="desk">
      <PageTitle>Home</PageTitle>
      <Grain />
      <div className="mx-auto max-w-[84rem] px-4 pt-6 pb-10 lg:px-8 lg:pt-7">
        <div className="lg:flex lg:items-end lg:gap-10">
          <h2 className="font-serif text-[clamp(3rem,2rem+4vw,5rem)] leading-none tracking-tight lg:whitespace-nowrap">Take a seat</h2>
          <p className="mt-3 max-w-[46ch] text-lg text-muted lg:mt-0 lg:mb-1">
            Learn chess with lessons, puzzles and a mentor who plays at your level. Pick anything on the table to begin.
          </p>
          <div className="mt-5 flex flex-wrap gap-2 *:grow sm:*:grow-0 lg:mt-0 lg:mb-1 lg:ml-auto lg:flex-nowrap">
            <Link to="/mentor" className={buttonClass('primary')}>
              {playing ? 'Continue against the mentor' : 'Play the mentor'}
            </Link>
            <Link to="/board" className={buttonClass('solid')}>
              {started ? 'Continue your game' : 'Start playing'}
            </Link>
          </div>
        </div>

        <nav aria-label="On the desk" className="desk-top mt-8">
          <BoardObject chess={chessAt(line)} untouched={!started} />
          <LessonsNotebook />
          <OpeningsBook />
          <PuzzleCard />
          <ScoreSheet />
          <ProgressMedal />
        </nav>
      </div>
    </div>
  )
}

const written = [
  ['1.', 'e4', 'e5'],
  ['2.', 'Nf3', 'd6'],
  ['3.', 'd4', 'Bg4'],
]

/** Takes the Chess.com profile, so this one is more than a link. */
function ScoreSheet() {
  const navigate = useNavigate()
  const { user, isPending } = useMe()
  const visitor = useVisitorPlayer((state) => state.username)
  const username = user ? user.chessComUsername : visitor
  return (
    <div className="desk-object paper rounded-sm p-5 [--tilt:-1deg] [grid-area:sheet]">
      <Link to="/games/chess-com" className="font-serif text-2xl leading-tight decoration-1 underline-offset-4 hover:underline">
        My games
      </Link>
      <div aria-hidden="true" className="mt-2 grid grid-cols-[2.5rem_1fr_1fr] border-t border-line font-serif text-muted">
        {written.flat().map((text, index) => (
          <span key={index} className="border-b border-line px-1 py-0.5">
            {text}
          </span>
        ))}
      </div>
      <div className="mt-4">
        {!isPending &&
          (username ? (
            <p className="text-muted">
              Your games from Chess.com are ready, {username}. Open one to go through it with the coach.
            </p>
          ) : (
            <ProfileForm onAdded={() => void navigate('/games/chess-com')} />
          ))}
      </div>
    </div>
  )
}

/** The grain of the wood. */
function Grain() {
  return (
    <svg aria-hidden="true" className="desk-grain">
      <filter id="grain" x="0" y="0" width="100%" height="100%">
        <feTurbulence type="fractalNoise" baseFrequency="0.002 0.075" numOctaves="5" seed="7" />
        <feColorMatrix values="0 0 0 0 0.05  0 0 0 0 0.02  0 0 0 0 0.01  0 4.5 0 0 -1.95" />
      </filter>
      <rect width="100%" height="100%" filter="url(#grain)" />
    </svg>
  )
}
