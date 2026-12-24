import type { ReactNode } from 'react'
import { defaultPieces } from 'react-chessboard'
import { Link } from 'react-router'
import type { Chess } from 'chess.js'

interface ObjectProps {
  to: string
  label: string
  about: string
  className: string
  /** The drawing. The words are given separately, so that every object says where it leads. */
  children: (words: ReactNode) => ReactNode
}

/** Something on the desk. It lies a little crooked, and is picked up when someone points at it. */
function DeskObject({ to, label, about, className, children }: ObjectProps) {
  return (
    <Link to={to} className={`desk-object group ${className}`}>
      {children(
        <>
          <span className="block font-serif text-2xl leading-tight group-hover:underline group-hover:decoration-1 group-hover:underline-offset-4">
            {label}
          </span>
          {' '}
          <span className="mt-1 block text-sm leading-snug text-muted">
            {about}
          </span>
        </>,
      )}
    </Link>
  )
}

function Piece({ type, className = '' }: { type: string; className?: string }) {
  const Drawing = defaultPieces[type]!
  return (
    <span className={`block ${className}`}>
      <Drawing />
    </span>
  )
}

/** The board shows the game as the player left it. */
export function BoardObject({ chess, untouched }: { chess: Chess; untouched: boolean }) {
  return (
    <DeskObject to="/board" label="Board" about="Play, with a coach that explains each move." className="[grid-area:board]">
      {(words) => (
        <span className="wood-frame block rounded-lg p-[4.5%] pb-0">
          <span aria-hidden="true" className="grid aspect-square grid-cols-8 grid-rows-8 shadow-[0_0_0_2px_rgb(0_0_0/0.35)]">
            {chess.board().flatMap((row, rank) =>
              row.map((piece, file) => (
                <span key={`${rank}-${file}`} className={`min-h-0 ${(rank + file) % 2 === 0 ? 'bg-square-light' : 'bg-square-dark'}`}>
                  {piece && (
                    <Piece
                      type={piece.color + piece.type.toUpperCase()}
                      className={`relative size-full drop-shadow-[1px_3px_2px_rgb(0_0_0/0.45)] ${
                        untouched && piece.square === 'e2'
                          ? 'z-10 transition-transform duration-300 ease-out group-hover:-translate-y-[200%] group-focus-visible:-translate-y-[200%]'
                          : ''
                      }`}
                    />
                  )}
                </span>
              )),
            )}
          </span>
          <span className="block py-[2.5%] text-center">{words}</span>
        </span>
      )}
    </DeskObject>
  )
}

export function OpeningsBook() {
  return (
    <DeskObject
      to="/openings"
      label="Openings"
      about="Learn the first moves, then play them from memory."
      className="[--tilt:-2.5deg] [grid-area:book]"
    >
      {(words) => (
        <span className="paper book relative grid grid-cols-2 rounded-sm lg:min-h-64">
          <span aria-hidden="true" className="page-left grid content-center justify-items-center gap-2 px-3 py-5 font-serif text-muted">
            <Piece type="wB" className="w-14" />
            <span className="grid grid-cols-[auto_auto_auto] gap-x-2.5 leading-snug">
              <span>1.</span>
              <span>e4</span>
              <span>e5</span>
              <span>2.</span>
              <span>Nf3</span>
              <span>Nc6</span>
              <span>3.</span>
              <span>Bc4</span>
            </span>
          </span>
          <span className="page-right self-stretch px-4 py-6 lg:pt-9">{words}</span>
          <span
            aria-hidden="true"
            className="absolute -bottom-7 left-[calc(50%+0.6rem)] h-10 w-3 bg-[#9c3a30] [clip-path:polygon(0_0,100%_0,100%_100%,50%_82%,0_100%)]"
          />
        </span>
      )}
    </DeskObject>
  )
}

export function LessonsNotebook() {
  return (
    <DeskObject
      to="/lessons"
      label="Lessons"
      about="Start from how the pieces move."
      className="[--tilt:2deg] [grid-area:notes]"
    >
      {(words) => (
        <span className="paper notebook relative block rounded-md px-4 pt-9 pb-4 sm:pl-5">
          {words}
          {/* A knight's move, drawn by hand. */}
          <svg aria-hidden="true" viewBox="0 0 120 86" className="mt-3 block w-full max-w-40 text-muted" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round">
            <path d="M8 7c30-1 60 1 81-1M7 31c28 2 54-1 83 0M8 56c25-2 60 2 82 0M7 80c30 1 55-1 83 0M8 6c1 24-1 50 0 75M35 6c-1 26 1 50 0 74M62 7c1 20-1 52 0 73M89 6c-1 26 1 48 1 74" />
            <path d="M22 68C21 50 22 32 22 19c12-1 30 0 48-1m-8-6 9 6-8 7" stroke="#9c3a30" strokeWidth="2.6" strokeLinejoin="round" />
            <circle cx="22" cy="69" r="4" fill="#9c3a30" stroke="none" />
          </svg>
          <Pencil />
        </span>
      )}
    </DeskObject>
  )
}

function Pencil() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 170 16"
      className="absolute right-[-6%] bottom-[16%] w-[62%] rotate-[-58deg] drop-shadow-[2px_5px_3px_rgb(0_0_0/0.4)] transition-transform duration-300 ease-out group-hover:-translate-x-2 group-hover:rotate-[-50deg]"
    >
      <path d="M0 8 22 1v14z" fill="#e2c9a0" />
      <path d="M0 8l7-2.2v4.4z" fill="#2a2622" />
      <path d="M22 1h122v14H22z" fill="#3f6a50" />
      <path d="M22 1h122v4.5H22z" fill="#5a8a6c" />
      <path d="M144 1h9v14h-9z" fill="#b9b6ab" />
      <path d="M153 1h12a4 4 0 0 1 4 4v6a4 4 0 0 1-4 4h-12z" fill="#c07a6e" />
    </svg>
  )
}

// Mate in one: the queen goes to g7.
const puzzle: Record<string, string> = { '0-2': 'bK', '1-1': 'bP', '1-3': 'bP', '2-1': 'wP', '3-2': 'wQ' }

export function PuzzleCard() {
  return (
    <DeskObject to="/puzzles" label="Puzzles" about="Find the winning move." className="[--tilt:2.5deg] [grid-area:puzzle]">
      {(words) => (
        <span className="flex items-center gap-5">
          <span className="paper block min-w-0 flex-1 rounded-sm p-3 sm:flex sm:items-center sm:gap-4">
            <span aria-hidden="true" className="mb-3 grid aspect-square grid-cols-4 grid-rows-4 sm:mb-0 sm:w-28 sm:shrink-0">
              {Array.from({ length: 16 }, (_, index) => {
                const [row, column] = [Math.floor(index / 4), index % 4]
                const type = puzzle[`${row}-${column}`]
                return (
                  <span key={index} className={`min-h-0 ${(row + column) % 2 === 0 ? 'bg-square-light' : 'bg-square-dark'}`}>
                    {type && <Piece type={type} className="size-full" />}
                  </span>
                )
              })}
            </span>
            <span className="block">{words}</span>
          </span>
          <Clock />
        </span>
      )}
    </DeskObject>
  )
}

function Clock() {
  const ticks = Array.from({ length: 12 }, (_, index) => <path key={index} d="M0-21v4" transform={`rotate(${index * 30})`} />)
  return (
    <svg aria-hidden="true" viewBox="0 0 64 128" className="hidden w-16 shrink-0 rotate-[-6deg] drop-shadow-[3px_8px_6px_rgb(0_0_0/0.5)] xl:block">
      <rect width="64" height="128" rx="9" fill="#4b2f20" />
      <rect x="2" y="2" width="60" height="124" rx="7.5" fill="none" stroke="#7a5138" strokeWidth="1.5" />
      {[
        { y: 34, hands: [-62, 150] },
        { y: 94, hands: [-34, 0] },
      ].map(({ y, hands: [hour, minute] }, index) => (
        <g key={y} transform={`translate(32 ${y})`}>
          <circle r="25" fill="#efe6d2" />
          <g stroke="#241f18" strokeWidth="1.5" strokeLinecap="round">
            {ticks}
            <path d="M0 0v-11" strokeWidth="2.6" transform={`rotate(${hour})`} />
            <path d="M0 0v-17" strokeWidth="1.8" transform={`rotate(${minute})`} />
          </g>
          {/* One side's clock runs while someone thinks about the puzzle. */}
          <path
            d="M0 4v-23"
            stroke="#9c3a30"
            strokeWidth="1"
            className={index === 0 ? 'transition-transform duration-[2s] ease-linear group-hover:rotate-[60deg]' : ''}
          />
          <circle r="2" fill="#241f18" />
        </g>
      ))}
    </svg>
  )
}

export function ProgressMedal() {
  return (
    <DeskObject
      to="/progress"
      label="Progress"
      about="What you know, and what to practise next. Needs a free account."
      className="[--tilt:0deg] [grid-area:medal]"
    >
      {(words) => (
        <span className="flex items-center gap-4">
          <span aria-hidden="true" className="relative block w-32 shrink-0 drop-shadow-[2px_6px_5px_rgb(0_0_0/0.5)]">
            <svg viewBox="0 0 128 72" className="block w-full">
              <path d="M0 14 78 26v20L0 58l9-22z" fill="#3f6a50" />
              <path d="M2 30.5 78 33v6L2 41.5 9 36z" fill="#efe6d2" />
              <circle cx="92" cy="36" r="35" fill="#8f918b" />
              <circle cx="92" cy="36" r="33" fill="#d3d3cb" />
              <circle cx="92" cy="36" r="27" fill="#bcbdb5" stroke="#8f918b" />
            </svg>
            <Piece type="wK" className="absolute top-[20%] left-[57.5%] w-[29%] transition-transform duration-300 group-hover:rotate-[-8deg]" />
          </span>
          <span className="block max-w-56">{words}</span>
        </span>
      )}
    </DeskObject>
  )
}
