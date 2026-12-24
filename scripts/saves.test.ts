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
