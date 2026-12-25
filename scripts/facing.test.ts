import { expect, test } from 'vitest'
import { furniture, levels } from '../src/data/loader'
import type { Level, Point, Pose } from '../src/data/schemas'
import { solutionBoard } from '../src/data/validation'
import { BoardIndex } from '../src/engine/board'
import { facingRoom, wallSide } from '../src/engine/facing'
import { furnitureEdges } from '../src/engine/geometry'

/** One room of 9 × 7 tiles inside a larger sheet, with nothing but the entry in its south wall. */
const room = { ...levels['home-001'], grid: { cols: 13, rows: 9 }, rooms: [{ id: 'living', cells: [[2,1,9,7]] }], blocked: [], fixed: [], beams: [], doors: [], windows: [],
  entry: { x: 9, y: 7, side: 'S', len: 1 }, tray: [{ furniture: 'sofa' },{ furniture: 'toilet' },{ furniture: 'desk' },{ furniture: 'bed_double' },{ furniture: 'plant' },{ furniture: 'wardrobe' }] } as unknown as Level
const empty = new BoardIndex(room,{ items: {}, openings: {} },furniture)
const face = (id: string, centre: Point, r: Pose['r'], index = empty) => facingRoom(index,id,furniture[id],centre,r)

test('a sofa turns its back to whichever wall it is dragged against',() => {
  // Held level, four tiles wide, its end touches the west wall.
  expect(face('sofa',[4,4.5],0)).toEqual({ x: 2, y: 3, r: 3 })
  expect(face('sofa',[9,4.5],0)).toEqual({ x: 9, y: 3, r: 1 })
  expect(face('sofa',[6,2],2)).toEqual({ x: 4, y: 1, r: 0 })
  expect(face('sofa',[5,7],0)).toEqual({ x: 3, y: 6, r: 2 })
  // Pushed on until its middle is over the last tile, it still stands at the wall.
  expect(face('sofa',[2.6,4.5],0)).toEqual({ x: 2, y: 3, r: 3 })
})
test('away from the walls nothing turns, and in a corner a piece that has its back to one wall stays as it is',() => {
  expect(face('sofa',[6.5,4.5],0)).toBeUndefined()
  expect(face('sofa',[4,2],0)).toEqual({ x: 2, y: 1, r: 0 })
  expect(face('sofa',[3,3],3)).toEqual({ x: 2, y: 1, r: 3 })
  expect(face('sofa',[1,4],0)).toBeUndefined()
})
test('a bed puts its headboard to the wall; a desk and a plant stay as they are held',() => {
  // Dragged foot first against the south wall.
  const bed = face('bed_double',[5,6],0)!
  expect(furnitureEdges(furniture.bed_double,bed,'head').every(edge => empty.boundary(edge))).toBe(true)
  expect(face('desk',[3,4],0)).toBeUndefined()
  expect(face('plant',[2.5,4.5],0)).toBeUndefined()
})
test('it does not turn where the turned piece has no room or could not be used',() => {
  const full = new BoardIndex(room,{ items: { wardrobe: { x: 3, y: 3, r: 1 } }, openings: {} },furniture)
  expect(face('sofa',[4,4.5],0,full)).toBeUndefined()
  const narrow = { ...room, rooms: [{ id: 'living', cells: [[2,1,2,7]] }], entry: { x: 2, y: 7, side: 'S', len: 1 } } as unknown as Level
  // Two tiles wide: against either long wall the front of the sofa would touch the other.
  expect(face('sofa',[3,4],1,new BoardIndex(narrow,{ items: {}, openings: {} },furniture))?.r).not.toBe(1)
})
test('it hardly ever turns a piece away from the known answer of a level',() => {
  let pieces = 0, turned = 0
  for (const level of Object.values(levels)) {
    const index = new BoardIndex(level,solutionBoard(level),furniture)
    for (const { id, def, pose, cells } of index.items) {
      if (!wallSide(def) || !level.tray.some(item => (item.instance ?? item.furniture) === id)) continue
      const [w,h] = [0,1].map(axis => Math.max(...cells.map(cell => cell[axis])) + 1 - (axis ? pose.y : pose.x))
      const next = facingRoom(index,id,def,[pose.x + w / 2,pose.y + h / 2],pose.r)
      pieces++
      if (next && JSON.stringify(next) !== JSON.stringify({ x: pose.x, y: pose.y, r: pose.r })) turned++
    }
  }
  expect(pieces).toBeGreaterThan(400)
  expect(turned / pieces).toBeLessThan(.02)
})
