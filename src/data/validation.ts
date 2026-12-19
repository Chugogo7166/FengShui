import { z } from 'zod'
import type { Level, Rule } from './schemas'
import { levelSchema } from './schemas'
import { BoardIndex, initialBoard, instanceId, type Board, type Catalog } from '../engine/board'
import { evaluate, submit } from '../engine/checks'
import { pointKey, regionCells } from '../engine/geometry'

export function solutionBoard(level:Level):Board {
  return {
    items:Object.fromEntries((level.solution?.items??[]).map(item=>[item.furniture,{x:item.x,y:item.y,r:item.r}])),
    openings:level.solution?.openings??{},
  }
}
export function verifyLevel(level:Level,catalog:Catalog,rules:Record<string,Rule>,checkSolution=true) {
  const errors:string[]=[]
  const ids=level.tray.map(instanceId)
  const definitions=[...level.tray.map(i=>i.furniture),...level.fixed.map(i=>i.furniture)]
  const allIds=[...ids,...level.fixed.map(i=>i.furniture)]
  const openings=[...level.doors,...level.windows]
  if(new Set(allIds).size!==allIds.length)errors.push('Duplicate furniture instance')
  if(new Set(openings.map(a=>a.id)).size!==openings.length||openings.some(a=>a.id==='entry'))errors.push('Duplicate opening id')
  if(definitions.some(id=>!Object.hasOwn(catalog,id)))errors.push('Unknown furniture')
  if(new Set(level.rules).size!==level.rules.length||level.rules.some(id=>!Object.hasOwn(rules,id)))errors.push('Duplicate or unknown rule')
  if(new Set(level.rooms.map(r=>r.id)).size!==level.rooms.length)errors.push('Duplicate room id')
  if(new Set(level.checkpoints.map(cp=>cp.id)).size!==level.checkpoints.length)errors.push('Duplicate checkpoint id')
  if(level.checkpoints.some(cp=>cp.rules.some(id=>!level.rules.includes(id))||(cp.focus&&!allIds.includes(cp.focus))))errors.push('Invalid checkpoint')
  if(level.rules.some(id=>!level.checkpoints.some(cp=>cp.rules.includes(id))))errors.push('Rule missing a checkpoint')
  const initial=new BoardIndex(level,initialBoard(level),catalog)
  const roomCells=level.rooms.flatMap(r=>[...new Map(regionCells(r.cells).map(cell=>[pointKey(cell),cell])).values()])
  if(new Set(roomCells.map(pointKey)).size!==roomCells.length||roomCells.some(cell=>!initial.inBounds(cell))||
    regionCells(level.blocked).some(cell=>!initial.inBounds(cell)||initial.rooms.has(pointKey(cell))))errors.push('Overlapping or out of bounds room')
  if(!level.rooms.length||level.beams.some(b=>!initial.inBounds([b.x+b.w-1,b.y+b.h-1])))errors.push('Invalid layout')
  if(initial.apertures.some(a=>!initial.openingValid(a)))errors.push('Invalid opening')
  for(const item of initial.items){
    const issue=initial.placement(item.id,item.def,item.pose)
    if(issue)errors.push('Invalid start: '+item.id+' ('+issue+')')
  }
  if(!checkSolution||errors.length)return errors
  if(!level.solution)return [...errors,'Missing reference solution']
  if(level.solution.items.some(i=>!ids.includes(i.furniture))||new Set(level.solution.items.map(i=>i.furniture)).size!==level.solution.items.length)errors.push('Invalid solution furniture')
  for(const [id,[x,y]] of Object.entries(level.solution.openings??{})){
    const a=openings.find(a=>a.id===id)
    if(!a?.movable||('NS'.includes(a.side)?y!==a.y:x!==a.x))errors.push('Invalid solution opening '+id)
  }
  const board=new BoardIndex(level,solutionBoard(level),catalog)
  const checks=evaluate(board,rules)
  const result=submit(board,checks)
  if(!result.pass)errors.push('Reference solution did not pass: '+JSON.stringify({
    rules:Object.keys(checks).filter(id=>!checks[id].pass),legal:result.legal,
    placement:board.items.map(item=>[item.id,board.placement(item.id,item.def,item.pose)]).filter(([,why])=>why),
    access:result.inaccessible.map(item=>item.id),connectsRooms:result.connectsRooms,missing:result.missing.map(instanceId),
  }))
  return errors
}
export function migrateLevel(raw:unknown):Level {
  const legacy=z.object({ version:z.union([z.literal(0),z.literal(1)]).optional(),solution:z.unknown().optional() }).passthrough().parse(raw)
  const next={...legacy,version:1,solution:Array.isArray(legacy.solution)?{items:legacy.solution}:legacy.solution}
  return levelSchema.parse(next)
}
