import type { Edge, Furniture, Level, Opening, Point, Pose } from '../data/schemas'
import { edgeKey, footprint, furnitureEdges, openingEdges, opposite, pointKey, rect, regionCells, same, sides, step, turn } from './geometry'

/** The coordinate along the side of the desk that the piece went over. */
export type DeskExit = { edge: 'left' | 'right' | 'top' | 'bottom'; along: number }
/** `loose` and `thrown` are furniture outside the plan, with `thrownAt` recording the desk edge when known. */
export type Board = { items: Record<string, Pose>; openings: Record<string, Point>; loose?: Record<string, Pose>; thrown?: string[]; thrownAt?: Record<string, DeskExit> }
export type Catalog = Record<string, Furniture>
export type Item = { id: string; def: Furniture; pose: Pose; cells: Point[] }
export type Aperture = Opening & { id: string; kind: 'entry' | 'door' | 'window'; movable: boolean; swing?: 'in' | 'out' }
/** Why a piece cannot stand somewhere. Each has a line of text under `placement.`. */
export const placementIssues = ['outside','bounds','overlap','wall','swing','mount'] as const
export type PlacementIssue = typeof placementIssues[number]
export const instanceId = (item: Level['tray'][number]) => item.instance ?? item.furniture
/** The piece and its alternatives: whichever is put down takes the place of the others. */
export function rivals(level: Level, id: string) {
  const choice = level.tray.find(item => instanceId(item) === id)?.choice
  return choice ? level.tray.filter(item => item.choice === choice).map(instanceId) : [id]
}
export function initialBoard(level: Level): Board {
  return { items: Object.fromEntries(level.tray.flatMap(item => item.start ? [[instanceId(item), item.start]] : [])), openings: {} }
}

const memory = new WeakMap<Board['openings'],House>()
/** Everything the walls decide. Moving furniture keeps the same openings, so the last answer is reused. */
class House {
  readonly rooms = new Map<string, string>()
  readonly outside: Set<string>
  readonly beams: Set<string>
  readonly apertures: Aperture[]
  readonly openings = new Map<string, Aperture>()
  readonly clearance = new Set<string>()
  readonly wealth: Point | undefined
  /** The tiles the home spans, whatever the size of the sheet it is drawn on: left, top, width, height. */
  readonly span: readonly [number,number,number,number]

  static of(level: Level, openings: Board['openings']) {
    const known = memory.get(openings)
    if (known?.level === level) return known
    const house = new House(level,openings)
    memory.set(openings,house)
    return house
  }
  private constructor(readonly level: Level, moved: Board['openings']) {
    let [left,top,right,bottom] = [Infinity,Infinity,-Infinity,-Infinity]
    for (const room of level.rooms) for (const [x,y] of regionCells(room.cells)) {
      this.rooms.set(pointKey([x,y]), room.id)
      left = Math.min(left,x); top = Math.min(top,y); right = Math.max(right,x); bottom = Math.max(bottom,y)
    }
    this.span = this.rooms.size ? [left,top,right-left+1,bottom-top+1] : [0,0,level.grid.cols,level.grid.rows]
    this.outside = new Set(regionCells(level.blocked).map(pointKey))
    this.beams = new Set(level.beams.flatMap(b => rect(b.x, b.y, b.w, b.h)).map(pointKey))
    const legacyEntry = level.entry.y === level.grid.rows && level.entry.side === 'S'
    this.apertures = [
      { ...level.entry, y: level.entry.y - Number(legacyEntry), id: 'entry', kind: 'entry' as const, movable: false },
      ...level.doors.map(value => ({ ...value, kind: 'door' as const })),
      ...level.windows.map(value => ({ ...value, kind: 'window' as const })),
    ].map(value => {
      const offset = moved[value.id]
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
    const entry = this.apertures[0]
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
  /**
   * Names the unbroken stretch of wall an edge belongs to, seen from its room. Doors and windows do not break it.
   * With `between`, the stretch also ends where the room behind the wall changes.
   */
  wall([x,y,side]: Edge, between = false) {
    const room = this.room([x,y]), other = this.room(step([x,y],side)), back = 'NS'.includes(side) ? 'W' : 'N'
    if (!room || !this.boundary([x,y,side])) return
    let start: Point = [x,y]
    const goesOn = (cell: Point) => this.room(cell) === room && this.boundary([...cell,side]) && (!between || this.room(step(cell,side)) === other)
    for (let next = step(start,back); goesOn(next); next = step(start,back)) start = next
    return [room,...start,side].join()
  }
  walkableEdge(edge: Edge) {
    return !this.boundary(edge) || this.openings.get(edgeKey(edge))?.kind === 'door'
  }
}

export class BoardIndex {
  private readonly house: House
  readonly items: Item[]
  /** Pieces standing on the floor, by tile. */
  readonly occupancy = new Map<string, Item[]>()
  /** Pieces hanging above the floor, by tile. */
  readonly overhead = new Map<string, Item[]>()
  readonly blockedClearance = new Set<string>()
  readonly reachable = new Set<string>()

  constructor(readonly level: Level, readonly board: Board, readonly catalog: Catalog) {
    this.house = House.of(level,board.openings)
    this.items = [
      ...level.fixed.map(item => ({ id: item.furniture, def: catalog[item.furniture], pose: item })),
      ...level.tray.flatMap(item => {
        const id = instanceId(item)
        const pose = board.items[id]
        return pose ? [{ id, def: catalog[item.furniture], pose }] : []
      }),
    ].filter(item => item.def).map(item => ({ ...item, cells: footprint(item.def, item.pose) }))
    for (const item of this.items) for (const cell of item.cells) {
      const key = pointKey(cell), hangs = item.def.layer === 'overhead', layer = this.layer(item.def)
      layer.set(key, [...layer.get(key) ?? [], item])
      if (!hangs && this.clearance.has(key)) this.blockedClearance.add(key)
    }
    const queue: Point[] = openingEdges(this.apertures[0]).map(([x,y]) => [x,y])
    for (let i = 0; i < queue.length; i++) {
      const cell = queue[i]
      const key = pointKey(cell)
      if (!this.room(cell) || this.occupancy.has(key) || this.reachable.has(key)) continue
      this.reachable.add(key)
      for (const side of sides) if (this.walkableEdge([...cell,side])) queue.push(step(cell, side))
    }
  }
  get rooms() { return this.house.rooms }
  get outside() { return this.house.outside }
  get beams() { return this.house.beams }
  get apertures() { return this.house.apertures }
  get openings() { return this.house.openings }
  get clearance() { return this.house.clearance }
  get wealth() { return this.house.wealth }
  get span() { return this.house.span }

  private layer(def: Furniture) { return def.layer === 'overhead' ? this.overhead : this.occupancy }
  inBounds(cell: Point) { return this.house.inBounds(cell) }
  room(cell: Point) { return this.house.room(cell) }
  boundary(edge: Edge) { return this.house.boundary(edge) }
  solid(edge: Edge) { return this.house.solid(edge) }
  wall(edge: Edge) { return this.house.wall(edge) }
  walkableEdge(edge: Edge) { return this.house.walkableEdge(edge) }
  placement(id: string, def: Furniture, pose: Pose): PlacementIssue | undefined {
    const cells = footprint(def, pose), own = rivals(this.level,id)
    for (const cell of cells) {
      if (!this.inBounds(cell)) return 'bounds'
      if (!this.room(cell)) return 'outside'
      if (this.layer(def).get(pointKey(cell))?.some(item => !own.includes(item.id))) return 'overlap'
      if (def.layer !== 'overhead' && this.clearance.has(pointKey(cell))) return 'swing'
      for (const side of sides) if (this.boundary([...cell,side]) && cells.some(other => same(other,step(cell,side)))) return 'wall'
    }
    if (def.mount && furnitureEdges(def, pose, 'back').some(edge => !this.solid(edge))) return 'mount'
  }
  /** An opening joins one room to one other, or to the outside. It never runs past the end of a wall between rooms. */
  openingValid(opening: Aperture) {
    const edges = openingEdges(opening), [[x,y,side]] = edges
    const room = this.room([x,y]), other = this.room(step([x,y],side))
    if (!room || room === other || (opening.kind === 'door') !== Boolean(other)) return false
    const taken = new Set(this.apertures.filter(value => value.id !== opening.id).flatMap(openingEdges).map(edgeKey))
    return edges.every(edge => this.room([edge[0],edge[1]]) === room && this.room(step([edge[0],edge[1]],side)) === other && !taken.has(edgeKey(edge)))
  }
  /** Whether an opening can be slid along its own wall to `point`, between the same two rooms. */
  slides({ x, y, side }: Opening, point: Point) {
    const wall = this.house.wall([x,y,side],true)
    return wall !== undefined && wall === this.house.wall([...point,side],true)
  }
  accessPoints(item: Item): Point[] {
    const own = new Set(item.cells.map(pointKey))
    return item.cells.flatMap(cell => item.def.useSide.map(side => turn(side,item.pose.r)).flatMap(side => {
      const target = step(cell,side)
      return !own.has(pointKey(target)) && this.walkableEdge([...cell,side]) ? [target] : []
    }))
  }
  accessible(item: Item) {
    return item.def.layer === 'overhead' || !item.def.useSide.length || this.accessPoints(item).some(point => this.reachable.has(pointKey(point)))
  }
}
