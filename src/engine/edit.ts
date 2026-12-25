import type { Furniture, Level, Opening, Point, Pose, Rule } from '../data/schemas'
import { BoardIndex, initialBoard, instanceId, type Aperture, type Catalog } from './board'
import { evaluate, submit, tips, type Tip } from './checks'
import { openingEdges, pointKey, regionCells, sides, step } from './geometry'

/** Changes a level maker can make. Each returns a new level; walls, openings and furniture are kept lawful. */
export const drawingGrid = { cols: 13, rows: 9 }
export const roomKinds = ['living','bedroom','kitchen','bathroom','study','entryway'] as const
export type RoomKind = typeof roomKinds[number]
export type Openable = Aperture['kind']
export type Shell = Pick<Level,'grid'|'rooms'|'blocked'|'entry'|'doors'|'windows'|'beams'>

const cellsOf = (level: Shell) => {
  const cells = new Map<string,string>()
  for (const room of level.rooms) for (const cell of regionCells(room.cells)) cells.set(pointKey(cell),room.id)
  return cells
}
const mask = ({ cols, rows }: Level['grid'], has: (cell: Point) => boolean) =>
  Array.from({ length: rows }, (_, y) => Array.from({ length: cols }, (_, x) => has([x,y]) ? 'X' : '.').join(''))
const isEmpty = (rows: string[]) => rows.every(row => !row.includes('X'))
const place = <T extends { x: number; y: number }>(value: T, dx: number, dy: number): T => ({ ...value, x: value.x + dx, y: value.y + dy })

/** Slides the whole home by whole tiles onto a sheet of another size. */
function shift<T extends Shell>(level: T, grid: Level['grid'], dx: number, dy: number): T {
  const move = (region: Level['blocked']) => {
    const cells = new Set(regionCells(region).map(([x,y]) => pointKey([x + dx,y + dy])))
    return mask(grid,cell => cells.has(pointKey(cell)))
  }
  const rooms = level.rooms.map(room => ({ ...room, cells: move(room.cells), ...(room.labelAt ? { labelAt: [room.labelAt[0] + dx,room.labelAt[1] + dy] as Point } : {}) }))
  const inside = new Set(rooms.flatMap(room => regionCells(room.cells).map(pointKey)))
  const blocked = mask(grid,cell => !inside.has(pointKey(cell)))
  return { ...level, grid, rooms, blocked: isEmpty(blocked) ? [] : blocked, entry: place(level.entry,dx,dy),
    doors: level.doors.map(door => place(door,dx,dy)), windows: level.windows.map(window => place(window,dx,dy)), beams: level.beams.map(beam => place(beam,dx,dy)) }
}
function shiftAll(level: Level, grid: Level['grid'], dx: number, dy: number): Level {
  return { ...shift(level,grid,dx,dy), wealthSpot: level.wealthSpot === 'auto' ? 'auto' : [level.wealthSpot[0] + dx,level.wealthSpot[1] + dy],
    fixed: level.fixed.map(item => place(item,dx,dy)),
    tray: level.tray.map(item => item.start ? { ...item, start: place(item.start,dx,dy) } : item),
    ...(level.solution ? { solution: { items: level.solution.items.map(item => place(item,dx,dy)),
      ...(level.solution.openings ? { openings: Object.fromEntries(Object.entries(level.solution.openings).map(([id,[x,y]]) => [id,[x + dx,y + dy] as Point])) } : {}) } } : {}) }
}
/** Lays the home in the middle of the full drawing sheet, so there is room to draw on every side. */
export function spread(level: Level): Level {
  const { cols, rows } = drawingGrid
  if (level.grid.cols > cols || level.grid.rows > rows) return level
  return shiftAll(level,drawingGrid,Math.floor((cols - level.grid.cols) / 2),Math.floor((rows - level.grid.rows) / 2))
}
/** Cuts the sheet down to the home, the way finished levels are stored. */
export function cropped(level: Level): Level {
  const cells = level.rooms.flatMap(room => regionCells(room.cells))
  if (!cells.length) return level
  const [left,top] = [0,1].map(axis => Math.min(...cells.map(cell => cell[axis])))
  const [right,bottom] = [0,1].map(axis => Math.max(...cells.map(cell => cell[axis])))
  const beams = level.beams.flatMap(beam => {
    const x = Math.max(left,beam.x), y = Math.max(top,beam.y), w = Math.min(right + 1,beam.x + beam.w) - x, h = Math.min(bottom + 1,beam.y + beam.h) - y
    return w > 0 && h > 0 ? [{ x, y, w, h }] : []
  })
  // A home still too small for its front door keeps the door at its edge, so that the sheet can be read again.
  const entry = { ...level.entry, x: Math.min(right,Math.max(left,level.entry.x)), y: Math.min(bottom,Math.max(top,level.entry.y)) }
  return shiftAll({ ...level, beams, entry },{ cols: right - left + 1, rows: bottom - top + 1 },-left,-top)
}

export function blankLevel(id: string, title: string): Level {
  return { id, version: 1, title, drawingNo: 'A-01', floor: '1F', grid: drawingGrid, north: 'up', rooms: [], blocked: [],
    entry: { x: 6, y: 8, side: 'S', len: 2 }, doors: [], windows: [], beams: [], wealthSpot: 'auto', fixed: [], tray: [], rules: [], requireAccess: true }
}

const home = (level: Level, catalog: Catalog) => new BoardIndex({ ...level, fixed: [], tray: [] },{ items: {}, openings: {} },catalog)
const opening = (level: Level, kind: Openable, id: string): Aperture | undefined =>
  kind === 'entry' ? { ...level.entry, id: 'entry', kind, movable: false }
    : kind === 'door' ? level.doors.filter(door => door.id === id).map(door => ({ ...door, kind }))[0]
      : level.windows.filter(window => window.id === id).map(window => ({ ...window, kind }))[0]
/** Every place on the walls where an opening of this kind and width may go. */
export function openingSpots(level: Level, kind: Openable, len: number, catalog: Catalog, id = ''): Opening[] {
  const board = home(level,catalog), { cols, rows } = level.grid
  const spots: Opening[] = []
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) for (const side of sides) {
    // A door is the same seen from either room, so only one side of it is offered.
    if (kind === 'door' && (side === 'E' || side === 'S')) continue
    const spot = { x, y, side, len }
    if (board.openingValid({ ...spot, id, kind, movable: true })) spots.push(spot)
  }
  return spots
}
const middle = ({ x, y, side, len }: Opening) => 'NS'.includes(side) ? [x + len / 2,y + Number(side === 'S')] : [x + Number(side === 'E'),y + len / 2]
/** The offered place nearest to a point on the sheet, in tiles. */
export function nearestSpot(spots: Opening[], [x,y]: readonly [number,number], within = Infinity) {
  const far = (spot: Opening) => Math.hypot(middle(spot)[0] - x,middle(spot)[1] - y)
  const best = spots.reduce<Opening | undefined>((best,spot) => !best || far(spot) < far(best) ? spot : best,undefined)
  return best && far(best) <= within ? best : undefined
}
/** The next offered place in a direction, the straightest and closest first. */
export function spotToward(spots: Opening[], from: Opening, [dx,dy]: Point) {
  const [x,y] = middle(from)
  const reach = (spot: Opening) => {
    const [a,b] = middle(spot), along = (a - x) * dx + (b - y) * dy
    return along > .2 ? along + Math.abs((a - x) * dy + (b - y) * dx) * 3 + Number(spot.side !== from.side) : Infinity
  }
  return spots.filter(spot => reach(spot) < Infinity).sort((a,b) => reach(a) - reach(b))[0]
}
function putOpening(level: Level, kind: Openable, id: string, value: Partial<Opening & { swing: 'in' | 'out'; movable: boolean }>): Level {
  if (kind === 'entry') return { ...level, entry: { ...level.entry, ...value } }
  return kind === 'door' ? { ...level, doors: level.doors.map(door => door.id === id ? { ...door, ...value } : door) }
    : { ...level, windows: level.windows.map(window => window.id === id ? { ...window, ...value } : window) }
}
const freeId = (used: string[], stem: string) => {
  for (let n = 1; ; n++) if (!used.includes(stem + n)) return stem + n
}
/** Puts back what a change of walls or openings left hanging: openings slide along, furniture returns to the tray. */
export function tidy(level: Level, catalog: Catalog): Level {
  let next = level
  const refit = (kind: Openable, id: string) => {
    const value = opening(next,kind,id)
    if (!value || home(next,catalog).openingValid(value)) return
    const [x,y] = middle(value)
    const spot = nearestSpot(openingSpots(next,kind,value.len,catalog,id),[x,y],kind === 'entry' ? Infinity : 2.2)
    if (spot) next = putOpening(next,kind,id,spot)
    else if (kind === 'door') next = { ...next, doors: next.doors.filter(door => door.id !== id) }
    else if (kind === 'window') next = { ...next, windows: next.windows.filter(window => window.id !== id) }
  }
  for (const window of level.windows) refit('window',window.id)
  for (const door of level.doors) refit('door',door.id)
  refit('entry','entry')
  const rooms = cellsOf(next)
  next = { ...next, beams: next.beams.filter(beam => regionCells([[beam.x,beam.y,beam.w,beam.h]]).some(cell => rooms.has(pointKey(cell)))) }
  const kept: Level = { ...next, fixed: [], tray: next.tray.map(({ start: _, ...item }) => item) }
  const fits = (id: string, def: Furniture, pose: Pose) => !new BoardIndex(kept,{ ...initialBoard(kept), openings: {} },catalog).placement(id,def,pose)
  for (const item of level.fixed) if (fits(item.furniture,catalog[item.furniture],item)) kept.fixed = [...kept.fixed,item]
    else kept.tray = [...kept.tray,{ furniture: item.furniture }]
  for (const item of level.tray) if (item.start && fits(instanceId(item),catalog[item.furniture],item.start))
    kept.tray = kept.tray.map(other => instanceId(other) === instanceId(item) ? { ...other, start: item.start } : other)
  return kept
}

/** Fills tiles with a room, or clears them. A room keeps its name and its place in the list. */
export function paintRoom(level: Level, cells: Point[], kind: RoomKind | undefined, catalog: Catalog): Level {
  const map = cellsOf(level)
  for (const cell of cells) if (kind) map.set(pointKey(cell),kind); else map.delete(pointKey(cell))
  const known = new Map(level.rooms.map(room => [room.id,room]))
  if (kind && !known.has(kind)) known.set(kind,{ id: kind, label: 'room.' + kind, cells: [] })
  const rooms = [...known.values()].flatMap(room => {
    const cells = mask(level.grid,cell => map.get(pointKey(cell)) === room.id)
    return isEmpty(cells) ? [] : [{ ...room, cells, labelAt: undefined }]
  })
  const blocked = mask(level.grid,cell => !map.has(pointKey(cell)))
  return tidy({ ...level, rooms, blocked: isEmpty(blocked) ? [] : blocked },catalog)
}
/** Starts over from a ready-made plan. Furniture and rules stay in the tray. */
export function useShell(level: Level, shell: Shell, catalog: Catalog): Level {
  const { grid } = shell
  const placed = shift(shell,drawingGrid,Math.floor((drawingGrid.cols - grid.cols) / 2),Math.floor((drawingGrid.rows - grid.rows) / 2))
  return tidy({ ...level, ...placed },catalog)
}
export function addOpening(level: Level, kind: Openable, spot: Opening, catalog: Catalog): [Level,string] {
  if (kind === 'entry') return [tidy(putOpening(level,kind,'entry',spot),catalog),'entry']
  const id = freeId([...level.doors,...level.windows].map(value => value.id),kind === 'door' ? 'd' : 'w')
  const next = kind === 'door' ? { ...level, doors: [...level.doors,{ ...spot, id, movable: true, swing: 'in' as const }] }
    : { ...level, windows: [...level.windows,{ ...spot, id, movable: true }] }
  return [tidy(next,catalog),id]
}
export function changeOpening(level: Level, kind: Openable, id: string, value: Parameters<typeof putOpening>[3], catalog: Catalog): Level {
  return tidy(putOpening(level,kind,id,value),catalog)
}
export function removeOpening(level: Level, id: string): Level {
  return { ...level, doors: level.doors.filter(door => door.id !== id), windows: level.windows.filter(window => window.id !== id) }
}
/** Adds a piece to the tray, or straight onto the plan. */
export function addPiece(level: Level, furniture: string, start?: Pose): [Level,string] {
  const used = [...level.tray.map(instanceId),...level.fixed.map(item => item.furniture)]
  const id = used.includes(furniture) ? freeId([...used,furniture + '-1'],furniture + '-') : furniture
  return [{ ...level, tray: [...level.tray,{ furniture, ...(id === furniture ? {} : { instance: id }), ...(start ? { start } : {}) }] },id]
}
export type PieceState = { start?: Pose; optional?: boolean; choice?: string }
export function changePiece(level: Level, id: string, value: PieceState): Level {
  // Of several alternatives only one can be on the plan; a piece that joins them goes back to its card.
  const joins = value.choice && level.tray.some(item => item.choice === value.choice && item.start && instanceId(item) !== id)
  return { ...level, tray: level.tray.map(item => {
    if (instanceId(item) !== id) return item
    const { start, optional, choice, ...rest } = { ...item, ...value, ...(joins ? { start: undefined } : {}) }
    return { ...rest, ...(start ? { start } : {}), ...(optional ? { optional } : {}), ...(choice ? { choice } : {}) }
  }) }
}
export const removePiece = (level: Level, id: string): Level =>
  ({ ...level, tray: level.tray.filter(item => instanceId(item) !== id), fixed: level.fixed.filter(item => item.furniture !== id) })

export type Chore = 'rooms' | 'connected' | 'furniture' | 'rules' | 'fault' | 'solved'
/** What still stands between a drawing and a level others can play, in the order it is usually done. */
export function chores(level: Level, catalog: Catalog, rules: Record<string,Rule>): Record<Chore,boolean> {
  const empty = home(level,catalog)
  const entryValid = empty.openingValid(empty.apertures[0])
  const reached = new Set([...empty.reachable].map(key => empty.rooms.get(key)))
  const start = new BoardIndex(level,initialBoard(level),catalog)
  const told = tips(start,rules,evaluate(start,rules))
  return {
    rooms: level.rooms.length > 0 && entryValid,
    connected: level.rooms.length > 0 && entryValid && level.rooms.every(room => reached.has(room.id)),
    furniture: level.tray.length > 0,
    rules: level.rules.length > 0,
    fault: told.some(tip => tip.status !== 'good'),
    solved: Boolean(level.solution),
  }
}
/** Which of `ids` suit a level: those it breaks, then those about furniture still in its cards, then a few it keeps. */
export function suggestions(ids: string[], status: Record<string,Tip['status'] | 'idle'>) {
  const of = (wanted: Tip['status']) => ids.filter(id => status[id] === wanted), bad = of('bad').slice(0,5)
  return [...bad,...of('pending').slice(0,5-bad.length),...of('good').slice(0,2)]
}
/** Drops a recorded answer that a later change has broken. */
export function recheck(level: Level, catalog: Catalog, rules: Record<string,Rule>): Level {
  const { solution, ...rest } = level
  if (!solution) return level
  const ids = level.tray.map(instanceId)
  if (solution.items.some(item => !ids.includes(item.furniture))) return rest
  const openings = [...level.doors,...level.windows], walls = new BoardIndex(level,{ items: {}, openings: {} },catalog)
  if (Object.entries(solution.openings ?? {}).some(([id,point]) => !openings.some(value => value.id === id && value.movable && walls.slides(value,point)))) return rest
  const board = new BoardIndex(level,{ items: Object.fromEntries(solution.items.map(({ furniture, ...pose }) => [furniture,pose])), openings: solution.openings ?? {} },catalog)
  return board.apertures.every(value => board.openingValid(value)) && submit(board,evaluate(board,rules)).pass ? level : rest
}
