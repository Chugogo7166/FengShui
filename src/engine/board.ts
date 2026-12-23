import type { Edge, Furniture, Level, Opening, Point, Pose } from '../data/schemas'
import { edgeKey, footprint, openingEdges, opposite, pointKey, rect, regionCells, same, sides, step, turn } from './geometry'

/** `loose` is furniture lying on the desk outside the plan, in screen units. It takes no part in any rule. */
export type Board = { items: Record<string, Pose>; openings: Record<string, Point>; loose?: Record<string, Pose> }
export type Catalog = Record<string, Furniture>
export type Item = { id: string; def: Furniture; pose: Pose; cells: Point[] }
export type Aperture = Opening & { id: string; kind: 'entry' | 'door' | 'window'; movable: boolean; swing?: 'in' | 'out' }
export type PlacementIssue = 'outside' | 'bounds' | 'overlap' | 'wall' | 'swing' | 'opening'
export const instanceId = (item: Level['tray'][number]) => item.instance ?? item.furniture
export function initialBoard(level: Level): Board {
  return { items: Object.fromEntries(level.tray.flatMap(item => item.start ? [[instanceId(item), item.start]] : [])), openings: {} }
}

export class BoardIndex {
  readonly rooms = new Map<string, string>()
  readonly outside: Set<string>
  readonly beams: Set<string>
  readonly items: Item[]
  readonly occupancy = new Map<string, Item[]>()
  readonly apertures: Aperture[]
  readonly openings = new Map<string, Aperture>()
  readonly clearance = new Set<string>()
  readonly blockedClearance = new Set<string>()
  readonly reachable = new Set<string>()
  readonly wealth: Point | undefined

  constructor(readonly level: Level, readonly board: Board, readonly catalog: Catalog) {
    for (const room of level.rooms) for (const cell of regionCells(room.cells)) this.rooms.set(pointKey(cell), room.id)
    this.outside = new Set(regionCells(level.blocked).map(pointKey))
    this.beams = new Set(level.beams.flatMap(b => rect(b.x, b.y, b.w, b.h)).map(pointKey))
    const legacyEntry = level.entry.y === level.grid.rows && level.entry.side === 'S'
    this.apertures = [
      { ...level.entry, y: level.entry.y - Number(legacyEntry), id: 'entry', kind: 'entry' as const, movable: false },
      ...level.doors.map(value => ({ ...value, kind: 'door' as const })),
      ...level.windows.map(value => ({ ...value, kind: 'window' as const })),
    ].map(value => {
      const offset = board.openings[value.id]
      return offset && value.movable ? { ...value, x: offset[0], y: offset[1] } : value
    })
    for (const opening of this.apertures) for (const [x,y,side] of openingEdges(opening)) {
      this.openings.set(edgeKey([x,y,side]), opening)
      if (opening.kind === 'window') continue
      this.clearance.add(pointKey([x,y]))
      const other = step([x,y], side)
      if (opening.kind === 'door') this.clearance.add(pointKey(other))
      const inward = opening.kind === 'entry' || opening.swing !== 'out'
      const start: Point = inward ? [x,y] : other
      let cell = start
      for (let i = 0; i < opening.len; i++) {
        if (this.room(cell) === this.room(start)) this.clearance.add(pointKey(cell))
        cell = step(cell, inward ? opposite(side) : side)
      }
    }
    this.items = [
      ...level.fixed.map(item => ({ id: item.furniture, def: catalog[item.furniture], pose: item })),
      ...level.tray.flatMap(item => {
        const id = instanceId(item)
        const pose = board.items[id]
        return pose ? [{ id, def: catalog[item.furniture], pose }] : []
      }),
    ].filter(item => item.def).map(item => ({ ...item, cells: footprint(item.def, item.pose) }))
    for (const item of this.items) for (const cell of item.cells) {
      const key = pointKey(cell)
      const existing = this.occupancy.get(key) ?? []
      existing.push(item)
      this.occupancy.set(key, existing)
      if (this.clearance.has(key)) this.blockedClearance.add(key)
    }
    const entry = this.apertures[0]
    const queue: Point[] = openingEdges(entry).map(([x,y]) => [x,y])
    for (let i = 0; i < queue.length; i++) {
      const cell = queue[i]
      const key = pointKey(cell)
      if (!this.room(cell) || this.occupancy.has(key) || this.reachable.has(key)) continue
      this.reachable.add(key)
      for (const side of sides) if (this.walkableEdge([...cell,side])) queue.push(step(cell, side))
    }
    const axis = entry.side === 'N' || entry.side === 'S' ? 1 : 0
    const edgePosition = axis === 1 ? entry.y : entry.x
    const tangentPosition = axis === 1 ? entry.x : entry.y
    const corners = rect(0, 0, level.grid.cols, level.grid.rows).filter(cell =>
      this.room(cell) === this.room([entry.x,entry.y]) && this.room(cell) &&
      sides.some((side, i) => this.solid([...cell,side]) && this.solid([...cell,sides[(i+1)%4]])))
    corners.sort((a,b) => Math.abs(b[axis]-edgePosition)-Math.abs(a[axis]-edgePosition) ||
      Math.abs(b[1-axis]-tangentPosition)-Math.abs(a[1-axis]-tangentPosition) || a[1]-b[1] || a[0]-b[0])
    this.wealth = level.wealthSpot === 'auto' ? corners[0] : level.wealthSpot
  }

  inBounds([x,y]: Point) {
    return x >= 0 && y >= 0 && x < this.level.grid.cols && y < this.level.grid.rows
  }
  room(cell: Point) {
    const key = pointKey(cell)
    return this.inBounds(cell) && !this.outside.has(key) ? this.rooms.get(key) : undefined
  }
  boundary([x,y,side]: Edge) { return this.room([x,y]) !== this.room(step([x,y], side)) }
  solid(edge: Edge) { return this.boundary(edge) && !this.openings.has(edgeKey(edge)) }
  walkableEdge(edge: Edge) {
    return !this.boundary(edge) || this.openings.get(edgeKey(edge))?.kind === 'door'
  }
  placement(id: string, def: Furniture, pose: Pose): PlacementIssue | undefined {
    const cells = footprint(def, pose)
    for (const cell of cells) {
      if (!this.inBounds(cell)) return 'bounds'
      if (!this.room(cell)) return 'outside'
      if (this.occupancy.get(pointKey(cell))?.some(item => item.id !== id)) return 'overlap'
      if (this.clearance.has(pointKey(cell))) return 'swing'
      for (const side of sides) if (this.boundary([...cell,side]) && cells.some(other => same(other,step(cell,side)))) return 'wall'
    }
  }
  openingValid(opening: Aperture) {
    return openingEdges(opening).every(([x,y,side]) => {
      const room = this.room([x,y])
      const other = this.room(step([x,y],side))
      const conflicts = this.apertures.some(value => value.id !== opening.id &&
        openingEdges(value).some(edge => edgeKey(edge) === edgeKey([x,y,side])))
      return room && room !== other && !conflicts && (opening.kind === 'door' ? Boolean(other) : !other)
    })
  }
  accessPoints(item: Item): Point[] {
    const own = new Set(item.cells.map(pointKey))
    return item.cells.flatMap(cell => item.def.useSide.map(side => turn(side,item.pose.r)).flatMap(side => {
      const target = step(cell,side)
      return !own.has(pointKey(target)) && this.walkableEdge([...cell,side]) ? [target] : []
    }))
  }
  accessible(item: Item) {
    return !item.def.useSide.length || this.accessPoints(item).some(point => this.reachable.has(pointKey(point)))
  }
}
