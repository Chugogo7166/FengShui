import { expect, test } from 'vitest'
import { furniture, rules } from '../src/data/loader'
import type { Level } from '../src/data/schemas'
import { BoardIndex, initialBoard } from '../src/engine/board'
import { evaluateCheck, submit } from '../src/engine/checks'
import { blankLevel, changePiece } from '../src/engine/edit'
import { Session } from '../src/state/session'

function room(change: Partial<Level> = {}): Level {
  return {
    ...blankLevel('test-room', 'Test'), grid: { cols: 9, rows: 6 },
    rooms: [{ id: 'living', label: 'room.living', cells: [[0, 0, 9, 6]] }],
    entry: { x: 4, y: 5, side: 'S', len: 1 }, requireAccess: false, ...change,
  }
}

test('two alternatives never stand on the plan together', () => {
  const level = room({ tray: [
    { furniture: 'lamp_candle', choice: 'a', start: { x: 1, y: 1, r: 0 } },
    { furniture: 'lamp_round', start: { x: 3, y: 1, r: 0 } },
  ] })
  const edited = changePiece(level, 'lamp_round', { choice: 'a' })
  expect(initialBoard(edited).items).toEqual({ lamp_candle: { x: 1, y: 1, r: 0 } })
  const both = { ...edited, tray: edited.tray.map((item, i) => ({ ...item, start: { x: 1 + 2 * i, y: 1, r: 0 as const } })) }
  expect(submit(new BoardIndex(both, initialBoard(both), furniture), {}).pass).toBe(false)
})

test('a choice is required when any of its alternatives is', () => {
  const level = room({ tray: [
    { furniture: 'lamp_round', optional: true, choice: 'a' },
    { furniture: 'lamp_candle', choice: 'a' },
  ] })
  const board = new BoardIndex(level, initialBoard(level), furniture)
  expect(submit(board, {}).missing.map(item => item.furniture)).toEqual(['lamp_candle'])
})

test('two wings of a U-shaped room do not share a wall', () => {
  const level = room({
    rooms: [{ id: 'living', label: 'room.living', cells: [[0, 0, 4, 6], [6, 0, 3, 6], [4, 3, 2, 3]] }],
    entry: { x: 4, y: 5, side: 'S', len: 1 },
    fixed: [{ furniture: 'tv_stand', x: 0, y: 0, r: 0 }, { furniture: 'aquarium', x: 6, y: 0, r: 1 }],
  })
  const board = new BoardIndex(level, initialBoard(level), furniture)
  expect(submit(board, {}).legal).toBe(true)
  expect(evaluateCheck(board, rules['dec-04'].check).pass).toBe(true)
})

test('a window cannot move onto the only solid backing for a fixed air conditioner', () => {
  const session = new Session(room({
    fixed: [{ furniture: 'aircon', x: 0, y: 0, r: 0 }],
    windows: [{ id: 'w', x: 4, y: 0, side: 'N', len: 2, movable: true }],
  }), furniture, rules)
  expect(session.submit().pass).toBe(true)
  expect(session.moveOpening(session.index.apertures[1], [0, 0])).toBe(false)
})

test('a wide window cannot jump to the far end of a U-shaped wall', () => {
  const session = new Session(room({
    rooms: [{ id: 'living', label: 'room.living', cells: [[0, 0, 3, 6], [6, 0, 3, 6], [3, 3, 3, 3]] }],
    windows: [{ id: 'w', x: 1, y: 0, side: 'N', len: 2, movable: true }],
  }), furniture, rules)
  const window = session.index.apertures[1]
  expect(session.moveOpening(window, [2, 0])).toBe(false)
  expect(session.moveOpening(window, [6, 0])).toBe(false)
})

test('a two-tile door reserves swing space on the chosen side', () => {
  const check = (swing: 'in' | 'out') => {
    const level = room({
      rooms: [
        { id: 'living', label: 'room.living', cells: [[0, 0, 5, 6]] },
        { id: 'bedroom', label: 'room.bedroom', cells: [[5, 0, 4, 6]] },
      ],
      doors: [{ id: 'd', x: 5, y: 2, side: 'W', len: 2, movable: false, swing }],
    })
    const board = new BoardIndex(level, initialBoard(level), furniture)
    return [3, 6].map(x => board.placement('plant', furniture.plant, { x, y: 2, r: 0 }))
  }
  expect(check('out')).toEqual(['swing', undefined])
  expect(check('in')).toEqual([undefined, 'swing'])
})

test('a door cannot slide across a partition into a different adjoining room', () => {
  const level: Level = {
    ...blankLevel('test-divider', 'Divider'),
    grid: { cols: 8, rows: 6 },
    rooms: [
      { id: 'living', label: 'room.living', cells: [[0, 0, 4, 6]] },
      { id: 'bedroom', label: 'room.bedroom', cells: [[4, 0, 4, 3]] },
      { id: 'bathroom', label: 'room.bathroom', cells: [[4, 3, 4, 3]] },
    ],
    entry: { x: 0, y: 5, side: 'S', len: 1 },
    doors: [{ id: 'd', x: 3, y: 1, side: 'E', len: 1, movable: true, swing: 'in' }],
    requireAccess: false,
  }
  const session = new Session(level, furniture, rules)
  expect(session.openingCandidate(session.index.apertures[1], [3, 2])).toBeDefined()
  expect(session.openingCandidate(session.index.apertures[1], [3, 4])).toBeUndefined()
})

test('a window cannot jump past a stretch where the wall has a room behind it', () => {
  const level = room({
    rooms: [
      { id: 'living', label: 'room.living', cells: [[0, 1, 9, 5]] },
      { id: 'study', label: 'room.study', cells: [[2, 0, 3, 1]] },
    ],
    windows: [{ id: 'w', x: 1, y: 1, side: 'N', len: 1, movable: true }],
  })
  const session = new Session(level, furniture, rules), [, opening] = session.index.apertures
  expect([[0, 1], [3, 1], [6, 1]].map(point => Boolean(session.openingCandidate(opening, point as [number, number])))).toEqual([true, false, false])
})

test('the tile next to a door counts as beside it only along the wall', () => {
  const level = room({
    rooms: [
      { id: 'bedroom', label: 'room.bedroom', cells: [[0, 1, 9, 5], [2, 0, 1, 1]] },
      { id: 'bathroom', label: 'room.bathroom', cells: [[3, 0, 3, 1]] },
    ],
    doors: [{ id: 'd', x: 3, y: 1, side: 'N', len: 1, movable: false, swing: 'in' }],
    tray: [{ furniture: 'cactus' }],
  })
  const passes = (x: number) => evaluateCheck(new BoardIndex(level, { openings: {}, items: { cactus: { x, y: 1, r: 0 } } }, furniture),
    { type: 'keepClear', a: { id: 'cactus' }, openings: 'doors', safeDistance: 1, beside: true }).pass
  expect([passes(2), passes(4)]).toEqual([true, false])
})

test('a room drawn with many overlapping rectangles is measured like any other', () => {
  const level = room({ grid: { cols: 40, rows: 30 }, entry: { x: 0, y: 29, side: 'S', len: 1 },
    rooms: [{ id: 'living', label: 'room.living', cells: Array.from({ length: 200 }, () => [0, 0, 40, 30] as [number, number, number, number]) }] })
  expect(new BoardIndex(level, initialBoard(level), furniture).span).toEqual([0, 0, 40, 30])
})
