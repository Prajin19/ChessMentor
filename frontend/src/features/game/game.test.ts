// @vitest-environment node
import { beforeEach, describe, expect, test } from 'vitest'
import { chessAt, describePosition, emptyLine, legalMovesFrom, playMove, type GameLine } from './game'
import { useGameStore } from './gameStore'

function lineOf(...sans: string[]): GameLine {
  return sans.reduce<GameLine>((line, san) => {
    const next = playMove(line, san)
    if (!next) throw new Error(`Illegal move in test: ${san}`)
    return next
  }, emptyLine)
}

const sans = () => useGameStore.getState().line.moves.map((move) => move.san)

describe('rules', () => {
  test('rejects illegal moves and nonsense', () => {
    expect(playMove(emptyLine, 'e5')).toBeNull()
    expect(playMove(emptyLine, { from: 'e2', to: 'e5' })).toBeNull()
    expect(playMove(emptyLine, 'hello')).toBeNull()
  })

  test('supports castling, en passant and underpromotion', () => {
    const castled = lineOf('e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'O-O')
    expect(chessAt(castled).get('f1')).toEqual({ type: 'r', color: 'w' })

    const enPassant = lineOf('e4', 'a6', 'e5', 'd5', 'exd6')
    expect(chessAt(enPassant).get('d5')).toBeUndefined()

    const promoted = playMove(lineOf('a4', 'b5', 'axb5', 'a6', 'bxa6', 'Bb7', 'axb7', 'Nc6'), {
      from: 'b7',
      to: 'a8',
      promotion: 'n',
    })
    expect(promoted?.moves.at(-1)?.san).toBe('bxa8=N')
  })

  test('stops play after checkmate', () => {
    const mate = lineOf('f3', 'e5', 'g4', 'Qh4#')
    expect(describePosition(chessAt(mate))).toEqual({ title: 'Black wins', detail: 'White is checkmated.' })
    expect(legalMovesFrom(chessAt(mate), 'e1')).toEqual([])
    expect(playMove(mate, 'a3')).toBeNull()
  })

  test('detects check, stalemate and repetition', () => {
    expect(describePosition(chessAt(lineOf('e4', 'f5', 'Qh5+'))).detail).toBe('Black is in check.')

    const stalemate = lineOf(
      'e3', 'a5', 'Qh5', 'Ra6', 'Qxa5', 'h5', 'h4', 'Rah6', 'Qxc7', 'f6',
      'Qxd7+', 'Kf7', 'Qxb7', 'Qd3', 'Qxb8', 'Qh7', 'Qxc8', 'Kg6', 'Qe6',
    )
    expect(describePosition(chessAt(stalemate)).detail).toMatch(/^Stalemate/)

    const repeated = lineOf('Nf3', 'Nf6', 'Ng1', 'Ng8', 'Nf3', 'Nf6', 'Ng1', 'Ng8')
    expect(describePosition(chessAt(repeated)).detail).toMatch(/three times/)
  })
})

describe('game store', () => {
  beforeEach(() => {
    useGameStore.setState(useGameStore.getInitialState(), true)
    for (const san of ['e4', 'e5', 'Nf3']) useGameStore.getState().play(san)
  })

  test('keeps the game unchanged on an illegal move', () => {
    expect(useGameStore.getState().play('Ke4')).toBe(false)
    expect(sans()).toEqual(['e4', 'e5', 'Nf3'])
  })

  test('stays inside the game when navigating', () => {
    useGameStore.getState().goTo(-4)
    expect(useGameStore.getState().line.ply).toBe(0)
    useGameStore.getState().goTo(99)
    expect(useGameStore.getState().line.ply).toBe(3)
    expect(sans()).toHaveLength(3)
  })

  test('repeating the next move steps forward and keeps the rest', () => {
    useGameStore.getState().goTo(1)
    useGameStore.getState().play('e5')
    expect(useGameStore.getState().line.ply).toBe(2)
    expect(sans()).toEqual(['e4', 'e5', 'Nf3'])
    expect(useGameStore.getState().past).toHaveLength(3)
  })

  test('a different earlier move replaces the rest, and undo restores it', () => {
    useGameStore.getState().goTo(1)
    useGameStore.getState().play('c5')
    expect(sans()).toEqual(['e4', 'c5'])
    useGameStore.getState().undo()
    expect(sans()).toEqual(['e4', 'e5', 'Nf3'])
    expect(useGameStore.getState().line.ply).toBe(1)
  })

  test('undo brings back a cleared game, and does nothing at the start', () => {
    useGameStore.getState().newGame()
    expect(sans()).toEqual([])
    useGameStore.getState().undo()
    expect(sans()).toEqual(['e4', 'e5', 'Nf3'])
    for (let i = 0; i < 5; i++) useGameStore.getState().undo()
    expect(sans()).toEqual([])
  })
})
