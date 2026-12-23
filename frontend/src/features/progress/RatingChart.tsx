import { useState, type KeyboardEvent, type PointerEvent } from 'react'
import type { RecentPuzzle } from './progress'

const results = { SOLVED: 'Solved alone', HELPED: 'With hints', MISSED: 'Missed' }
const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' })

/** Round numbers that enclose the ratings, with two to four gaps between them. */
export function ratingTicks(ratings: number[]): number[] {
  const low = Math.min(...ratings)
  const high = Math.max(...ratings)
  const step = [20, 50, 100, 200, 500, 1000].find((size) => Math.ceil(high / size) - Math.floor(low / size) <= 4) ?? 1000
  const ticks: number[] = []
  for (let tick = Math.floor(low / step) * step; tick < high + step; tick += step) ticks.push(tick)
  // One line alone would leave no height to draw in.
  return ticks.length > 1 ? ticks : [ticks[0]!, ticks[0]! + step]
}

/** The rating after each of the latest puzzles. Needs at least two of them. */
export function RatingChart({ puzzles }: { puzzles: RecentPuzzle[] }) {
  const [active, setActive] = useState<number | null>(null)
  const last = puzzles.length - 1
  const ticks = ratingTicks(puzzles.map(({ rating }) => rating))
  const bottom = ticks[0]!
  const top = ticks.at(-1)!

  // In percent of the plot, so the chart fits any width without measuring it.
  const x = (index: number) => (index / last) * 100
  const y = (rating: number) => ((top - rating) / (top - bottom)) * 100
  const points = puzzles.map(({ rating }, index) => `${x(index)},${y(rating)}`).join(' ')

  const shown = active ?? last
  const point = puzzles[shown]!
  const describe = ({ rating, result, at }: RecentPuzzle) =>
    `${rating}, ${results[result].toLowerCase()}, ${dateFormat.format(new Date(at))}`

  function follow(event: PointerEvent<HTMLDivElement>) {
    const { left, width } = event.currentTarget.getBoundingClientRect()
    setActive(Math.min(last, Math.max(0, Math.round(((event.clientX - left) / width) * last))))
  }

  function step(event: KeyboardEvent) {
    const target = { ArrowLeft: shown - 1, ArrowRight: shown + 1, Home: 0, End: last }[event.key]
    if (target === undefined) return
    event.preventDefault()
    setActive(Math.min(last, Math.max(0, target)))
  }

  return (
    <figure>
      <figcaption className="text-sm text-muted">Rating after each of your last {puzzles.length} puzzles</figcaption>
      <div className="mt-4 flex gap-3">
        <div aria-hidden className="relative h-48 w-9 shrink-0 text-right text-xs text-muted tabular-nums">
          {ticks.map((tick) => (
            <span key={tick} className="absolute right-0 -translate-y-1/2" style={{ top: `${y(tick)}%` }}>
              {tick}
            </span>
          ))}
        </div>
        <div
          role="slider"
          tabIndex={0}
          aria-label="Rating history. Use the arrow keys to go from puzzle to puzzle."
          aria-valuemin={1}
          aria-valuemax={puzzles.length}
          aria-valuenow={shown + 1}
          aria-valuetext={describe(point)}
          onPointerMove={follow}
          onPointerDown={follow}
          onPointerLeave={() => setActive(null)}
          onKeyDown={step}
          onBlur={() => setActive(null)}
          className="relative mr-2 h-48 min-w-0 flex-1 touch-pan-y"
        >
          <svg aria-hidden viewBox="0 0 100 100" preserveAspectRatio="none" className="size-full overflow-visible">
            {ticks.map((tick) => (
              <line
                key={tick}
                x1="0"
                x2="100"
                y1={y(tick)}
                y2={y(tick)}
                vectorEffect="non-scaling-stroke"
                className="stroke-line"
              />
            ))}
            {active !== null && (
              <line
                x1={x(active)}
                x2={x(active)}
                y1="0"
                y2="100"
                vectorEffect="non-scaling-stroke"
                className="stroke-muted"
              />
            )}
            <polyline
              points={points}
              fill="none"
              strokeWidth="2"
              strokeLinejoin="round"
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
              className="stroke-good"
            />
          </svg>
          <span
            aria-hidden
            className="absolute size-3 -translate-1/2 rounded-full border-2 border-surface bg-good"
            style={{ left: `${x(shown)}%`, top: `${y(point.rating)}%` }}
          />
          {active !== null && (
            <div
              aria-hidden
              className={`pointer-events-none absolute top-0 z-10 rounded-md border border-line bg-raised px-3 py-2 text-sm whitespace-nowrap ${
                x(active) > 50 ? '-translate-x-full' : ''
              }`}
              style={{ left: `calc(${x(active)}% ${x(active) > 50 ? '-' : '+'} 0.75rem)` }}
            >
              <span className="block text-base font-semibold">{point.rating}</span>
              <span className="block text-muted">{results[point.result]}</span>
              <span className="block text-muted">{dateFormat.format(new Date(point.at))}</span>
            </div>
          )}
        </div>
      </div>
      <details className="mt-4 text-sm">
        <summary className="cursor-pointer text-muted hover:text-ivory">Show as a table</summary>
        <div className="mt-3 max-h-64 overflow-y-auto">
          <table className="w-full text-left tabular-nums">
            <thead className="text-muted">
              <tr>
                <th className="py-1.5 pr-4 font-normal">Date</th>
                <th className="py-1.5 pr-4 font-normal">Result</th>
                <th className="py-1.5 pr-3 text-right font-normal">Rating</th>
              </tr>
            </thead>
            <tbody>
              {puzzles.toReversed().map(({ at, result, rating }) => (
                <tr key={at} className="border-t border-line">
                  <td className="py-1.5 pr-4">{dateFormat.format(new Date(at))}</td>
                  <td className="py-1.5 pr-4">{results[result]}</td>
                  <td className="py-1.5 pr-3 text-right">{rating}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  )
}
