import type { Check, Edge, Level, Point, Rule } from '../data/schemas'
import { BoardIndex, instanceId, type Aperture, type Item } from './board'
import { furnitureEdges, openingEdges, opposite, pointKey, same, sides, step } from './geometry'

type Selector = { id: string } | { tag: string }
type Sight = 'entry' | 'doors' | 'doorways'
export type RuleResult = { pass: boolean; culprits: string[]; cells: Point[] }
const ok = (): RuleResult => ({ pass: true, culprits: [], cells: [] })
const fail = (items: Item[], cells: Point[] = items.flatMap(item => item.cells)): RuleResult => ({
  pass: false, culprits: [...new Set(items.map(item => item.id))],
  cells: [...new Map(cells.map(cell => [pointKey(cell), cell])).values()],
})
const select = (board: BoardIndex, selector: Selector) => board.items.filter(item =>
  'id' in selector ? item.id === selector.id : item.def.tags.includes(selector.tag))
const openings = (board: BoardIndex, kind: Sight | 'windows') => board.apertures.filter(a =>
  kind === 'doorways' ? a.kind !== 'window' : a.kind === (kind === 'doors' ? 'door' : kind === 'windows' ? 'window' : 'entry'))
const points = (apertures: Aperture[]): Point[] => apertures.flatMap(a => openingEdges(a).flatMap(([x,y,side]) =>
  a.kind === 'door' ? [[x,y] as Point, step([x,y],side)] : [[x,y] as Point]))
const face = (item: Item, edge: string) => furnitureEdges(item.def,item.pose,edge)
function projects(board: BoardIndex, [x,y,side]: Edge, targets: Point[], ignored?: Item) {
  let from: Point = [x,y]
  if (targets.some(target => same(target,from))) return true
  for (;;) {
    if (board.solid([...from,side])) return false
    const next = step(from,side)
    if (!board.room(next)) return false
    if (targets.some(target => same(target,next))) return true
    if (board.occupancy.get(pointKey(next))?.some(item => item !== ignored && item.def.tall)) return false
    from = next
  }
}

export function evaluateCheck(board: BoardIndex, check: Check): RuleResult {
  switch (check.type) {
    case 'allOf':
    case 'anyOf': {
      const results = check.checks.map(child => evaluateCheck(board,child))
      const failures = results.filter(result => !result.pass)
      if (check.type === 'allOf' ? failures.length === 0 : failures.length < results.length) return ok()
      return { pass: false, cells: failures.flatMap(r => r.cells), culprits: [...new Set(failures.flatMap(r => r.culprits))] }
    }
    case 'not': {
      const inner = evaluateCheck(board,check.check)
      if (!inner.pass) return ok()
      return fail('a' in check.check ? select(board,check.check.a) : [])
    }
    case 'notAdjacent': {
      const others = select(board,check.b)
      const bad = select(board,check.a).filter(item => others.some(other => item !== other && item.cells.some(cell =>
        other.cells.some(target => {
          const dx = Math.abs(cell[0]-target[0]), dy = Math.abs(cell[1]-target[1])
          if (dx + dy === 1) return sides.some(side => same(step(cell,side),target) &&
            (check.acrossWall || !board.solid([...cell,side])) &&
            (!check.edge || face(item,check.edge).some(([x,y,dir])=>same(cell,[x,y])&&dir===side)))
          return !check.diagonalOk && dx === 1 && dy === 1
        }))))
      return bad.length ? fail(bad) : ok()
    }
    case 'notUnder': {
      const items = select(board,check.a)
      const under = (cell: Point) => board.beams.has(pointKey(cell))
      const bad = items.filter(item => item.cells.some(under))
      return bad.length ? fail(bad,bad.flatMap(item => item.cells.filter(under))) : ok()
    }
    case 'backAgainstWall': {
      const bad = select(board,check.a).filter(item => {
        const edges = face(item,check.edge)
        return !edges.length || edges.some(([x,y,side]) => !board.solid([x,y,side]) &&
          !(check.tallOk && board.occupancy.get(pointKey(step([x,y],side)))?.some(other => other !== item && other.def.tall)))
      })
      return bad.length ? fail(bad) : ok()
    }
    case 'notInSight': {
      const source = check.from ? openings(board,check.from).flatMap(a => openingEdges(a).map(([x,y,side]): Edge => [x,y,opposite(side)])) : []
      const openingTargets = check.openings ? openings(board,check.openings) : []
      if (check.from && openingTargets.some(a => source.some(edge => projects(board,edge,points([a]))))) {
        return { pass:false, culprits:openingTargets.map(a=>a.id), cells:points(openingTargets) }
      }
      const targets = [
        ...(check.b ? select(board,check.b).flatMap(item => item.cells) : []),
        ...(check.openings ? points(openings(board,check.openings)) : []),
      ]
      const bad = select(board,check.a).filter(item => source.some(edge => projects(board,edge,item.cells)) ||
        (check.edge && face(item,check.edge).some(edge => projects(board,edge,targets,item))))
      return bad.length ? fail(bad) : ok()
    }
    case 'facing': {
      const destinations = check.awayFrom ? points(openings(board, check.awayFrom)) : []
      const bad = select(board,check.a).filter(item => {
        const edges = face(item,check.edge)
        return !edges.length || edges.some(([x,y,side]) => projects(board,[x,y,side],destinations,item) ||
          (check.towardOpen && (board.solid([x,y,side]) || board.occupancy.has(pointKey(step([x,y],side))))))
      })
      return bad.length ? fail(bad) : ok()
    }
    case 'placeAt': {
      const target = board.wealth
      const items = select(board,check.a)
      return target && items.some(item => item.cells.some(cell => same(cell,target))) ? ok() : fail(items,target ? [target] : [])
    }
    case 'notInZone': {
      const inZone = (cell: Point) => {
        if (check.zone !== 'center') return board.room(cell) === check.zone
        const { cols, rows } = board.level.grid
        return Math.abs(cell[0]-(cols-1)/2) <= cols/6 && Math.abs(cell[1]-(rows-1)/2) <= rows/6
      }
      const bad = select(board,check.a).filter(item => item.cells.some(inZone))
      return bad.length ? fail(bad,bad.flatMap(item => item.cells.filter(inZone))) : ok()
    }
    case 'keepClear': {
      const apertures = check.openings === 'windows' ? board.apertures.filter(a => a.kind === 'window') : openings(board,'doorways')
      const target = apertures.flatMap(a => openingEdges(a).flatMap(([x,y,side]) => {
        const cells: Point[] = []
        for (const start of (a.kind === 'door' ? [[x,y] as Point, step([x,y],side)] : [[x,y] as Point])) {
          let point = start
          for (let i = 0; i < check.safeDistance && board.room(point) === board.room(start); i++) {
            cells.push(point)
            point = step(point,same(start,[x,y]) ? opposite(side) : side)
          }
        }
        return cells
      }))
      const bad = select(board,check.a).filter(item => (!check.maxHeight || item.def.tall) &&
        item.cells.some(cell => target.some(point => same(cell,point))))
      return bad.length ? fail(bad) : ok()
    }
    case 'reachable': {
      const bad = select(board,check.a).filter(item => !board.accessible(item))
      return bad.length ? fail(bad,bad.flatMap(item => board.accessPoints(item))) : ok()
    }
  }
}

export function evaluate(board: BoardIndex, rules: Record<string, Rule>) {
  return Object.fromEntries(board.level.rules.map(id => [id,evaluateCheck(board,rules[id].check)]))
}

export function submit(board: BoardIndex, results: Record<string,RuleResult>) {
  const missing = board.level.tray.filter(item => !item.optional && !board.board.items[instanceId(item)])
  const inaccessible = board.level.requireAccess ? board.items.filter(item => !board.accessible(item)) : []
  const connectsRooms = !board.level.requireAccess || board.level.rooms.every(room =>
    [...board.reachable].some(cell => board.rooms.get(cell) === room.id))
  const legal = board.apertures.every(opening => board.openingValid(opening)) &&
    board.items.every(i => !board.placement(i.id,i.def,i.pose))
  const pass = legal && connectsRooms && !missing.length && !inaccessible.length && Object.values(results).every(r => r.pass)
  return { pass, legal, missing, inaccessible, connectsRooms }
}

export function checkpoints(level: Level, board: BoardIndex, results: Record<string,RuleResult>) {
  return level.checkpoints.map(checkpoint => {
    const failed = checkpoint.rules.find(id => !results[id].pass)
    const missing = checkpoint.focus && !board.items.some(item => item.id === checkpoint.focus)
    return { ...checkpoint, rule: failed ?? checkpoint.rules[0], status: missing ? 'pending' : failed ? 'bad' : 'good' }
  })
}
