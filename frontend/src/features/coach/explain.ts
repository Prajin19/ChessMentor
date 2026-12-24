import { Chess, type Color, type PieceSymbol } from 'chess.js'
import { verdictsFor, type Review, type ReviewedPosition } from '../analysis/analysisStore'
import { isError, judgeMove, verdictText, winPercent, type Score, type Verdict } from '../analysis/score'
import { chessAt, formatEngineLine, toUci, type GameLine } from '../game/game'
import { bestCapture, findTactic, fromUci, other, threatenedPiece, values, type Tactic, type TacticKind } from './tactics'

export type Pattern = TacticKind | 'badTrade' | 'draw' | 'castling'

export interface Explanation {
  verdict: Verdict
  /** "2... Qh4 is a blunder." */
  title: string
  reasons: string[]
  pattern?: Pattern
  /** Set when there was a better move to look for. */
  better?: { hints: string[]; line: string }
}

interface PatternInfo {
  name: string
  /** What to do about it in the next game. */
  tip: string
  /** The key of a puzzle theme. Without one, mixed puzzles are the practice. */
  theme?: string
  lesson?: { slug: string; title: string }
}

const forks = { slug: 'forks-and-pins', title: 'Forks and pins' }
const pieceValues = { slug: 'piece-values', title: 'What the pieces are worth' }

export const patterns: Record<Pattern, PatternInfo> = {
  mate: {
    name: 'Checkmates',
    tip: 'Look at every check first, for both sides, before you choose a move.',
    theme: 'mateIn2',
    lesson: { slug: 'checkmate-and-stalemate', title: 'Checkmate and stalemate' },
  },
  backRankMate: {
    name: 'Back-rank checkmates',
    tip: 'Give your castled king a way out by moving one of the pawns in front of it.',
    theme: 'backRankMate',
    lesson: { slug: 'rook-mates', title: 'Checkmate with two rooks' },
  },
  hangingPiece: {
    name: 'Unprotected pieces',
    tip: 'Before each move, check which pieces can be taken, both yours and your opponent’s.',
    theme: 'hangingPiece',
    lesson: pieceValues,
  },
  fork: {
    name: 'Forks',
    tip: 'Look for squares from which one piece attacks two others, above all for knights.',
    theme: 'fork',
    lesson: forks,
  },
  skewer: {
    name: 'Skewers',
    tip: 'Notice when two pieces stand on one line with a rook, bishop or queen nearby.',
    theme: 'skewer',
    lesson: forks,
  },
  discoveredAttack: {
    name: 'Discovered attacks',
    tip: 'When a piece moves, look at what the pieces behind it now attack.',
    theme: 'discoveredAttack',
  },
  deflection: {
    name: 'Overworked guards',
    tip: 'Ask what each guard is protecting, and what happens if it has to leave.',
    theme: 'deflection',
  },
  promotion: {
    name: 'Pawns about to queen',
    tip: 'Count how many moves each far advanced pawn needs, and who gets there first.',
    theme: 'promotion',
    lesson: { slug: 'special-moves', title: 'Castling and other special moves' },
  },
  attack: {
    name: 'Attacked pieces',
    tip: 'After every move, ask what it attacks and whether that piece can get away.',
    theme: 'hangingPiece',
    lesson: pieceValues,
  },
  combination: {
    name: 'Longer combinations',
    tip: 'When there are checks and captures, follow them to the end before you decide.',
    theme: 'sacrifice',
  },
  badTrade: {
    name: 'Bad trades',
    tip: 'Before you take something, compare its value with what you would lose.',
    theme: 'hangingPiece',
    lesson: pieceValues,
  },
  draw: {
    name: 'Wins that became draws',
    tip: 'When you are far ahead, make sure your opponent still has a legal move, and don’t repeat the position.',
    theme: 'mateIn1',
    lesson: { slug: 'checkmate-and-stalemate', title: 'Checkmate and stalemate' },
  },
  castling: {
    name: 'King safety',
    tip: 'Castle early, before the middle of the board opens up.',
    theme: 'defensiveMove',
    lesson: { slug: 'starting-a-game', title: 'Starting a game well' },
  },
}

const praise: Partial<Record<Verdict, string[]>> = {
  brilliant: ['It offers a piece, and taking it doesn’t help the opponent.'],
  great: ['It was the only move that keeps the position this good.'],
}

const sides: Record<Color, string> = { w: 'White', b: 'Black' }
const pieceNames: Record<PieceSymbol, string> = {
  p: 'pawn',
  n: 'knight',
  b: 'bishop',
  r: 'rook',
  q: 'queen',
  k: 'king',
}
const numbers = ['no', 'a', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight']

function join(parts: string[]): string {
  return parts.length < 2 ? (parts[0] ?? '') : `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`
}

/** "a queen and two pawns" */
function listPieces(pieces: PieceSymbol[]): string {
  return join(
    (['q', 'r', 'b', 'n', 'p'] as const).flatMap((piece) => {
      const count = pieces.filter((item) => item === piece).length
      return count === 0 ? [] : [`${numbers[count] ?? count} ${pieceNames[piece]}${count > 1 ? 's' : ''}`]
    }),
  )
}

/** "a knight", or "a queen for a rook". Pieces of equal value cancel out. */
export function describeWin({ won, lost, gain }: Pick<Tactic, 'won' | 'lost' | 'gain'>): string {
  const left = [...lost]
  const net = won.filter((piece) => {
    const same = left.findIndex((item) => values[item] === values[piece])
    if (same >= 0) left.splice(same, 1)
    return same < 0
  })
  const taken = net.reduce((sum, piece) => sum + values[piece], 0)
  const given = left.reduce((sum, piece) => sum + values[piece], 0)
  if (taken - given !== gain) return taken === 0 && given === 0 ? 'a new queen' : 'material, with a new queen'
  return left.length === 0 ? listPieces(net) : `${listPieces(net)} for ${listPieces(left)}`
}

/** The start of a line, from the position on the board. */
function notation(line: GameLine, moves: string[], limit = 5): string {
  return formatEngineLine(line, moves, limit)
}

const mateMoves = (score: Score, winner: Color) =>
  score.kind === 'mate' && score.winner === winner ? score.moves : undefined

function tacticFor(position: ReviewedPosition, fen: string, side: Color, taken: PieceSymbol[] = []): Tactic | null {
  return findTactic(fen, position.best ?? [], { mateIn: mateMoves(position.score, side), taken })
}

/** "a fork", as something that wins a piece. Empty when there is no name for it. */
function method({ kind, targets }: Tactic): string {
  switch (kind) {
    case 'fork':
      return ` with a fork, attacking the ${join(targets.map(({ piece }) => pieceNames[piece]))} at once`
    case 'skewer':
      return ` with a skewer: the ${pieceNames[targets[0]!.piece]} has to move, and the ${pieceNames[targets[1]!.piece]} behind it is lost`
    case 'discoveredAttack':
      return ` with a discovered attack on the ${pieceNames[targets[0]!.piece]}`
    case 'deflection':
      return ` by drawing the ${pieceNames[targets[0]!.piece]} away from guarding the ${pieceNames[targets[1]!.piece]}`
    case 'attack':
      return ` by attacking the ${pieceNames[targets[0]!.piece]} on ${targets[0]!.square}, which can’t be saved`
    default:
      return ''
  }
}

const inMoves = (count: number) => `in ${count} ${count === 1 ? 'move' : 'moves'}`

/** Why a piece can be taken now, going by what the move changed. */
function whyLost(before: Chess, after: Chess, move: { from: string; to: string }, tactic: Tactic): string {
  const mover = before.turn()
  const opponent = other(mover)
  const target = tactic.targets[0]!
  const piece = `${pieceNames[target.piece]} on ${target.square}`
  const unprotected = after.attackers(target.square, mover).length === 0
  const how = unprotected ? 'where nothing protects it' : 'where it isn’t protected well enough'
  if (target.square === move.to) return `It puts the ${pieceNames[target.piece]} on ${target.square}, ${how}.`

  const guards = before.attackers(target.square, mover)
  const from = guards.find((square) => square === move.from)
  const wasInDanger = threatenedPiece(before.fen())?.square === target.square
  if (wasInDanger) return `The ${piece} was already in danger, and this move doesn’t save it.`
  if (from) return `The ${pieceNames[before.get(from)!.type]} was helping to protect the ${piece}, and now it doesn’t.`
  const attackers = before.attackers(target.square, opponent)
  if (after.attackers(target.square, opponent).some((square) => !attackers.includes(square))) {
    return `It opens a line, so ${sides[opponent]} now attacks the ${piece}.`
  }
  return `It leaves the ${piece} ${unprotected ? 'unprotected' : 'without enough protection'}.`
}

function rightsLost(before: Chess, after: Chess, side: Color): boolean {
  const had = before.getCastlingRights(side)
  const has = after.getCastlingRights(side)
  return (had.k || had.q) && !has.k && !has.q
}

/** Explains the move that led to the position on the board. Needs the engine's view before and after it. */
export function explainMove(
  line: GameLine,
  before: ReviewedPosition,
  after: ReviewedPosition,
  shown?: Verdict,
): Explanation {
  const start = { ...line, ply: line.ply - 1 }
  const chessBefore = chessAt(start)
  const chessAfter = chessAt(line)
  const mover = chessBefore.turn()
  const opponent = other(mover)
  const [us, them] = [sides[mover], sides[opponent]]
  const played = line.moves[line.ply - 1]!
  const uci = toUci(line).at(-1)!
  const bestUci = before.best?.[0]
  // The verdict on screen wins, so the coach never argues with it.
  const verdict =
    shown ?? judgeMove(before.score, after.score, mover, uci === bestUci)
  const text = notation(start, [uci])
  const title = `${text} ${verdictText[verdict]}`
  const chance = tacticFor(before, chessBefore.fen(), mover)

  if (!isError(verdict)) {
    if (chessAfter.isCheckmate()) return { verdict, title, reasons: ['It’s checkmate.'] }
    if (verdict === 'book') return { verdict, title, reasons: ['It is a well-known way to start a game.'] }
    if (verdict === 'forced') return { verdict, title, reasons: ['There was nothing else to play.'] }
    const special = praise[verdict] ?? []
    if (uci === bestUci && chance) return { verdict, title, reasons: [...special, describeChance(chance, us, true)] }
    if (special.length > 0) return { verdict, title, reasons: special }
    return {
      verdict,
      title,
      reasons: [
        verdict === 'best' ? 'The engine’s first choice here is the same move.' : 'It keeps the position about as good as it was.',
      ],
    }
  }

  const captured = chessBefore.get(played.to)?.type
  const answer = tacticFor(after, chessAfter.fen(), opponent, captured ? [captured] : [])
  // What the best move would have lost anyway is not this move's fault.
  const unavoidable = bestUci ? (lossAfterBest(chessBefore, before.best!)?.gain ?? 0) : 0
  const reasons: string[] = []
  let pattern: Pattern | undefined

  if (chessAfter.isDraw() || chessAfter.isThreefoldRepetition()) {
    pattern = 'draw'
    reasons.push(
      chessAfter.isStalemate()
        ? `It’s stalemate: ${them} has no legal move and isn’t in check, so the game is a draw.`
        : 'It ends the game in a draw.',
    )
  } else if (answer && answer.gain > unavoidable) {
    pattern = answer.kind
    const reply = notation(line, answer.moves, answer.moves.length)
    if (answer.mateIn !== undefined) {
      reasons.push(`It lets ${them} force checkmate ${inMoves(answer.mateIn)}: ${reply}`)
      if (answer.kind === 'backRankMate') reasons.push('The king has no way off its back rank.')
    } else if (answer.kind === 'hangingPiece') {
      const recaptured = captured && answer.targets[0]!.square === played.to
      if (recaptured) {
        pattern = 'badTrade'
        reasons.push(`It takes a ${pieceNames[captured]}, but ${them} takes back and comes out ahead.`)
      } else {
        reasons.push(whyLost(chessBefore, chessAfter, played, answer))
      }
      reasons.push(`${them} wins ${describeWin(answer)}: ${reply}`)
    } else {
      reasons.push(`It lets ${them} win ${describeWin(answer)}${method(answer)}: ${reply}`)
    }
  }

  const kept = (captured ? values[captured] : 0) - (answer?.gain ?? 0)
  if (chance && chance.gain > Math.max(kept, 0) && mateMoves(after.score, mover) === undefined) {
    pattern ??= chance.kind
    reasons.push(describeChance(chance, us, false))
  }

  if (reasons.length === 0) {
    const [from, to] = [before, after].map(({ score }) => {
      const white = winPercent(score)
      return Math.round(mover === 'w' ? white : 100 - white)
    })
    reasons.push(
      `No simple tactic explains this one, but the position gets harder to play. The engine puts ${us}’s chances at ${to}%, down from ${from}%.`,
    )
  }
  const bestCastles = bestUci ? chessBefore.move(fromUci(bestUci)).san.startsWith('O-O') : false
  if (bestUci) chessBefore.undo()
  if (rightsLost(chessBefore, chessAfter, mover) && !played.san.startsWith('O-O') && line.ply <= 40) {
    pattern ??= 'castling'
    reasons.push(`${us} can also no longer castle.`)
  } else if (bestCastles) {
    pattern ??= 'castling'
  }

  return {
    verdict,
    title,
    reasons,
    pattern,
    better: before.best && { hints: hintsFor(start, before), line: notation(start, before.best) },
  }
}

function lossAfterBest(chess: Chess, best: string[]): Tactic | null {
  const copy = new Chess(chess.fen())
  const { captured } = copy.move(fromUci(best[0]!))
  return findTactic(copy.fen(), best.slice(1), { taken: captured ? [captured] : [] })
}

function describeChance(tactic: Tactic, side: string, taken: boolean): string {
  if (tactic.mateIn !== undefined) {
    return taken
      ? `It leads to checkmate ${inMoves(tactic.mateIn)}.`
      : `${side} had a forced checkmate ${inMoves(tactic.mateIn)}.`
  }
  const win = `${describeWin(tactic)}${method(tactic)}`
  return taken ? `It wins ${win}.` : `${side} could have won ${win}.`
}

const home: Partial<Record<PieceSymbol, string[]>> = {
  n: ['b1', 'g1', 'b8', 'g8'],
  b: ['c1', 'f1', 'c8', 'f8'],
}

/** Why the best move is good, in a sentence. Only says what can be checked on the board. */
export function whyBest(line: GameLine, position: ReviewedPosition): string {
  const best = position.best?.[0]
  if (!best) return ''
  const chess = chessAt(line)
  const side = chess.turn()
  const wasInCheck = chess.isCheck()
  const tactic = tacticFor(position, chess.fen(), side)
  if (tactic) return describeChance(tactic, sides[side], true)

  const danger = threatenedPiece(chess.fen())
  const move = chess.move(fromUci(best))
  const piece = pieceNames[move.piece]
  if (wasInCheck) return 'It gets the king out of check in the best way.'
  if (danger && !bestCapture(chess)) return `It saves the ${pieceNames[danger.piece]} on ${danger.square}, which was in danger.`
  if (move.san.startsWith('O-O')) return 'It brings the king to safety and a rook into play.'
  if (move.captured) return `It takes a ${pieceNames[move.captured]}.`
  if (chess.isCheck()) return `It gives check with the ${piece}.`
  if (home[move.piece]?.includes(move.from) && line.ply < 30) return `It brings the ${piece} from ${move.from} into play.`
  if (move.piece === 'p' && /^[de][45]$/.test(move.to) && line.ply < 20) return 'It takes space in the centre with a pawn.'
  return 'There is nothing to win right away. The engine likes this move best for the moves to come.'
}

/** From a nudge to nearly the answer: the idea first, then the piece to move. */
export function hintsFor(line: GameLine, position: ReviewedPosition): string[] {
  const chess = chessAt(line)
  const best = position.best?.[0]
  if (!best) return []
  const side = chess.turn()
  const tactic = tacticFor(position, chess.fen(), side)
  const move = chess.move(fromUci(best))
  chess.undo()
  const danger = threatenedPiece(chess.fen())

  let idea: string
  if (tactic?.mateIn !== undefined) idea = `There is a forced checkmate ${inMoves(tactic.mateIn)}.`
  else if (tactic?.kind === 'hangingPiece') idea = `One of ${sides[other(side)]}’s pieces isn’t protected well enough.`
  else if (tactic?.kind === 'fork') idea = 'One piece can attack two targets at once.'
  else if (tactic?.kind === 'skewer') idea = 'Two of the opponent’s pieces stand on one line.'
  else if (tactic?.kind === 'discoveredAttack') idea = 'Moving one piece can open the line of another.'
  else if (tactic?.kind === 'deflection') idea = 'One of the opponent’s guards can be drawn away from its job.'
  else if (tactic?.kind === 'promotion') idea = 'A pawn can become a queen.'
  else if (tactic) idea = `There is a way to win ${describeWin(tactic)}.`
  else if (chess.isCheck()) idea = `${sides[side]} is in check. Compare the ways out.`
  else if (danger) idea = `${sides[side]}’s ${pieceNames[danger.piece]} on ${danger.square} is in danger.`
  else if (move.san.startsWith('O-O')) idea = 'Think about the safety of the king.'
  else idea = 'There is no simple tactic here. Look for a move that improves your position.'

  return [idea, `Look at the ${pieceNames[move.piece]} on ${move.from}.`]
}

export interface PracticePoint {
  pattern: Pattern
  /** How many of the game's moves were played when each of these mistakes was on the board. */
  plies: number[]
}

/** What one side's mistakes had in common, most frequent first. */
export function practiceFor(review: Review, line: GameLine, side: Color): { points: PracticePoint[]; mistakes: number } {
  const found = new Map<Pattern, number[]>()
  let mistakes = 0
  verdictsFor(review, line).forEach((verdict, index) => {
    if (!verdict || !isError(verdict) || (index % 2 === 0 ? 'w' : 'b') !== side) return
    mistakes++
    const ply = index + 1
    const { pattern } = explainMove({ ...line, ply }, review.positions[index]!, review.positions[ply]!, verdict)
    if (pattern) found.set(pattern, [...(found.get(pattern) ?? []), ply])
  })
  const points = [...found].map(([pattern, plies]) => ({ pattern, plies }))
  return { points: points.sort((a, b) => b.plies.length - a.plies.length), mistakes }
}
