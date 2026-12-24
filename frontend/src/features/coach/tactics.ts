import { Chess, type Color, type Move, type PieceSymbol, type Square } from 'chess.js'

/** What a pawn is worth is 1. The king only counts as a target, never as something to win. */
export const values: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }

export type TacticKind =
  | 'mate'
  | 'backRankMate'
  | 'hangingPiece'
  | 'fork'
  | 'skewer'
  | 'discoveredAttack'
  | 'deflection'
  | 'promotion'
  | 'attack'
  | 'combination'

export interface Target {
  piece: PieceSymbol
  square: Square
}

/** How a line of play wins something for the side that starts it. */
export interface Tactic {
  kind: TacticKind
  /** In pawns. Infinity for checkmate. */
  gain: number
  /** Moves the attacker needs, for checkmate. */
  mateIn?: number
  /** What each side has taken once things have settled. */
  won: PieceSymbol[]
  lost: PieceSymbol[]
  /** What the first move goes after. */
  targets: Target[]
  /** The moves, in engine notation, up to the one that completes the win. */
  moves: string[]
}

/** The longest line worth explaining to a person. */
const MAX_PLIES = 9
const directions = {
  r: [[1, 0], [-1, 0], [0, 1], [0, -1]],
  b: [[1, 1], [1, -1], [-1, 1], [-1, -1]],
} as const

export const other = (color: Color): Color => (color === 'w' ? 'b' : 'w')
const total = (pieces: PieceSymbol[]) => pieces.reduce((sum, piece) => sum + values[piece], 0)
export const fromUci = (uci: string) => ({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
const uciOf = ({ from, to, promotion }: Move) => from + to + (promotion ?? '')

/** What a capture wins once both sides have taken back on that square as often as it pays. */
export function exchange(chess: Chess, move: Move): number {
  chess.move(move)
  const replies = chess.moves({ verbose: true }).filter(({ to, captured }) => captured && to === move.to)
  replies.sort((a, b) => values[a.piece] - values[b.piece])
  const [cheapest] = replies
  const lost = cheapest ? Math.max(0, exchange(chess, cheapest)) : 0
  chess.undo()
  const promoted = move.promotion ? values[move.promotion] - values.p : 0
  return (move.captured ? values[move.captured] : 0) + promoted - lost
}

/** The capture that wins the most for the side to move, if any wins something. */
export function bestCapture(chess: Chess): { move: Move; gain: number } | null {
  let best: { move: Move; gain: number } | null = null
  for (const move of chess.moves({ verbose: true })) {
    if (!move.captured) continue
    const gain = exchange(chess, move)
    if (gain > (best?.gain ?? 0)) best = { move, gain }
  }
  return best
}

/** What the side to move would lose if it did nothing. Null in check, where it can't do nothing. */
export function threatenedPiece(fen: string): Target | null {
  const chess = new Chess(fen)
  if (chess.isCheck() || !chess.setTurn(other(chess.turn()))) return null
  const capture = bestCapture(chess)?.move
  return capture ? { piece: capture.captured!, square: capture.to } : null
}

/** The first two pieces a rook, bishop or queen on a square looks at, in each direction. */
function rays(chess: Chess, from: Square, piece: PieceSymbol): (Target & { color: Color })[][] {
  const lines = piece === 'q' ? [...directions.r, ...directions.b] : piece === 'r' || piece === 'b' ? directions[piece] : []
  return lines.map(([fileStep, rankStep]) => {
    const seen = []
    let file = from.charCodeAt(0) + fileStep
    let rank = Number(from[1]) + rankStep
    while (file >= 97 && file <= 104 && rank >= 1 && rank <= 8 && seen.length < 2) {
      const square = (String.fromCharCode(file) + rank) as Square
      const found = chess.get(square)
      if (found) seen.push({ piece: found.type, color: found.color, square })
      file += fileStep
      rank += rankStep
    }
    return seen
  })
}

function piecesOf(chess: Chess, color: Color): Target[] {
  return chess
    .board()
    .flat()
    .flatMap((piece) => (piece?.color === color ? [{ piece: piece.type, square: piece.square }] : []))
}

/** Pieces that the piece on a square attacks and that are worth taking with it. */
function targetsOf(chess: Chess, from: Square, piece: PieceSymbol, defender: Color): Target[] {
  return piecesOf(chess, defender).filter(
    (target) =>
      chess.attackers(target.square, other(defender)).includes(from) &&
      (target.piece === 'k' ||
        values[target.piece] > values[piece] ||
        chess.attackers(target.square, defender).length === 0),
  )
}

/** True if the mated king could only have escaped through squares its own pieces stand on. */
function isBackRankMate(chess: Chess, last: Move): boolean {
  const loser = chess.turn()
  const [king] = chess.findPiece({ type: 'k', color: loser })
  const home = loser === 'w' ? '1' : '8'
  if (!king || king[1] !== home || last.to[1] !== home || (last.piece !== 'r' && last.piece !== 'q' && !last.promotion)) {
    return false
  }
  const front = loser === 'w' ? '2' : '7'
  const file = king.charCodeAt(0)
  const ahead = [file - 1, file, file + 1].filter((code) => code >= 97 && code <= 104)
  const blocked = ahead.filter((code) => chess.get((String.fromCharCode(code) + front) as Square)?.color === loser)
  return blocked.length === ahead.length
}

function upToLastCapture(moves: Move[]): string[] {
  const last = moves.findLastIndex(({ captured, promotion }) => captured || promotion)
  return moves.slice(0, last + 1).map(uciOf)
}

function name(moves: Move[]): Pick<Tactic, 'kind' | 'targets'> {
  const [first, reply, second] = moves
  if (!first) return { kind: 'combination', targets: [] }
  const defender = other(first.color)
  const before = new Chess(first.before)
  const after = new Chess(first.after)
  const piece = first.promotion ?? first.piece
  const taken: Target | null = first.captured ? { piece: first.captured, square: first.to } : null

  if (taken && exchange(before, first) > 0) return { kind: 'hangingPiece', targets: [taken] }

  if (second?.captured && reply) {
    const target: Target = { piece: second.captured, square: second.to }
    const attacked = targetsOf(after, first.to, piece, defender)
    const samePiece = second.from === first.to
    // The piece may have run from the attack and been caught, so look where it stood before.
    const stood = reply.to === second.to ? reply.from : second.to

    if (samePiece && attacked.length > 1 && attacked.some(({ square }) => square === second.to)) {
      return { kind: 'fork', targets: attacked }
    }
    if (samePiece) {
      for (const [front, behind] of rays(after, first.to, piece)) {
        if (front?.color !== defender || behind?.color !== defender) continue
        if (reply.from === front.square && behind.square === second.to) return { kind: 'skewer', targets: [front, behind] }
      }
    }
    if (!samePiece) {
      const opened = after
        .attackers(second.to, first.color)
        .filter((square) => square !== first.to && !before.attackers(second.to, first.color).includes(square))
      if (opened.includes(second.from)) return { kind: 'discoveredAttack', targets: [target] }
    }
    // The piece that answered was guarding what is taken next.
    const gone = new Chess(reply.after)
    const leftOpen = gone.attackers(second.to, defender).length === 0
    if (reply.to === first.to && leftOpen && after.attackers(second.to, defender).includes(reply.from)) {
      return { kind: 'deflection', targets: [{ piece: reply.piece, square: reply.from }, target] }
    }
    const single = attacked.find(({ square, piece: hit }) => square === stood && hit !== 'k')
    if (single) return { kind: 'attack', targets: [single] }
  }
  if (moves.some(({ promotion, color }) => promotion && color === first.color)) return { kind: 'promotion', targets: [] }
  return { kind: 'combination', targets: [] }
}

/**
 * Says what a line wins for the side to move, or null if it wins nothing.
 * `taken` is what the opponent captured on the move before, so taking back isn't called a win.
 */
export function findTactic(
  fen: string,
  line: string[],
  { mateIn, taken = [] }: { mateIn?: number; taken?: PieceSymbol[] } = {},
): Tactic | null {
  const chess = new Chess(fen)
  const attacker = chess.turn()
  const played: Move[] = []
  const won: PieceSymbol[] = []
  const lost = [...taken]
  let promoted = 0
  let settled: Tactic | null = null
  let balance = -total(taken)

  for (const uci of line) {
    let move: Move
    try {
      move = chess.move(fromUci(uci))
    } catch {
      break
    }
    played.push(move)
    if (chess.isCheckmate()) {
      if (move.color !== attacker) return null
      const kind = isBackRankMate(chess, move) ? 'backRankMate' : 'mate'
      const moves = played.map(uciOf)
      return { kind, gain: Infinity, mateIn: (played.length + 1) / 2, won, lost, targets: [], moves }
    }
    if (move.captured) (move.color === attacker ? won : lost).push(move.captured)
    if (move.promotion) promoted += (move.color === attacker ? 1 : -1) * (values[move.promotion] - values.p)
    balance = total(won) - total(lost) + promoted
    if (played.length > MAX_PLIES) continue
    if (balance <= 0) settled = null
    else if (!settled && !chess.isCheck() && !bestCapture(chess)) {
      settled = { ...name(played), gain: balance, won: [...won], lost: [...lost], moves: upToLastCapture(played) }
    }
  }
  if (mateIn !== undefined) {
    return { kind: 'mate', gain: Infinity, mateIn, won, lost, targets: [], moves: played.map(uciOf) }
  }
  return balance > 0 ? settled : null
}
