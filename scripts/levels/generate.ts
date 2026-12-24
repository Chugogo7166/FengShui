import { mkdir, writeFile } from 'node:fs/promises'
import type { Direction, Level, Point, Pose } from '../../src/data/schemas'
import { furniture, rules } from '../../src/data/loader'
import { levelSchema } from '../../src/data/schemas'
import { solutionBoard, verifyLevel } from '../../src/data/validation'
import { BoardIndex, initialBoard, instanceId, type Board } from '../../src/engine/board'
import { evaluate, submit, tips } from '../../src/engine/checks'
import { opposite, pointKey, rect, same, sides, step } from '../../src/engine/geometry'
import { chapters, samples, type Commission } from './commissions'
import { beamed, corners, pieces, swaps } from './furniture'
import { arrange, astray, blockage, failing, oddness, randomizer, scatter, type Random } from './furnish'
import { flip, plans, shell } from '../../src/data/plans'

const sampling = process.argv.includes('samples'), all = sampling ? samples : chapters.flat()
export const levelId = (n: number) => (sampling ? 'sample-' : 'home-')+String(n).padStart(3,'0')
/** Kept by hand: level 1 matches its letter word for word, and level 2 is drawn in the design. */
const drawn = new Set(sampling ? [] : [1,2])

/** A corner that juts from a wall into open floor, away from the openings. */
function jut(level: Level, room: string, random: Random) {
  const board = new BoardIndex(level,{ items: {}, openings: {} },furniture)
  const turned: Record<Direction,Pose['r']> = { S: 0, W: 1, N: 2, E: 3 }
  const spots = rect(0,0,level.grid.cols,level.grid.rows).flatMap(cell => sides.flatMap(side => {
    const free = (point: Point) => board.room(point) === room && !board.clearance.has(pointKey(point)) && !board.beams.has(pointKey(point))
    const ahead = [1,2,3].map(n => Array.from({ length: n }).reduce<Point>(point => step(point,side),cell))
    if (!free(cell) || !board.solid([...cell,opposite(side)]) || !ahead.every(free)) return []
    if (sides.some(other => board.openings.has((['N','S'].includes(other) ? 'h' : 'v')+cell.join(',')))) return []
    return [{ furniture: 'corner_post', x: cell[0], y: cell[1], r: turned[side] }]
  }))
  return spots[random(spots.length)]
}
function drawLevel(n: number, commission: Commission, random: Random): Level {
  const names = commission.rules.split(' ')
  const plan = flip(plans[commission.plan],Boolean(commission.flip?.includes('x')),Boolean(commission.flip?.includes('y')))
  const home = shell(plan,names.flatMap(rule => beamed[rule] ?? []))
  const space = Object.fromEntries(home.rooms.map(room => [room.id,room.cells.join('').split('X').length-1]))
  const choices = names.filter(rule => swaps[rule])
  const level: Level = {
    id: levelId(n), version: 1, title: 'level.'+levelId(n)+'.title', brief: { client: 'level.'+levelId(n)+'.client', text: 'level.'+levelId(n)+'.brief' },
    drawingNo: 'A-'+String(n).padStart(2,'0'), floor: '1F', north: 'up', wealthSpot: 'auto', ...home,
    fixed: [], tray: [...pieces(commission,space),...choices.flatMap(rule => swaps[rule].map(name => ({ furniture: name, choice: rule })))],
    rules: names, requireAccess: true,
  }
  const corner = names.find(rule => corners.includes(rule))
  if (corner) {
    const spot = jut(level,names.includes('kit-06a') && space.kitchen ? 'kitchen' : 'living',random)
    if (spot) level.fixed.push(spot)
  }
  return level
}
/** Whether a single change is enough to pass. */
export function oneMove(level: Level, start: Board) {
  const index = new BoardIndex(level,start,furniture), passes = (board: Board) => {
    const next = new BoardIndex(level,board,furniture)
    return submit(next,evaluate(next,rules)).pass
  }
  for (const item of level.tray) {
    const id = instanceId(item), def = furniture[item.furniture]
    const { [id]: _, ...rest } = start.items
    const others = Object.fromEntries(Object.entries(rest).filter(([other]) => !item.choice || level.tray.find(piece => instanceId(piece) === other)?.choice !== item.choice))
    const bare = new BoardIndex(level,{ ...start, items: others },furniture)
    for (const [x,y] of rect(0,0,level.grid.cols,level.grid.rows)) for (const r of [0,1,2,3] as const)
      if (!bare.placement(id,def,{ x, y, r }) && passes({ ...start, items: { ...others, [id]: { x, y, r } } })) return true
  }
  for (const a of index.apertures.filter(value => value.movable)) for (const [x,y] of rect(0,0,level.grid.cols,level.grid.rows))
    if (('NS'.includes(a.side) ? y === a.y : x === a.x) && !same([x,y],[a.x,a.y]) && passes({ ...start, openings: { ...start.openings, [a.id]: [x,y] } })) return true
  return false
}
function attempt(n: number, commission: Commission, seed: number) {
  const random = randomizer(seed), level = drawLevel(n,commission,random)
  const good = level.tray.filter(item => !item.choice || swaps[item.choice].at(-1) === item.furniture).map(instanceId)
  const scattered = scatter(level,good,random)
  if (!scattered) return { why: 'no room' }
  const solved = arrange(level,scattered,{ steps: 7000, heat: 7, openings: true, random, target: board => oddness(board)+blockage(board)+failing(board).length*5 })
  const wrong = failing(solved.index)
  if (wrong.length || blockage(solved.index)) return { why: 'unsolved '+wrong.join(' ') }
  if (astray(solved.index).length) return { why: 'astray '+astray(solved.index) }

  // The rules to break: the ones the letter complains of, then others picked at random.
  const { about } = commission, others = level.rules.filter(rule => !about.includes(rule))
  while (others.length > Math.max(commission.faults-about.length,0)) others.splice(random(others.length),1)
  const broken = [...about,...others]
  const swapped = Object.fromEntries(Object.entries(solved.board.items).map(([id,pose]) => {
    const choice = level.tray.find(item => instanceId(item) === id)?.choice
    return [choice && broken.includes(choice) ? swaps[choice][random(swaps[choice].length-1)] : id,pose]
  }))
  const calm = { ...solved.board, items: swapped }, kept = (board: BoardIndex) => Object.entries(calm.items).filter(([id,pose]) => {
    const now = board.board.items[id]
    return !now || now.x !== pose.x || now.y !== pose.y || now.r !== pose.r
  }).length
  const messy = arrange(level,calm,{ steps: 7000, heat: 7, openings: true, random, target: board => {
    const results = evaluate(board,rules), bad = level.rules.filter(rule => !results[rule].pass)
    // What the letter complains of should be broken plainly, not by one tile.
    const plain = about.reduce((sum,rule) => sum+Math.max(0,4-results[rule].cells.length),0)
    return plain*.5+broken.filter(rule => !bad.includes(rule)).length*9+bad.filter(rule => !broken.includes(rule)).length*5+blockage(board)*3
      +oddness(board)*1.1+Math.max(0,kept(board)-broken.length-1)*1.2
  } })
  const start: Board = { openings: messy.board.openings, items: { ...messy.board.items } }
  const culprits = new Set(Object.values(evaluate(messy.index,rules)).flatMap(result => result.culprits))
  const spare = Object.keys(start.items).filter(id => !culprits.has(id) && !level.tray.find(item => instanceId(item) === id)?.choice && !['stove','sink','toilet','bed_single','bed_double','desk'].includes(id))
    .sort((a,b) => furniture[a.replace(/-\d+$/,'')].cells.join('').length-furniture[b.replace(/-\d+$/,'')].cells.join('').length)
  for (let i = 0; i < commission.loose!; i++) {
    const id = spare.splice(random(Math.min(4,spare.length)),1)[0]
    if (id) delete start.items[id]
  }
  // The messy state becomes the level as drawn; the solution is told relative to it.
  const move = <T extends { id: string; x: number; y: number }>(a: T): T => {
    const at = start.openings[a.id]
    return at ? { ...a, x: at[0], y: at[1] } : a
  }
  const openings = Object.fromEntries([...level.doors,...level.windows].flatMap(a => {
    const from = start.openings[a.id] ?? [a.x,a.y], to = solved.board.openings[a.id] ?? [a.x,a.y]
    return same(from,to) ? [] : [[a.id,to]]
  }))
  const finished: Level = { ...level, doors: level.doors.map(move), windows: level.windows.map(move),
    tray: level.tray.map(item => ({ ...item, ...start.items[instanceId(item)] ? { start: start.items[instanceId(item)] } : {} })),
    solution: { items: Object.entries(solved.board.items).map(([id,pose]) => ({ furniture: id, x: pose.x, y: pose.y, r: pose.r })), ...Object.keys(openings).length ? { openings } : {} } }
  const errors = verifyLevel(finished,furniture,rules)
  if (errors.length) return { why: errors.join('; ') }
  const opening = new BoardIndex(finished,initialBoard(finished),furniture), results = evaluate(opening,rules)
  const bad = tips(opening,rules,results).filter(tip => tip.status === 'bad').map(tip => tip.rule)
  const lesson = about.filter(rule => !bad.includes(rule))
  if (lesson.length) return { why: 'not broken '+lesson.join(' ') }
  const blamed = new Set(bad.flatMap(rule => results[rule].culprits)), lost = astray(opening).filter(id => !blamed.has(id))
  if (lost.length) return { why: 'astray start '+lost }
  if (blockage(opening)) return { why: 'blocked start' }
  const easy = n > 3 && broken.length > 1 && oneMove(finished,initialBoard(finished))
  const score = oddness(solved.index)+oddness(opening)*.7+Math.abs(bad.length-broken.length)*4+(easy ? 12 : 0)
  return { level: finished, score, bad, easy, odd: [oddness(solved.index),oddness(opening)] }
}
const tidy = (value: unknown) => {
  let text = JSON.stringify(value,null,2), before = ''
  while (before !== text) {
    before = text
    text = text.replace(/([[{])\n\s+([^[\]{}]{1,110}?)\n\s*([\]}])/g,(_,open: string,body: string,close: string) => open+body.replace(/\s*\n\s*/g,' ')+close)
  }
  return text+'\n'
}

const [from = 1,to = all.length] = (process.argv.find(arg => /^\d+-\d+$/.test(arg)) ?? '').split('-').filter(Boolean).map(Number)
const budget = Number(process.argv.find(arg => arg.startsWith('seconds='))?.slice(8) ?? 25)*1000
const folder = sampling ? 'data/community/' : 'data/levels/home/'
await mkdir(folder,{ recursive: true })
for (let n = from; n <= to; n++) {
  if (drawn.has(n)) continue
  const commission = all[n-1], reasons = new Map<string,number>()
  let best: Extract<ReturnType<typeof attempt>,{ level: Level }> | undefined, tries = 0, found = 0
  for (const began = Date.now(); Date.now()-began < budget || !best && Date.now()-began < budget*4;) {
    const result = attempt(n,commission,n*1000+tries++)
    if ('why' in result) { reasons.set(result.why!,(reasons.get(result.why!) ?? 0)+1); continue }
    found++
    if (!best || result.score < best.score) best = result
  }
  if (!best) { console.log(levelId(n)+' FAILED '+commission.title+' '+tries+' tries '+JSON.stringify([...reasons].sort((a,b) => b[1]-a[1]).slice(0,4))); continue }
  const level = levelSchema.parse(best.level)
  await writeFile(folder+levelId(n)+'.json',tidy(sampling ? { id: level.id, title: level.title, author: 'community.staff', description: '', level } : level))
  console.log(levelId(n)+' '+commission.title+' '+found+'/'+tries+' score '+best.score.toFixed(1)+' odd '+best.odd.map(value => value.toFixed(1))+' bad '+best.bad.length+'/'+best.level.rules.length+(best.easy ? ' EASY' : ''))
}
void solutionBoard
