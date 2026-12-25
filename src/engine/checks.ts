import type { Check, Direction, Edge, Level, OpeningSelector, Point, Primitive, Rule } from '../data/schemas'
import { BoardIndex, instanceId, type Aperture, type Item } from './board'
import { edgeKey, furnitureEdges, openingEdges, opposite, pointKey, same, sides, step } from './geometry'

type Selector = { id: string } | { tag: string }
export type RuleResult = { pass: boolean; culprits: string[]; cells: Point[] }
const ok = (): RuleResult => ({ pass: true, culprits: [], cells: [] })
const unique = (cells: Point[]) => [...new Map(cells.map(cell => [pointKey(cell), cell])).values()]
const fail = (items: Item[], cells: Point[] = items.flatMap(item => item.cells)): RuleResult => ({
  pass: false, culprits: [...new Set(items.map(item => item.id))], cells: unique(cells),
})
/** Fails with every offending piece, or passes when there are none. */
const verdict = (bad: Item[], cells?: Point[]) => bad.length ? fail(bad,cells) : ok()
const matches = (item: Pick<Item,'id'|'def'>, selector: Selector) => 'id' in selector ? item.id === selector.id : item.def.tags.includes(selector.tag)
const select = (board: BoardIndex, selector: Selector) => board.items.filter(item => matches(item,selector))
/** Every single check inside a rule. */
export const primitives = (check: Check): Primitive[] =>
  'checks' in check ? check.checks.flatMap(primitives) : 'check' in check ? primitives(check.check) : [check]
const face = (item: Item, edge: string) => furnitureEdges(item.def,item.pose,edge)

function openings(board: BoardIndex, selector: OpeningSelector) {
  if (typeof selector === 'string') {
    const kinds = { entry: ['entry'], doors: ['door'], doorways: ['entry','door'], windows: ['window'] }[selector]
    return board.apertures.filter(a => kinds.includes(a.kind))
  }
  return board.apertures.filter(a => a.kind === selector.kind && (!selector.side || a.side === selector.side) &&
    (!selector.room || openingCells(a).some(cell => board.room(cell) === selector.room)))
}
/** The tiles on either side of an opening that belong to the home. */
const openingCells = (a: Aperture): Point[] => openingEdges(a).flatMap(([x,y,side]) =>
  a.kind === 'door' ? [[x,y] as Point, step([x,y],side)] : [[x,y] as Point])
/** Straight lines through an opening into the home; a door looks both ways. */
const lookingIn = (a: Aperture): Edge[] => openingEdges(a).flatMap(([x,y,side]): Edge[] =>
  a.kind === 'door' ? [[x,y,opposite(side)],[...step([x,y],side),side]] : [[x,y,opposite(side)]])

type Seen = { item?: Item; opening?: Aperture; cells: Point[] }
/**
 * Walks one straight line and lists what it meets, in order. Walls and tall furniture end the line;
 * an open door does not.
 */
function look(board: BoardIndex, [x,y,side]: Edge, own?: Item, blocks: (item: Item) => boolean = item => item.def.tall): Seen[] {
  const seen: Seen[] = [], cells: Point[] = []
  let cell: Point = [x,y]
  for (;;) {
    cells.push(cell)
    const here = board.occupancy.get(pointKey(cell))?.filter(item => item !== own) ?? []
    for (const item of here) seen.push({ item, cells: [...cells] })
    if (here.some(blocks)) return seen
    const edge: Edge = [...cell,side]
    const opening = board.openings.get(edgeKey(edge))
    if (opening) seen.push({ opening, cells: [...cells] })
    if (board.solid(edge) || !board.room(step(cell,side))) return seen
    cell = step(cell,side)
  }
}
/** Whether a slanted line between two tiles is free of walls and tall furniture. */
function visible(board: BoardIndex, from: Point, to: Point, target: Item) {
  const [dx,dy] = [to[0]-from[0], to[1]-from[1]], steps = Math.max(1,Math.ceil(Math.hypot(dx,dy)*24))
  let cell = from
  for (let i = 1; i <= steps; i++) {
    const next: Point = [Math.floor(from[0]+.5+dx*i/steps), Math.floor(from[1]+.5+dy*i/steps)]
    if (same(next,cell)) continue
    const across: Direction[] = []
    if (next[0] !== cell[0]) across.push(next[0] > cell[0] ? 'E' : 'W')
    if (next[1] !== cell[1]) across.push(next[1] > cell[1] ? 'S' : 'N')
    // A line through a corner is stopped by a wall on either side of it.
    if (across.some(side => board.solid([...cell,side]) || !board.room(step(cell,side)))) return false
    if (board.occupancy.get(pointKey(next))?.some(item => item !== target && item.def.tall)) return false
    cell = next
  }
  return true
}
const neighbours = (board: BoardIndex, [x,y,side]: Edge) => board.occupancy.get(pointKey(step([x,y],side))) ?? []
/** Whether a tile lies in a named part of the home. */
export function inZone(board: BoardIndex, zone: string, radius: number): (cell: Point) => boolean {
  const [left,top,cols,rows] = board.span
  const column = (x: number) => Math.abs(x-left-(cols-1)/2) <= cols/6
  if (zone === 'center') return ([x,y]) => column(x) && Math.abs(y-top-(rows-1)/2) <= rows/6
  if (zone === 'south') return ([x,y]) => column(x) && y-top >= rows*2/3
  if (zone === 'entrance') {
    const doorstep = openings(board,'entry').flatMap(openingCells)
    return cell => doorstep.some(([x,y]) => Math.max(Math.abs(cell[0]-x),Math.abs(cell[1]-y)) <= radius && board.room(cell) === board.room([x,y]))
  }
  return cell => board.room(cell) === zone
}
/** The walls a piece stands along. Touching one with its short end does not count. */
function wallsOf(board: BoardIndex, item: Item) {
  const [w,h] = [item.def.cells[0].length,item.def.cells.length], [across,down] = item.pose.r%2 ? [h,w] : [w,h]
  const along = sides.filter(side => 'NS'.includes(side) ? across >= down : down >= across)
  return new Set(item.cells.flatMap(([x,y]) => along.flatMap(side => board.solid([x,y,side]) ? [board.wall([x,y,side])] : [])))
}

export function evaluateCheck(board: BoardIndex, check: Check): RuleResult {
  switch (check.type) {
    case 'allOf':
    case 'anyOf': {
      const results = check.checks.map(child => evaluateCheck(board,child))
      const failures = results.filter(result => !result.pass)
      if (check.type === 'allOf' ? failures.length === 0 : failures.length < results.length) return ok()
      return { pass: false, cells: unique(failures.flatMap(r => r.cells)), culprits: [...new Set(failures.flatMap(r => r.culprits))] }
    }
    case 'not': {
      const inner = evaluateCheck(board,check.check)
      if (!inner.pass) return ok()
      return fail('a' in check.check ? select(board,check.check.a) : [])
    }
    case 'notAdjacent': {
      const others = select(board,check.b)
      return verdict(select(board,check.a).filter(item => others.some(other => item !== other && item.cells.some(cell =>
        other.cells.some(target => {
          const dx = Math.abs(cell[0]-target[0]), dy = Math.abs(cell[1]-target[1])
          if (dx + dy === 1) return sides.some(side => same(step(cell,side),target) &&
            (check.acrossWall || !board.solid([...cell,side])) &&
            (!check.edge || face(item,check.edge).some(([x,y,dir])=>same(cell,[x,y])&&dir===side)))
          return !check.diagonalOk && !check.edge && dx === 1 && dy === 1 && board.room(cell) === board.room(target)
        })))))
    }
    case 'notUnder': {
      const { by } = check
      const under = by
        ? (cell: Point) => Boolean(board.overhead.get(pointKey(cell))?.some(item => matches(item,by)))
        : (cell: Point) => board.beams.has(pointKey(cell))
      const bad = select(board,check.a).filter(item => item.cells.some(under))
      return verdict(bad,bad.flatMap(item => item.cells.filter(under)))
    }
    case 'backAgainstWall': {
      const gaps = (item: Item) => face(item,check.edge).filter(edge => !board.solid(edge))
      const bad = select(board,check.a).filter(item => gaps(item).length)
      return verdict(bad,bad.flatMap(item => gaps(item).map(([x,y]): Point => [x,y])))
    }
    case 'notBacking': {
      const behind = (item: Item) => face(item,check.edge).filter(([x,y,side]) => board.solid([x,y,side]) &&
        check.rooms.includes(board.room(step([x,y],side)) ?? ''))
      const bad = select(board,check.a).filter(item => behind(item).length)
      return verdict(bad,bad.flatMap(item => behind(item).map(([x,y]): Point => [x,y])))
    }
    case 'notInSight': {
      const { from, edge, b, through, openings: watched, softBlocker } = check
      const watchedOpenings = watched ? openings(board,watched) : []
      const blocks = (item: Item) => item.def.tall || Boolean(softBlocker && matches(item,softBlocker))
      const cells: Point[] = [], bad = new Set<Item>()
      const blame = (at: Point[], ...items: Item[]) => { for (const item of items) bad.add(item); cells.push(...at) }
      for (const item of select(board,check.a)) {
        // Seen from an opening.
        for (const a of from ? openings(board,from) : []) {
          for (const line of lookingIn(a)) {
            const hit = look(board,line,undefined,other => other !== item && blocks(other)).find(seen => seen.item === item)
            if (hit) blame(hit.cells,item)
          }
          if (!check.wide) continue
          for (const start of openingCells(a)) for (const cell of item.cells)
            if (visible(board,start,cell,item)) blame([cell],item)
        }
        // Looking out along one of its own sides.
        for (const line of edge ? face(item,edge) : []) {
          const entered = (seen: Seen) => !through || !seen.item ||
            face(seen.item,through).some(([x,y,side]) => side === opposite(line[2]) && same([x,y],seen.cells[seen.cells.length-1]))
          for (const seen of look(board,line,item,blocks)) {
            if (seen.item && b && matches(seen.item,b) && entered(seen)) blame(seen.cells,item,seen.item)
            const near = !check.sameRoom || board.room(seen.cells[seen.cells.length-1]) === board.room(item.cells[0])
            if (seen.opening && near && watchedOpenings.includes(seen.opening)) blame(seen.cells,item)
          }
        }
      }
      return verdict([...bad],cells)
    }
    case 'openingsApart': {
      const targets = openings(board,check.to)
      const culprits = new Set<string>(), cells: Point[] = []
      for (const a of check.shared ? openings(board,check.from).filter(a => targets.includes(a)) : []) {
        culprits.add(a.id)
        cells.push(...openingCells(a))
      }
      for (const a of openings(board,check.from)) for (const line of lookingIn(a)) for (const seen of look(board,line)) {
        if (!seen.opening || seen.opening === a || !targets.includes(seen.opening)) continue
        culprits.add(a.id).add(seen.opening.id)
        cells.push(...seen.cells)
      }
      return culprits.size ? { pass: false, culprits: [...culprits], cells: unique(cells) } : ok()
    }
    case 'faces':
      return verdict(select(board,check.a).filter(item => !face(item,check.edge).some(edge =>
        look(board,edge,item).some(seen => seen.item && matches(seen.item,check.b)))))
    case 'touching': {
      const bare = (item: Item) => face(item,check.edge).filter(edge => !neighbours(board,edge).some(other => matches(other,check.b)))
      const bad = select(board,check.a).filter(item => bare(item).length)
      return verdict(bad,bad.flatMap(item => bare(item).map(([x,y,side]) => step([x,y],side)).filter(cell => board.room(cell))))
    }
    case 'notOppositeEntry': {
      const against = opposite(openings(board,'entry')[0].side)
      return verdict(select(board,check.a).filter(item => face(item,check.edge).some(([,,side]) => side === against)))
    }
    case 'placeAt': {
      const target = board.wealth
      const items = select(board,check.a)
      return target && items.some(item => item.cells.some(cell => same(cell,target))) ? ok() : fail(items,target ? [target] : [])
    }
    case 'notInZone': {
      const within = inZone(board,check.zone,check.radius)
      const bad = select(board,check.a).filter(item => item.cells.some(within))
      return verdict(bad,bad.flatMap(item => item.cells.filter(within)))
    }
    case 'keepClear': {
      const target = new Set(openings(board,check.openings).flatMap(a => lookingIn(a).flatMap(([x,y,side]) => {
        const cells = check.beside ? sides.filter(next => next !== side && next !== opposite(side)).map(next => step([x,y],next))
          .filter(cell => board.room(cell) === board.room([x,y]) && board.solid([...cell,opposite(side)])).map(pointKey) : []
        let cell: Point = [x,y]
        for (let i = 0; i < check.safeDistance && board.room(cell) === board.room([x,y]); i++) {
          cells.push(pointKey(cell))
          cell = step(cell,side)
        }
        return cells
      })))
      const blocked = (cell: Point) => target.has(pointKey(cell))
      const bad = select(board,check.a).filter(item => (!check.maxHeight || item.def.tall) && item.cells.some(blocked))
      return verdict(bad,bad.flatMap(item => item.cells.filter(blocked)))
    }
    case 'frontClear': {
      const taken = (item: Item) => face(item,check.edge).filter(edge => board.solid(edge) || neighbours(board,edge).length)
      const bad = select(board,check.a).filter(item => taken(item).length)
      return verdict(bad,bad.flatMap(item => taken(item).map(([x,y,side]) => {
        const front = step([x,y],side)
        return board.room(front) && !board.solid([x,y,side]) ? front : [x,y] as Point
      })))
    }
    case 'notSameWall': {
      const others = select(board,check.b)
      const bad = select(board,check.a).flatMap(item => {
        const walls = wallsOf(board,item)
        return others.filter(other => other !== item && [...wallsOf(board,other)].some(wall => walls.has(wall))).flatMap(other => [item,other])
      })
      return verdict(bad)
    }
    case 'absent': return verdict(select(board,check.a))
    case 'reachable': {
      const bad = select(board,check.a).filter(item => !board.accessible(item))
      return verdict(bad,bad.flatMap(item => board.accessPoints(item)))
    }
  }
}

export function evaluate(board: BoardIndex, rules: Record<string, Rule>) {
  return Object.fromEntries(board.level.rules.map(id => [id,evaluateCheck(board,rules[id].check)]))
}

/** Tray pieces still to be placed. Alternatives count once, and only until one of them is down. */
export function missingPieces(board: BoardIndex) {
  const placed = (item: Level['tray'][number]) => Boolean(board.board.items[instanceId(item)])
  const settled = new Set(board.level.tray.filter(placed).map(item => item.choice))
  return board.level.tray.filter((item,i,tray) => !item.optional && !placed(item) &&
    (!item.choice || !settled.has(item.choice) && tray.findIndex(other => other.choice === item.choice && !other.optional) === i))
}

export function submit(board: BoardIndex, results: Record<string,RuleResult>) {
  const missing = missingPieces(board)
  const inaccessible = board.level.requireAccess ? board.items.filter(item => !board.accessible(item)) : []
  const connectsRooms = !board.level.requireAccess || board.level.rooms.every(room =>
    [...board.reachable].some(cell => board.rooms.get(cell) === room.id))
  const choices = board.level.tray.flatMap(item => item.choice && board.board.items[instanceId(item)] ? [item.choice] : [])
  const legal = board.apertures.every(opening => board.openingValid(opening)) &&
    board.items.every(i => !board.placement(i.id,i.def,i.pose)) && new Set(choices).size === choices.length
  const pass = legal && connectsRooms && !missing.length && !inaccessible.length && Object.values(results).every(r => r.pass)
  return { pass, legal, missing, inaccessible, connectsRooms }
}

const subjectsOf = (rule: Rule) => primitives(rule.check).flatMap(check => 'a' in check ? [check.a] : [])
/** True when the level has none of the furniture a rule is about, neither placed nor waiting. */
export function idle(board: BoardIndex, rule: Rule) {
  const subjects = subjectsOf(rule)
  return subjects.length > 0 && ![...board.level.tray,...board.level.fixed].some(item => subjects.some(subject => matches({ id: 'instance' in item ? instanceId(item) : item.furniture, def: board.catalog[item.furniture] },subject)))
}
export type Tip = { rule: string; status: 'good' | 'bad' | 'pending' }
/** One tip per rule. A rule about furniture that is still off the plan has nothing to judge yet. */
export function tips(board: BoardIndex, rules: Record<string,Rule>, results: Record<string,RuleResult>): Tip[] {
  const waiting = missingPieces(board).map(item => ({ id: instanceId(item), def: board.catalog[item.furniture] }))
  return board.level.rules.map(rule => {
    const subjects = subjectsOf(rules[rule])
    const pending = subjects.length > 0 && subjects.every(subject => !select(board,subject).length) &&
      subjects.some(subject => waiting.some(item => item.def && matches(item,subject)))
    return { rule, status: pending ? 'pending' : results[rule].pass ? 'good' : 'bad' }
  })
}
