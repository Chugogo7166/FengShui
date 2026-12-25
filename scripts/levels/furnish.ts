import type { Furniture, Level, Point, Pose, Rule } from '../../src/data/schemas'
import { furniture, rules } from '../../src/data/loader'
import { BoardIndex, instanceId, type Board, type Item } from '../../src/engine/board'
import { evaluate, evaluateCheck, submit, tips } from '../../src/engine/checks'
import { furnitureEdges, openingEdges, pointKey, regionCells, same, step } from '../../src/engine/geometry'
import { Session } from '../../src/state/session'

export type Random = (max: number) => number
export function randomizer(seed: number): Random {
  let state = seed >>> 0
  return max => {
    state = (state + 0x6d2b79f5) >>> 0
    let value = Math.imul(state ^ state >>> 15, 1 | state)
    value = value + Math.imul(value ^ value >>> 7, 61 | value) ^ value
    return ((value ^ value >>> 14) >>> 0) % max
  }
}
/** Rooms a piece feels at home in, best first. Anything else may stand in any room but the bathroom. */
const homes: Record<string,string[]> = {
  bed: ['bedroom'], cabinet: ['bedroom'], dresser: ['bedroom'], fire: ['kitchen'], water: ['kitchen'], prep: ['kitchen'], cupboard: ['kitchen'], hood: ['kitchen'], hanging: ['kitchen'], knife: ['kitchen'],
  wet: ['bathroom'], basin: ['bathroom'], sofa: ['living'], armchair: ['living'], tv: ['living','bedroom'], coffee_table: ['living'], table: ['living','kitchen'], desk: ['study'], bookshelf: ['study','living'],
  shoe: ['entryway','living'], screen: ['entryway','living'], altar: ['living'], shrine: ['living'], aquarium: ['living'], spotlight: ['living'], lamp: ['living','kitchen'], aircon: ['bedroom','living'],
  music: ['living','study','bedroom'], pet: ['living','bedroom'], laundry: ['bathroom'], light: ['living','study','bedroom'],
  big_plant: ['living'], potted: ['living','entryway','study','kitchen'],
}
/** The rooms of this home a piece belongs in. Without a kitchen of its own, a home cooks in the living room; nobody washes there. */
export function home(def: Furniture, level: Level) {
  const wanted = def.tags.map(tag => homes[tag]).find(Boolean) ?? ['living','study','entryway']
  const present = wanted.filter(id => level.rooms.some(room => room.id === id))
  return present.length || wanted[0] === 'bathroom' ? present : ['living']
}
/** Pieces standing in a room they have no business in. */
export const astray = (board: BoardIndex) => board.items
  .filter(item => !item.def.tags.includes('spike') && !home(item.def,board.level).includes(board.room(item.cells[0]) ?? '')).map(item => item.id)
/** Pieces nobody can explain. What a broken rule points at may stand in the wrong room, but plumbing stays where the pipes are. */
export const lost = (board: BoardIndex, blamed: Set<string>) => astray(board)
  .filter(id => !blamed.has(id) || board.items.some(item => item.id === id && item.def.tags.some(tag => ['wet','basin','laundry'].includes(tag))))
const has = (item: Item, tag: string) => item.def.tags.includes(tag)
const centre = ({ cells }: Item): Point => [cells.reduce((sum,[x]) => sum+x,0)/cells.length,cells.reduce((sum,[,y]) => sum+y,0)/cells.length]
const apart = (a: Item, b: Item) => Math.min(...a.cells.flatMap(([x,y]) => b.cells.map(([u,v]) => Math.abs(x-u)+Math.abs(y-v))))
const share = (cells: Point[], test: (cell: Point) => boolean) => cells.filter(test).length/Math.max(1,cells.length)

/** How far a layout is from one people would really live in. Zero is a tidy home. */
export function oddness(board: BoardIndex) {
  const cooking = board.items.filter(item => ['fire','water','prep','cupboard'].some(tag => has(item,tag)))
  let cost = 0
  for (const item of board.items.filter(item => !has(item,'spike'))) {
    const room = board.room(item.cells[0]) ?? '', wanted = home(item.def,board.level)
    const place = wanted.indexOf(room)
    cost += place < 0 ? 7 : place
    const back = furnitureEdges(item.def,item.pose,has(item,'bed') ? 'head' : has(item,'desk') ? 'front' : 'back')
    const open = back.filter(edge => !board.solid(edge)).length/Math.max(1,back.length)
    if (['against_wall','sofa','bed','cabinet','tv'].some(tag => has(item,tag))) cost += open*2.4
    else if (item.def.layer === 'floor' && !['coffee_table','table','screen','spike'].some(tag => has(item,tag))) {
      const touching = item.cells.some(cell => (['N','E','S','W'] as const).some(side => board.solid([...cell,side])))
      if (!touching) cost += 1.6
    }
    if (item.def.tall && !has(item,'screen')) cost += 1.2*[...board.openings.values()].filter(a => a.kind === 'window' && openingEdges(a).some(([x,y]) => item.cells.some(cell => same(cell,[x,y])))).length
    if (['cabinet','bookshelf','basin','dresser','fire','water'].some(tag => has(item,tag))) {
      const front = furnitureEdges(item.def,item.pose,'front')
      cost += share(front.map(([x,y,side]) => step([x,y],side)),cell => !board.room(cell) || board.occupancy.has(pointKey(cell)))
    }
    // Chairs along the long sides need room to pull out.
    if (has(item,'table') && has(item,'large')) cost += 2.5*['left','right'].filter(name => furnitureEdges(item.def,item.pose,name as 'left').some(edge => board.solid(edge) || board.occupancy.get(pointKey(step([edge[0],edge[1]],edge[2])))?.some(other => other.def.layer === 'floor'))).length
    const near = (tag: string, weight: number, reach = 1) => {
      const others = board.items.filter(other => other !== item && has(other,tag))
      if (others.length) cost += weight*Math.max(0,Math.min(...others.map(other => apart(item,other)))-reach)
    }
    const over = (tag: string) => share(item.cells,cell => board.items.some(other => other !== item && has(other,tag) && other.cells.some(at => same(at,cell))))
    if (has(item,'hood')) { near('fire',1.5,0); cost += 2.5*(1-over('fire')) }
    if (item.def.id === 'aircon') cost += 3*over('bed')
    if (has(item,'hanging')) cost += 3*Math.max(over('sofa'),over('tv'))
    // People stand before a shrine to pray.
    if (has(item,'shrine')) {
      const ground = [...item.cells,...furnitureEdges(item.def,item.pose,'front').map(([x,y,side]) => step([x,y],side))]
      cost += 4*share(ground,cell => Boolean(board.occupancy.get(pointKey(cell))?.some(other => !has(other,'altar') && !has(other,'aquarium'))))
    }
    if (has(item,'lamp')) near('table',1.5,0)
    if (has(item,'coffee_table')) near('sofa',.8,2)
    if (has(item,'armchair')) near('sofa',.5,3)
    if (has(item,'tv')) {
      const sofas = board.items.filter(other => has(other,'sofa'))
      const gaze = furnitureEdges(item.def,item.pose,'front')[0]
      if (gaze && sofas.length && room === 'living' && !sofas.some(sofa => {
        const [from,to] = [centre(item),centre(sofa)], [dx,dy] = [to[0]-from[0],to[1]-from[1]], [fx,fy] = step([0,0],gaze[2])
        // In front of the screen, with no other room in between.
        return dx*fx+dy*fy > Math.abs(dx*fy)+Math.abs(dy*fx)
          && [.2,.4,.6,.8].every(t => board.room([Math.round(from[0]+dx*t),Math.round(from[1]+dy*t)]) === room)
      })) cost += 1.5
    }
    if (cooking.includes(item) && cooking.length > 1) near(has(item,'fire') ? 'water' : 'fire',.35,3)
  }
  return cost
}

export type Target = (board: BoardIndex) => number
type Options = { steps: number; heat: number; openings: boolean; random: Random; target: Target; frozen?: ReadonlySet<string> }
/** Anneals a layout towards the lowest target. Every layout on the way is legal, so any of them can be saved. */
export function arrange(level: Level, start: Board, options: Options) {
  const { random, target, frozen } = options
  const ids = Object.keys(start.items).filter(id => !frozen?.has(id))
  const definition = (id: string) => furniture[level.tray.find(item => instanceId(item) === id)!.furniture]
  const originals = [...level.doors,...level.windows].filter(a => a.movable), drawn = new BoardIndex(level,{ items: {}, openings: {} },furniture)
  let index = new BoardIndex(level,start,furniture), cost = target(index)
  let best = index, lowest = cost
  for (let i = 0; i < options.steps && lowest > 0; i++) {
    const heat = options.heat*(1-i/options.steps)**2+.02
    let next: BoardIndex | undefined
    if (options.openings && originals.length && random(9) === 0) {
      const a = originals[random(originals.length)], [x,y] = index.board.openings[a.id] ?? [a.x,a.y], across = 'NS'.includes(a.side)
      const point: Point = across ? [random(level.grid.cols),y] : [x,random(level.grid.rows)]
      if (!drawn.slides(a,point)) continue
      const { [a.id]: _, ...rest } = index.board.openings
      next = new BoardIndex(level,{ ...index.board, openings: same(point,[a.x,a.y]) ? rest : { ...rest, [a.id]: point } },furniture)
      const moved = next.apertures.find(value => value.id === a.id)!
      if (!next.openingValid(moved) || next.blockedClearance.size || next.items.some(item => item.def.mount && next!.placement(item.id,item.def,item.pose))) continue
    } else {
      const id = ids[random(ids.length)]
      if (!id) break
      const def = definition(id), old = index.board.items[id]
      const jump = random(3) > 0
      const pose: Pose = jump ? { x: random(level.grid.cols), y: random(level.grid.rows), r: random(4) as Pose['r'] }
        : { x: Math.max(0,old.x+random(3)-1), y: Math.max(0,old.y+random(3)-1), r: random(4) ? old.r : random(4) as Pose['r'] }
      if (pose.x === old.x && pose.y === old.y && pose.r === old.r || index.placement(id,def,pose)) continue
      next = new BoardIndex(level,{ ...index.board, items: { ...index.board.items, [id]: pose } },furniture)
    }
    const value = target(next)
    if (value > cost && Math.exp((cost-value)/heat)*1000 < random(1000)) continue
    index = next; cost = value
    if (cost < lowest) { best = index; lowest = cost }
  }
  return { board: best.board, index: best, cost: lowest }
}
/** Drops the furniture anywhere legal, large pieces first. */
export function scatter(level: Level, ids: string[], random: Random): Board | undefined {
  let index = new BoardIndex(level,{ items: {}, openings: {} },furniture)
  const pieces = ids.map(id => ({ id, def: furniture[level.tray.find(item => instanceId(item) === id)!.furniture] }))
    .sort((a,b) => b.def.cells.length*b.def.cells[0].length-a.def.cells.length*a.def.cells[0].length)
  for (const { id, def } of pieces) {
    const rooms = home(def,level)
    let placed = false
    for (let i = 0; i < 900 && !placed; i++) {
      const pose: Pose = { x: random(level.grid.cols), y: random(level.grid.rows), r: random(4) as Pose['r'] }
      if (index.placement(id,def,pose) || i < 500 && !rooms.includes(index.room([pose.x,pose.y]) ?? '')) continue
      index = new BoardIndex(level,{ items: { ...index.board.items, [id]: pose }, openings: {} },furniture)
      placed = true
    }
    if (!placed) return
  }
  return index.board
}
/** What walking through the home costs: rooms cut off and pieces nobody can get to. */
export function blockage(board: BoardIndex) {
  const cutOff = board.level.rooms.filter(room => ![...board.reachable].some(cell => board.rooms.get(cell) === room.id)).length
  return cutOff*6+board.items.filter(item => !board.accessible(item)).length*4
}
export const failing = (board: BoardIndex) => {
  const results = evaluate(board,rules)
  return board.level.rules.filter(id => !results[id].pass)
}
/**
 * The fewest pieces and openings a player has to touch, up to `most`. One move is tried in every possible way, so
 * a level that one move solves is always found. Longer answers are searched from the `width` most promising layouts only.
 * At 8 a check takes seconds and misses some; at `thorough` it can take two minutes.
 */
export const thorough = 160
export function fewestMoves(level: Level, most: number, width = 8) {
  type Node = { board: Board; touched: string[]; wrong: number }
  const cells = level.rooms.flatMap(room => regionCells(room.cells)), turns = [0,1,2,3] as const
  let nodes: Node[] = [{ board: new Session(level,furniture,rules).save.board, touched: [], wrong: 0 }]
  // The rule that turned down the last layout is likely to turn down the next, so it is asked first.
  const order = [...level.rules]
  const refused = (index: BoardIndex) => {
    const at = order.findIndex(id => !evaluateCheck(index,rules[id].check).pass)
    if (at > 0) order.unshift(...order.splice(at,1))
    return at >= 0
  }
  for (let count = 1; count <= most; count++) {
    const next: Node[] = []
    for (const { board, touched } of nodes) {
      const session = new Session(level,furniture,rules,{ board, memos: [], cleared: false })
      const add = (id: string, board: Board) => {
        const index = new BoardIndex(level,board,furniture)
        if (count === most && refused(index)) return false
        const result = submit(index,evaluate(index,rules))
        if (result.pass) return true
        next.push({ board, touched: [...touched,id], wrong: failing(index).length+result.missing.length+blockage(index) })
      }
      for (const item of level.tray) {
        const id = instanceId(item), def = furniture[item.furniture]
        if (touched.includes(id)) continue
        const { [id]: _, ...items } = board.items, own = level.tray.filter(other => item.choice && other.choice === item.choice).map(instanceId)
        const others = Object.fromEntries(Object.entries(items).filter(([other]) => !own.includes(other)))
        for (const [x,y] of cells) for (const r of turns)
          if (!session.index.placement(id,def,{ x, y, r }) && add(id,{ ...board, items: { ...others, [id]: { x, y, r } } })) return count
        if (item.optional && board.items[id] && add(id,{ ...board, items })) return count
      }
      for (const opening of session.index.apertures.filter(value => value.movable && !touched.includes(value.id))) for (const cell of cells) {
        const moved = same(cell,[opening.x,opening.y]) ? undefined : session.openingCandidate(opening,cell)
        if (moved && add(opening.id,moved)) return count
      }
    }
    const kinds = new Map<string,number>()
    // Only a few layouts per set of pieces, so that one lucky piece does not crowd out the rest.
    nodes = next.sort((a,b) => a.wrong-b.wrong).filter(({ touched }) => {
      const kind = [...touched].sort().join(), seen = kinds.get(kind) ?? 0
      kinds.set(kind,seen+1)
      return seen < Math.max(3,width/8)
    }).slice(0,width)
  }
}
/** Rules with something on the plan, in the tray or in the walls to judge. */
export function judged(level: Level, board: BoardIndex) {
  const results = evaluate(board,rules), pending = new Set(tips(board,rules,results).filter(tip => tip.status === 'pending').map(tip => tip.rule))
  return level.rules.filter(id => pending.has(id) || results[id].pass !== undefined)
}
export type { Rule }
