import { expect, test, vi } from 'vitest'
import { furniture, levels, rules } from '../src/data/loader'
import type { Level } from '../src/data/schemas'
import { blankLevel } from '../src/engine/edit'
import { solutionBoard } from '../src/data/validation'
import { Session } from '../src/state/session'

vi.mock('../src/platform', () => ({
  platform: { language: () => 'zh-Hant', read: () => null, write: () => false },
}))
const { earnCoins, progress, progressSchema } = await import('../src/state/progress')

test('a damaged coin field does not erase an intact cleared official level', () => {
  const good = { cleared: true, board: solutionBoard(levels['home-001']), memos: [] }
  const restored = progressSchema.safeParse({ version: 1, levels: { 'home-001': good }, coins: 'damaged' })
  expect(restored.success ? restored.data.levels['home-001'] : undefined).toEqual(good)
})

test('a failed save does not acknowledge a coin award that will disappear on restart', () => {
  const from = progress.coins
  expect(earnCoins('another-draft')).toEqual({ from, to: from, unsaved: true })
  expect(progress.visited).toEqual([])
})

test('a layout update recovers a room door from an obsolete saved coordinate', () => {
  const tallHouse: Level = {
    ...blankLevel('audit-updated-work', 'Updated work'), grid: { cols: 6, rows: 6 },
    rooms: [
      { id: 'living', label: 'room.living', cells: [[0, 0, 3, 6]] },
      { id: 'bedroom', label: 'room.bedroom', cells: [[3, 0, 3, 6]] },
    ],
    entry: { x: 0, y: 2, side: 'W', len: 1 },
    doors: [{ id: 'd', x: 3, y: 1, side: 'W', len: 1, movable: true, swing: 'in' }],
  }
  const prior = new Session(tallHouse, furniture, rules)
  expect(prior.moveOpening(prior.index.apertures[1], [3, 5])).toBe(true)
  expect(prior.submit().pass).toBe(true)

  const updated: Level = {
    ...tallHouse, grid: { cols: 6, rows: 4 },
    rooms: tallHouse.rooms.map((room, i) => ({ ...room, cells: [[i * 3, 0, 3, 4]] })),
  }
  expect(new Session(updated, furniture, rules).submit().pass).toBe(true)
  const reopened = new Session(updated, furniture, rules, prior.save)
  expect(reopened.submit().pass).toBe(true)
})

test('recovering a damaged coin field counts a Workshop clear only once', () => {
  const restored = progressSchema.parse({ version: 1, levels: {}, coins: 'damaged', visited: ['123', 'draft-coins'] })
  expect(restored.coins).toBe(100)
})

test('reopening a save after its level groups two placed pieces still leaves only one alternative', () => {
  const original: Level = {
    ...blankLevel('test-choice', 'Old choices'),
    grid: { cols: 6, rows: 4 },
    rooms: [{ id: 'living', label: 'room.living', cells: [[0, 0, 6, 4]] }],
    entry: { x: 0, y: 3, side: 'S', len: 1 },
    tray: [
      { furniture: 'lamp_round', start: { x: 1, y: 1, r: 0 } },
      { furniture: 'lamp_candle', start: { x: 3, y: 1, r: 0 } },
    ],
  }
  const old = new Session(original, furniture, rules)
  expect(old.submit().pass).toBe(true)
  const revised = { ...original, tray: original.tray.map(({ start, ...item }) => ({ ...item, choice: 'lamp' })) }
  const loaded = new Session(revised, furniture, rules, old.save)
  expect(Object.keys(loaded.save.board.items)).toHaveLength(1)
})

test('a piece that a dropped alternative stood in the way of stays', () => {
  const level: Level = {
    ...blankLevel('test-order', 'Order'), grid: { cols: 7, rows: 4 }, requireAccess: false,
    rooms: [{ id: 'living', label: 'room.living', cells: [[0, 0, 7, 4]] }], entry: { x: 0, y: 3, side: 'S', len: 1 },
    tray: [
      { furniture: 'lamp_round', choice: 'lamps' },
      { furniture: 'lamp_round', instance: 'second', choice: 'lamps' },
      { furniture: 'lamp_round', instance: 'other' },
    ],
  }
  const items = { lamp_round: { x: 1, y: 1, r: 0 as const }, second: { x: 3, y: 1, r: 0 as const }, other: { x: 3, y: 1, r: 0 as const } }
  const session = new Session(level, furniture, rules, { board: { items, openings: {} }, memos: [], cleared: false })
  expect(Object.keys(session.save.board.items)).toEqual(['lamp_round', 'other'])
})

test('what was thrown off the desk is remembered until it is taken back',() => {
  const session = new Session(levels['home-001'],furniture,rules)
  session.returnToTray('sofa')
  expect(session.save.board.thrown).toEqual(['sofa'])
  const saved = progressSchema.parse({ version: 1, levels: { 'home-001': JSON.parse(JSON.stringify(session.save)) } }).levels['home-001']
  const reopened = new Session(levels['home-001'],furniture,rules,saved)
  expect(reopened.save.board.thrown).toEqual(['sofa'])
  reopened.putAside('sofa',{ x: 100, y: 100, r: 0 })
  expect(reopened.save.board.thrown).toEqual([])
  reopened.undo()
  expect(reopened.save.board.thrown).toEqual(['sofa'])
  reopened.reset()
  expect(reopened.save.board.thrown ?? []).toEqual([])
})

test('a throw keeps its exit through save, undo and redo, even before the piece was first placed',() => {
  const level=levels['home-001'],id='coffee_table',left={edge:'left',along:360} as const,top={edge:'top',along:630} as const
  const session=new Session(level,furniture,rules)
  session.returnToTray(id,left)
  session.returnToTray(id,top)
  expect(session.save.board.thrown).toEqual([id])
  session.undo()
  expect(session.save.board.thrownAt?.[id]).toEqual(left)
  session.redo()
  const saved=progressSchema.parse({version:1,levels:{[level.id]:JSON.parse(JSON.stringify(session.save))}}).levels[level.id]
  const reopened=new Session(level,furniture,rules,saved)
  expect(reopened.save.board.thrownAt?.[id]).toEqual(top)
  reopened.putAside(id,{x:100,y:100,r:0})
  expect(reopened.save.board.thrownAt?.[id]).toBeUndefined()
  reopened.undo()
  expect(reopened.save.board.thrownAt?.[id]).toEqual(top)
})
