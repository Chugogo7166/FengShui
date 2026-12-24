import type { Level, Pose } from '../../src/data/schemas'
import { campaigns, furniture, levels, rules } from '../../src/data/loader'
import { solutionBoard, verifyLevel } from '../../src/data/validation'
import { BoardIndex, initialBoard, instanceId, type Board } from '../../src/engine/board'
import { evaluate, submit, tips } from '../../src/engine/checks'
import { regionCells } from '../../src/engine/geometry'
import { Session } from '../../src/state/session'
import { chapters } from './commissions'
import { arrange, astray, blockage, failing, lost, oddness, randomizer } from './furnish'

/** Answers the level questions of docs/design/18-lens-checklist.md. Exits with an error when one fails. */
const part = process.argv.find(arg => /^\d+\/\d+$/.test(arg))?.split('/').map(Number) ?? [1,1]
const plan = chapters.flat(), ids = campaigns.categories.find(category => category.id === 'home')!.levels
const problems: string[] = []
const layout = (level: Level) => JSON.stringify([level.rooms.map(room => room.cells),level.entry,level.windows.map(({ x, y, side }) => [x,y,side])])
const poses = (board: Board) => JSON.stringify([Object.entries(board.items).sort(),Object.entries(board.openings).sort()])
/** The one piece or opening that solves a level when it alone is moved, if there is one. */
function singleMove(level: Level) {
  const session = new Session(level,furniture,rules), { board } = session.save, cells = level.rooms.flatMap(room => regionCells(room.cells))
  const solves = (next: Board) => { const index = new BoardIndex(level,next,furniture); return submit(index,evaluate(index,rules)).pass }
  const turns = [0,1,2,3] as const
  for (const item of level.tray) {
    const id = instanceId(item), def = furniture[item.furniture]
    const poses: Pose[] = cells.flatMap(([x,y]) => turns.map(r => ({ x, y, r })))
    if (poses.some(pose => !session.index.placement(id,def,pose) && solves({ ...board, items: { ...board.items, [id]: pose } }))) return id
  }
  return session.index.apertures.find(opening => cells.some(cell => {
    const next = session.openingCandidate(opening,cell)
    return next && solves(next)
  }))?.id
}
const seen = new Map<string,string>()
let before = ''
for (const [i,id] of ids.entries()) {
  const level = levels[id], commission = plan[i]
  if (!level) { problems.push(id+' is missing'); continue }
  const opening = layout(level)+JSON.stringify(level.tray)
  if (seen.has(opening)) problems.push('L5 '+id+' repeats '+seen.get(opening))
  if (before === layout(level)) problems.push('L5 '+id+' has the same home as the level before')
  seen.set(opening,id); before = layout(level)
  if (i%part[1] !== part[0]-1) continue
  const start = new BoardIndex(level,initialBoard(level),furniture)
  const results = evaluate(start,rules), blamed = new Set(Object.values(results).flatMap(result => result.culprits))
  const bad = tips(start,rules,results).filter(tip => tip.status === 'bad').map(tip => tip.rule)
  const fresh = level.rules.slice(0,commission.fresh), silent = commission.about.filter(rule => !bad.includes(rule))
  if (!commission.about.length) problems.push('L9 '+id+' has a letter about no rule')
  if (silent.length) problems.push('L9 '+id+' complains of what is fine: '+silent)
  if (!bad.length || fresh.some(rule => !bad.includes(rule))) problems.push('L1 '+id+' starts without its lesson broken: '+fresh.filter(rule => !bad.includes(rule)))
  for (const error of verifyLevel(level,furniture,rules)) problems.push('L2 '+id+' '+error)
  const misplaced = [...lost(start,blamed),...astray(new BoardIndex(level,solutionBoard(level),furniture))]
  if (misplaced.length) problems.push('L8 '+id+' has pieces in the wrong room: '+misplaced)
  if (fresh.length > 2) problems.push('L3 '+id+' teaches '+fresh.length+' rules')
  const single = singleMove(level)
  if (single) problems.push('L7 '+id+' is solved by moving nothing but '+single)
  // A quick search for another answer that stays near the opening, starting with everything on the plan.
  const solution = solutionBoard(level), random = randomizer(i+7)
  const placed = { ...initialBoard(level), items: { ...solution.items, ...initialBoard(level).items } }
  for (const item of level.tray) if (item.choice && !solution.items[item.instance ?? item.furniture]) delete placed.items[item.instance ?? item.furniture]
  const moves = (board: BoardIndex) => Object.entries(board.board.items).filter(([name,pose]) => JSON.stringify(placed.items[name]) !== JSON.stringify(pose)).length+Object.keys(board.board.openings).length
  const legal = new BoardIndex(level,placed,furniture)
  const from = legal.items.every(item => !legal.placement(item.id,item.def,item.pose)) ? placed : solution
  const other = arrange(level,from,{ steps: 3500, heat: 5, openings: true, random, target: board => (failing(board).length+blockage(board))*9+moves(board)*.5+.01 })
  const differs = (found: typeof other) => !failing(found.index).length && !blockage(found.index) && poses(found.board) !== poses(solution)
  // The search above stays near the opening. When it ends at the reference answer, a longer one walks away from that answer.
  const away = (board: BoardIndex) => Object.entries(board.board.items).filter(([name,pose]) => JSON.stringify(solution.items[name]) === JSON.stringify(pose)).length
  if (!differs(other) && ![1,2,3,4].some(() => differs(arrange(level,solution,{ steps: 12000, heat: 7, openings: true, random, target: board => (failing(board).length+blockage(board))*9+away(board)*.6+.01 })))) problems.push('L6 '+id+' has no second answer that a search can find')
  console.log([id,commission.title,'pieces '+level.tray.length,'rules '+level.rules.length,'broken '+bad.length,'odd '+oddness(start).toFixed(1)+' > '+oddness(new BoardIndex(level,solution,furniture)).toFixed(1)].join('\t'))
}
const taught = plan.flatMap(commission => commission.rules.split(' ').slice(0,commission.fresh))
for (const rule of Object.keys(rules)) if (!taught.includes(rule) && !levels['home-002'].rules.includes(rule)) problems.push('L3 '+rule+' is never taught')
const known = new Set<string>()
for (const [i,commission] of plan.entries()) {
  const names = commission.rules.split(' ')
  const early = names.slice(commission.fresh).filter(rule => !known.has(rule))
  if (early.length && i !== 1) problems.push('L3 '+ids[i]+' reviews what was not taught: '+early)
  names.forEach(rule => known.add(rule))
}
const pictures = new Set<string>(), news: (Set<string> | undefined)[] = []
for (const [i,id] of ids.entries()) {
  const chapter = Math.floor(i/10), level = levels[id]
  for (const item of level?.tray ?? []) if (!pictures.has(item.furniture)) { pictures.add(item.furniture); (news[chapter] ??= new Set()).add(item.furniture) }
}
for (const [i,items] of news.entries()) if (!items?.size && i < 9) problems.push('L12 chapter '+(i+1)+' shows no new furniture')
console.log('\n'+problems.join('\n')+'\n'+problems.length+' problems')
if (problems.length) process.exitCode = 1
