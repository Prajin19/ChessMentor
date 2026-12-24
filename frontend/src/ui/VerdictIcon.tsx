import type { Verdict } from '../features/analysis/score'

const looks: Record<Verdict, { fill: string; text?: string; path?: string }> = {
  brilliant: { fill: '#4fd0c3', text: '!!' },
  great: { fill: '#86b2f0', text: '!' },
  best: { fill: '#93cf8b', path: 'M12 4.8l2.2 4.6 5 .6-3.7 3.5 1 5-4.5-2.5-4.5 2.5 1-5L4.8 10l5-.6z' },
  excellent: { fill: '#93cf8b', path: 'M3.8 12.6l3.6 3.6 7-8M11.4 16.2l1 0 7.4-8' },
  good: { fill: '#b3c9a4', path: 'M6 12.6l4 4 8-9' },
  book: { fill: '#cfa680', path: 'M12 8c-2-1.6-4.3-2-7-2v11c2.7 0 5 .4 7 2 2-1.6 4.3-2 7-2V6c-2.7 0-5 .4-7 2zM12 8v11' },
  forced: { fill: '#b5b6aa', path: 'M5 12h13M12.5 6.5L18 12l-5.5 5.5' },
  inaccuracy: { fill: '#ded26a', text: '?!' },
  mistake: { fill: '#e3a565', text: '?' },
  miss: { fill: '#f0a0b4', path: 'M7 7l10 10M17 7L7 17' },
  blunder: { fill: '#ee7564', text: '??' },
}

/** The badge of a move's category. Always goes with words, so screen readers skip it. */
export function VerdictIcon({ verdict, className = '' }: { verdict: Verdict; className?: string }) {
  const { fill, text, path } = looks[verdict]
  const ink = '#0e100f'
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" data-verdict={verdict} className={`shrink-0 ${className}`}>
      <circle cx="12" cy="12" r="11" fill={fill} stroke={ink} strokeWidth="1.5" />
      {text ? (
        <text x="12" y="17.3" textAnchor="middle" fontSize="15" fontWeight="800" fill={ink}>
          {text}
        </text>
      ) : (
        <path
          d={path}
          fill={verdict === 'best' ? ink : 'none'}
          stroke={ink}
          strokeWidth={verdict === 'best' ? 0 : verdict === 'book' ? 1.7 : 2.6}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
    </svg>
  )
}
