import { Chess } from 'chess.js'
import { describe, expect, test } from 'vitest'
import { positionAfter } from '../game/position'
import type { Step } from './lessons'

interface CourseFile {
  slug: string
  lessons: { slug: string; version: number; title: string; summary: string; steps: Step[] }[]
}

// The backend owns these files, but it has no chess rules to check them with.
const files = import.meta.glob<CourseFile>('../../../../backend/src/main/resources/lessons/*.json', {
  eager: true,
  import: 'default',
})
const lessons = Object.values(files).flatMap((course) => course.lessons)
const square = /^[a-h][1-8]$/

test('every lesson has its own name', () => {
  expect(lessons.length).toBeGreaterThan(5)
  expect(new Set(lessons.map(({ slug }) => slug)).size).toBe(lessons.length)
})

describe.each(lessons)('$slug', ({ steps }) => {
  test.each(steps)('$title', (step) => {
    // Throws if the position is impossible.
    const chess = new Chess(step.fen)
    expect(step.text).not.toBe('')
    if (step.type === 'read') {
      for (const mark of step.marks ?? []) expect(mark).toMatch(square)
    } else if (step.type === 'choose') {
      expect(step.options.filter(({ right }) => right)).toHaveLength(1)
      for (const { reply } of step.options) expect(reply).not.toBe('')
    } else {
      expect(chess.turn()).toBe('w')
      // The reader plays the first and the last move.
      expect(step.moves.length % 2).toBe(1)
      const { chess: end } = positionAfter(step.fen, step.moves)
      if (/^Checkmate/.test(step.success)) expect(end.isCheckmate()).toBe(true)
      if (end.isCheckmate()) expect(step.success).toMatch(/checkmate/i)
      const others = [...(step.accept ?? []).map((move) => [...step.moves.slice(0, -1), move])]
      for (const line of others) positionAfter(step.fen, line)
      for (const move of Object.keys(step.wrong ?? {})) {
        positionAfter(step.fen, [move])
        expect(step.moves[0]).not.toBe(move)
      }
      expect(step.hint).not.toBe('')
    }
  })
})
