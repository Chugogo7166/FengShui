import { expect, test } from 'vitest'
import { furniture, rules } from '../src/data/loader'
import type { Level } from '../src/data/schemas'
import { BoardIndex, initialBoard } from '../src/engine/board'
import { evaluate, submit } from '../src/engine/checks'
import { blankLevel } from '../src/engine/edit'

function plan(rule: string, properties: Partial<Level>) {
  const level: Level = {
    ...blankLevel('test-rules', 'Rules'),
    grid: { cols: 8, rows: 6 },
    entry: { x: 0, y: 5, side: 'S', len: 1 },
    rules: [rule],
    ...properties,
  }
  const board = new BoardIndex(level, initialBoard(level), furniture)
  const verdict = submit(board, evaluate(board, rules))
  expect(verdict.legal).toBe(true)
  return verdict
}

test('bed-08b rejects a dressing table immediately beside the bathroom doorway', () => {
  const verdict = plan('bed-08b', {
    rooms: [
      { id: 'bedroom', label: 'room.bedroom', cells: [[0, 0, 5, 6]] },
      { id: 'bathroom', label: 'room.bathroom', cells: [[5, 0, 3, 6]] },
    ],
    doors: [{ id: 'bath', x: 5, y: 3, side: 'W', len: 1, movable: false, swing: 'in' }],
    fixed: [{ furniture: 'dresser', x: 3, y: 1, r: 1 }],
  })
  expect(verdict.connectsRooms).toBe(true)
  expect(verdict.pass).toBe(false)
})

test('kit-02 rejects a bathroom accessible only through the kitchen', () => {
  const verdict = plan('kit-02', {
    rooms: [
      { id: 'kitchen', label: 'room.kitchen', cells: [[0, 0, 5, 6]] },
      { id: 'bathroom', label: 'room.bathroom', cells: [[5, 0, 3, 6]] },
    ],
    doors: [{ id: 'shared', x: 5, y: 3, side: 'W', len: 1, movable: false, swing: 'in' }],
  })
  expect(verdict.connectsRooms).toBe(true)
  expect(verdict.pass).toBe(false)
})

test('dec-05 allows a wall-backed altar facing a bedroom doorway only', () => {
  const verdict = plan('dec-05', {
    rooms: [
      { id: 'living', label: 'room.living', cells: [[0, 0, 5, 6]] },
      { id: 'bedroom', label: 'room.bedroom', cells: [[5, 0, 3, 6]] },
    ],
    doors: [{ id: 'bed', x: 5, y: 1, side: 'W', len: 1, movable: false, swing: 'in' }],
    fixed: [{ furniture: 'altar', x: 0, y: 1, r: 3 }],
  })
  expect(verdict.pass).toBe(true)
})
