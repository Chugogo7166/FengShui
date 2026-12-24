import { describe, expect, test } from 'vitest'
import { furniture, levels, rules } from '../src/data/loader'
import { plans, shell } from '../src/data/plans'
import type { Level, Point } from '../src/data/schemas'
import { levelSchema } from '../src/data/schemas'
import { verifyLevel } from '../src/data/validation'
import { addOpening, addPiece, blankLevel, changeOpening, changePiece, chores, cropped, nearestSpot, openingSpots, paintRoom, recheck, removePiece, spread, tidy, useShell } from '../src/engine/edit'
import { rect, regionCells } from '../src/engine/geometry'

const cells = (x: number, y: number, w: number, h: number): Point[] => rect(x,y,w,h)
const twoRooms = () => {
  const living = paintRoom(blankLevel('draft-a','家'),cells(2,1,5,7),'living',furniture)
  return paintRoom(living,cells(7,1,4,7),'bedroom',furniture)
}
describe('drawing a home',() => {
  test('painting makes walls, and the front door finds the outer wall',() => {
    const level = twoRooms()
    expect(level.rooms.map(room => room.id)).toEqual(['living','bedroom'])
    expect(level.entry).toMatchObject({ y: 7, side: 'S', len: 2 })
    expect(chores(level,furniture,rules)).toMatchObject({ rooms: true, connected: false })
    const [joined] = addOpening(level,'door',nearestSpot(openingSpots(level,'door',1,furniture),[7,3])!,furniture)
    expect(chores(joined,furniture,rules).connected).toBe(true)
  })
  test('painting over a room takes its tiles, and clearing the last one removes it',() => {
    const level = paintRoom(twoRooms(),cells(7,1,4,7),undefined,furniture)
    expect(level.rooms.map(room => room.id)).toEqual(['living'])
  })
  test('a window follows its wall, and leaves with it',() => {
    const level = twoRooms()
    const [window,id] = addOpening(level,'window',{ x: 3, y: 1, side: 'N', len: 2 },furniture)
    const taller = paintRoom(window,cells(2,0,5,1),'living',furniture)
    expect(taller.windows).toMatchObject([{ id, x: 3, y: 0, side: 'N' }])
    expect(paintRoom(window,cells(2,1,5,7),undefined,furniture).windows).toEqual([])
  })
  test('doors join two rooms, windows open to the outside',() => {
    const level = twoRooms()
    expect(openingSpots(level,'door',1,furniture).every(spot => spot.x === 7 && spot.side === 'W')).toBe(true)
    expect(openingSpots(level,'window',2,furniture).some(spot => spot.x === 7 && spot.side === 'W')).toBe(false)
  })
  test('furniture in the way of a change goes back to the tray',() => {
    const [level,id] = addPiece(twoRooms(),'sofa',{ x: 2, y: 1, r: 0 })
    expect(level.tray).toEqual([{ furniture: 'sofa', start: { x: 2, y: 1, r: 0 } }])
    expect(paintRoom(level,cells(2,1,1,1),undefined,furniture).tray).toEqual([{ furniture: 'sofa' }])
    const [door] = addOpening(level,'entry',{ x: 2, y: 1, side: 'N', len: 2 },furniture)
    expect(door.tray).toEqual([{ furniture: 'sofa' }])
    expect(removePiece(level,id).tray).toEqual([])
  })
  test('a second sofa gets its own name',() => {
    let level = twoRooms()
    const ids = ['sofa','sofa','sofa'].map(name => { const [next,id] = addPiece(level,name); level = next; return id })
    expect(ids).toEqual(['sofa','sofa-2','sofa-3'])
    expect(changePiece(level,'sofa-2',{ optional: true }).tray[1]).toEqual({ furniture: 'sofa', instance: 'sofa-2', optional: true })
  })
  test('every ready-made plan opens on the sheet without a loose end',() => {
    for (const [name,plan] of Object.entries(plans)) {
      const level = useShell(blankLevel('draft-a','家'),shell(plan,[]),furniture)
      expect(tidy(level,furniture),name).toEqual(level)
      expect(chores(level,furniture,rules),name).toMatchObject({ rooms: true, connected: true })
    }
  })
})
describe('finished levels',() => {
  const same = (level: Level) => ({ ...level, rooms: level.rooms.map(room => ({ id: room.id, cells: regionCells(room.cells) })), blocked: undefined })
  test('spreading a level over the sheet and cropping it again changes nothing',() => {
    for (const level of Object.values(levels).slice(0,20)) expect(same(cropped(spread(level)))).toEqual(same(level))
  })
  test('a spread level still passes with its own answer',() => {
    for (const level of Object.values(levels).slice(0,20)) expect(verifyLevel(levelSchema.parse(spread(level)),furniture,rules)).toEqual([])
  })
  test('a change that breaks the answer drops it, another change keeps it',() => {
    const level = spread(levels['home-001'])
    expect(recheck({ ...level, title: '新名字' },furniture,rules).solution).toBeDefined()
    expect(recheck(addPiece(level,'bed_double')[0],furniture,rules).solution).toBeUndefined()
    const door = levels['home-005'].doors[0].id
    expect(changeOpening(spread(levels['home-005']),'door',door,{ hinge: 'end' },furniture).doors[0].hinge).toBe('end')
  })
})
