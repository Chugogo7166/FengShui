import { expect, test, vi } from 'vitest'
import { furniture, levels, rules } from '../src/data/loader'
import type { Level } from '../src/data/schemas'
import { verifyLevel } from '../src/data/validation'
import { addOpening, addPiece, blankLevel, chores, cropped, openingSpots, paintRoom, recheck, roomKinds, spread, suggestions, tidy } from '../src/engine/edit'
import { rect } from '../src/engine/geometry'
import { Session } from '../src/state/session'
import { pack, unpack } from '../src/editor/code'
import { amendDraft, drafts, findDraft, storeDraft } from '../src/editor/drafts'

const records = new Map<string, string>()
vi.stubGlobal('localStorage', {
  getItem: (key: string) => records.get(key) ?? null,
  setItem: (key: string, value: string) => { records.set(key, value) },
})

test('a draft is still listed after a beam is drawn across the left edge of a room', () => {
  const drawn = paintRoom(blankLevel('draft-beam', 'Beam'), rect(3, 2, 5, 5), 'living', furniture)
  const withBeam = tidy({ ...drawn, beams: [{ x: 2, y: 3, w: 3, h: 1 }] }, furniture)
  expect(withBeam.beams).toHaveLength(1)
  const draft = { id: drawn.id, title: 'Beam', author: '', description: '', updated: 1, level: cropped(withBeam) }
  expect(storeDraft(draft)).toBe(true)
  expect(drafts().map(draft => draft.id)).toContain(draft.id)
})

test('adding room tiles invalidates a recorded answer under the cropped center rule', () => {
  const drawn = paintRoom(blankLevel('draft-zones', 'Zones'), rect(0, 0, 4, 5), 'kitchen', furniture)
  const solved: Level = {
    ...drawn, entry: { x: 0, y: 4, side: 'S', len: 1 }, tray: [{ furniture: 'stove' }], rules: ['kit-08'],
    solution: { items: [{ furniture: 'stove', x: 3, y: 2, r: 1 }] },
  }
  expect(verifyLevel(cropped(solved), furniture, rules)).toEqual([])
  const extended = paintRoom(solved, rect(4, 0, 3, 5), 'kitchen', furniture)
  expect(verifyLevel(cropped(extended), furniture, rules)).toEqual([expect.stringContaining('kit-08')])
  const rechecked = recheck(extended, furniture, rules)
  expect(Object.values(chores(rechecked, furniture, rules)).every(Boolean)).toBe(false)
})

test('a shared solution must use a window position attainable in normal play', async () => {
  const level: Level = {
    ...blankLevel('draft-window', 'Window'), grid: { cols: 6, rows: 5 },
    rooms: [
      { id: 'living', label: 'room.living', cells: [[0, 0, 3, 5]] },
      { id: 'kitchen', label: 'room.kitchen', cells: [[3, 0, 3, 5]] },
    ],
    entry: { x: 1, y: 4, side: 'S', len: 1 },
    doors: [{ id: 'd', x: 3, y: 3, side: 'W', len: 1, movable: false, swing: 'in' }],
    windows: [{ id: 'w', x: 0, y: 0, side: 'N', len: 3, movable: true }],
    rules: ['ent-01'], solution: { items: [], openings: { w: [3, 0] } },
  }
  const session = new Session(level, furniture, rules)
  expect(session.submit().pass).toBe(false)
  const window = session.index.apertures.find(opening => opening.id === 'w')!
  expect([1, 2, 3, 4, 5].some(x => session.moveOpening(window, [x, 0]))).toBe(false)
  const code = await pack({ id: level.id, title: level.title, author: '', description: '', level })
  await expect(unpack(code)).rejects.toThrow()
})

test('a code is cut to what the editor lets a maker write', async () => {
  const level = { ...levels['home-001'], id: 'draft-lengths' }
  const code = await pack({ id: level.id, title: '風'.repeat(40), author: 'b'.repeat(90), description: 'c'.repeat(900), level })
  const result = await unpack(code)
  expect([result.title.length, result.author.length, result.description.length]).toEqual([12, 28, 240])
})

test('whatever is drawn, the saved draft can be opened again', () => {
  let seed = 7
  const roll = (max: number) => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) % max
  for (let round = 0; round < 60; round++) {
    records.clear()
    let level = blankLevel('draft-any', 'Any')
    for (let i = 0; i < 9; i++) {
      const x = roll(13), y = roll(9), area = rect(x, y, 1 + roll(13 - x), 1 + roll(9 - y)), kind = (['entry', 'door', 'window'] as const)[roll(3)]
      const spots = openingSpots(level, kind, 1 + roll(3), furniture)
      const next = [
        () => paintRoom(level, area, roomKinds[roll(6)], furniture),
        () => paintRoom(level, area.slice(0, 6), undefined, furniture),
        () => tidy({ ...level, beams: [...level.beams, { x, y, w: 1 + roll(13 - x), h: 1 }] }, furniture),
        () => spots.length ? addOpening(level, kind, spots[roll(spots.length)], furniture)[0] : level,
        () => tidy(addPiece(level, Object.keys(furniture)[roll(40)], { x, y, r: roll(4) as 0 | 1 | 2 | 3 })[0], furniture),
      ][i ? roll(5) : 0]()
      level = next
      storeDraft({ id: level.id, title: 'Any', author: '', description: '', updated: 1, level: cropped(level) })
      expect(drafts(), JSON.stringify(cropped(level))).toHaveLength(1)
    }
  }
})
test('a draft this version cannot read is kept when another one is saved', () => {
  records.set('fengshui:drafts', JSON.stringify([{ id: 'from-a-later-version', title: 'Later', level: { version: 9 } }]))
  storeDraft({ id: 'draft-new', title: 'New', author: '', description: '', updated: 1, level: levels['home-001'] })
  expect(drafts().map(draft => draft.id)).toEqual(['draft-new'])
  expect(records.get('fengshui:drafts')).toContain('from-a-later-version')
})

test('the editor checklist judges the opening on the same crop as the published level', () => {
  const level: Level = {
    ...blankLevel('test-checklist', 'Checklist crop'),
    grid: { cols: 7, rows: 5 },
    rooms: [{ id: 'kitchen', label: 'room.kitchen', cells: [[0, 0, 7, 5]] }],
    entry: { x: 0, y: 4, side: 'S', len: 1 },
    tray: [{ furniture: 'stove', start: { x: 1, y: 1, r: 0 } }],
    rules: ['kit-08'],
    solution: { items: [{ furniture: 'stove', x: 0, y: 0, r: 0 }] },
  }
  const drawing = spread(level)
  expect(verifyLevel(cropped(drawing), furniture, rules)).toEqual([])
  expect(new Session(cropped(drawing), furniture, rules).submit().pass).toBe(true)
  expect(chores(drawing, furniture, rules).fault).toBe(false)
})

test('what Steam answers does not undo what was drawn in the meantime', () => {
  const draft = { id: 'draft-late', title: 'First', author: '', description: '', updated: 1, level: levels['home-001'] }
  storeDraft(draft)
  storeDraft({ ...draft, title: 'Second' })
  expect(amendDraft(draft.id, { steamId: '7' })).toBe(true)
  expect(findDraft(draft.id)).toMatchObject({ title: 'Second', steamId: '7' })
  expect(amendDraft('draft-gone', { steamId: '7' })).toBe(false)
  expect(findDraft('draft-gone')).toBeUndefined()
})

test('suggested tips are about the furniture of the level, also while it is still in its cards', () => {
  expect(suggestions(['a', 'b', 'c', 'd', 'e'], { a: 'good', b: 'pending', c: 'idle', d: 'bad', e: 'pending' })).toEqual(['d', 'b', 'e', 'a'])
  const all = Object.fromEntries(Array.from({ length: 12 }, (_, i) => ['r' + i, i < 6 ? 'bad' as const : 'pending' as const]))
  expect(suggestions(Object.keys(all), all)).toEqual(['r0', 'r1', 'r2', 'r3', 'r4'])
})
