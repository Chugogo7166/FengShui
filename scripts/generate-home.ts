import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { furniture, levels, rules } from '../src/data/loader'
import { levelSchema, type Level, type Opening, type Point, type Pose, type Region } from '../src/data/schemas'
import { solutionBoard, verifyLevel } from '../src/data/validation'
import { BoardIndex, instanceId, type Board } from '../src/engine/board'
import { evaluate } from '../src/engine/checks'
import { openingEdges, pointKey, rect, regionCells, transform, turn } from '../src/engine/geometry'

const chapters=[
  ['鄰里初訪','First Visits'],['窗與門','Doors and Windows'],['日常動線','Everyday Routes'],
  ['窗邊採光','Window Light'],['桌與座向','Desks and Seats'],['房間分界','Room Boundaries'],
  ['客餐兼顧','Living and Dining'],['安床與灶位','Bed and Stove'],['全宅查驗','Whole Home Review'],
]
const sequence=[
  [3,4,5,6,7,8,9,10,1,2],[4,6,7,4,5,6,8,10,1,2],[7,9,8,5,7,3,8,10,1,2],
  [6,4,6,5,8,6,9,10,1,2],[7,3,5,7,6,8,7,10,1,2],[7,5,8,7,10,6,7,10,2,2],
  [9,7,8,9,8,10,7,9,2,2],[8,7,2,8,10,2,7,10,2,2],[2,7,10,2,10,8,2,10,2,2],
]
const compactRules=['window_block','center','shoe_entry','draft','bed_noise','door_door','kitchen_bath']
const rows:string[]=[]
const ids:string[]=[]
const key=(n:number)=>'home-'+String(n).padStart(3,'0')
function randomizer(seed:number) {
  return (max:number)=>{
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    return Math.floor((seed/4294967296)*max)
  }
}
function rotateLevel(base:Level,r:Pose['r']):Level {
  const {cols,rows}=base.grid
  const pivot:Pose={x:0,y:0,r}
  const point=(cell:Point):Point=>transform(cell,pivot,cols,rows)
  const next=structuredClone(base)
  next.grid={cols:r%2?rows:cols,rows:r%2?cols:rows}
  const region=(value:Region):Region=>{
    const keys=new Set(regionCells(value).map(cell=>pointKey(point(cell))))
    if(!keys.size)return []
    return Array.from({length:next.grid.rows},(_,y)=>Array.from({length:next.grid.cols},(_,x)=>keys.has(pointKey([x,y]))?'X':'.').join(''))
  }
  const min=(cells:Point[]):Point=>[Math.min(...cells.map(cell=>cell[0])),Math.min(...cells.map(cell=>cell[1]))]
  const aperture=<T extends Opening>(a:T):T=>{
    const [x,y]=min(openingEdges(a).map(([x,y])=>point([x,y])))
    return {...a,x,y,side:turn(a.side,r)}
  }
  const pose=(value:Pose,defId:string):Pose=>{
    const def=furniture[defId],w=def.cells[0].length,h=def.cells.length
    const [x,y]=min(rect(value.x,value.y,value.r%2?h:w,value.r%2?w:h).map(point))
    return {x,y,r:((value.r+r)%4) as Pose['r']}
  }
  next.rooms=next.rooms.map(({labelAt:_,...room})=>({...room,cells:region(room.cells)}))
  next.blocked=region(next.blocked)
  next.entry=aperture(next.entry)
  next.doors=next.doors.map(aperture)
  next.windows=next.windows.map(aperture)
  next.beams=next.beams.map(b=>{
    const [x,y]=min(rect(b.x,b.y,b.w,b.h).map(point))
    return {x,y,w:r%2?b.h:b.w,h:r%2?b.w:b.h}
  })
  next.fixed=next.fixed.map(item=>({...item,...pose(item,item.furniture)}))
  next.tray=next.tray.map(item=>({...item,start:item.start?pose(item.start,item.furniture):undefined}))
  if(next.wealthSpot!=='auto')next.wealthSpot=point(next.wealthSpot)
  if(next.solution)next.solution={
    items:next.solution.items.map(item=>({...item,...pose(item,base.tray.find(i=>instanceId(i)===item.furniture)!.furniture)})),
    openings:Object.fromEntries(Object.entries(next.solution.openings??{}).map(([id,[x,y]])=>{
      const original=[...base.doors,...base.windows].find(a=>a.id===id)!
      const moved=aperture({...original,x,y})
      return [id,[moved.x,moved.y]]
    })),
  }
  return next
}
function variation(base:Level,n:number,chapter:number){
  const roll=randomizer(n*631+chapter*13499)
  const rotated=rotateLevel(base,roll(4) as Pose['r'])
  const level:Level={...rotated,id:key(n),title:'level.'+key(n)+'.title',coins:undefined,drawingNo:'A-'+String(n).padStart(2,'0')}
  const solved=solutionBoard(level)
  const solvedIndex=new BoardIndex(level,solved,furniture)
  const tags=new Set(solvedIndex.items.flatMap(i=>i.def.tags))
  for(const candidate of compactRules){
    if(chapter<3||level.rules.includes(candidate)||level.rules.length>=9)continue
    if(candidate==='window_block'&&(!level.windows.length||!solvedIndex.items.some(i=>i.def.tall)))continue
    if(candidate==='center'&&!tags.has('large'))continue
    if(candidate==='shoe_entry'&&!tags.has('shoe'))continue
    if(candidate==='draft'&&!level.windows.length)continue
    if(candidate==='bed_noise'&&(!tags.has('bed')||(!tags.has('tv')&&!tags.has('fire'))))continue
    if(candidate==='door_door'&&!level.doors.length)continue
    if(candidate==='kitchen_bath'&&(!tags.has('fire')||!tags.has('toilet')))continue
    const check=rules[candidate]
    if(roll(4)>chapter/3)continue
    const prototype={...level,rules:[...level.rules,candidate]}
    if(!evaluate(new BoardIndex(prototype,solved,furniture),rules)[candidate].pass)continue
    level.rules=prototype.rules
    level.checkpoints.push({id:candidate,label:check.bad.name,rules:[candidate]})
  }
  let best:Level['tray']=level.tray
  let bestScore=-1
  for(let option=0;option<16;option++){
    const tray=structuredClone(rotated.tray)
    const items:Board['items']=Object.fromEntries(tray.flatMap(item=>item.start?[[instanceId(item),item.start]]:[]))
    const count=Math.min(tray.length,2+Math.floor(chapter/2)+roll(3))
    const selected=new Set<number>()
    while(selected.size<count)selected.add(roll(tray.length))
    for(const i of selected){
      const item=tray[i],id=instanceId(item),def=furniture[item.furniture]
      delete items[id];delete item.start
      if(roll(chapter+6)<2)continue
      const index=new BoardIndex(level,{items,openings:{}},furniture)
      for(let tryN=0;tryN<40;tryN++){
        const candidate:Pose={x:roll(level.grid.cols),y:roll(level.grid.rows),r:roll(4) as Pose['r']}
        if(!index.placement(id,def,candidate)){
          item.start=candidate;items[id]=candidate;break
        }
      }
    }
    const proposed={...level,tray}
    const evaluated=evaluate(new BoardIndex(proposed,{items,openings:{}},furniture),rules)
    const bad=Object.values(evaluated).filter(result=>!result.pass).length
    const changed=tray.filter(item=>JSON.stringify(item.start)!==JSON.stringify(rotated.tray.find(i=>instanceId(i)===instanceId(item))?.start)).length
    const missing=tray.filter(item=>!item.start).length
    const score=bad*12+changed+Math.min(missing,2)
    if(score>bestScore){best=tray;bestScore=score}
  }
  level.tray=best
  const errors=verifyLevel(levelSchema.parse(level),furniture,rules)
  if(errors.length)throw new Error(level.id+': '+errors.join('; '))
  return level
}
await mkdir('data/levels/home',{recursive:true})
for(let n=11;n<=100;n++){
  const chapter=Math.floor((n-11)/10),part=(n-11)%10
  const base=levels[key(sequence[chapter][part])]
  const result=variation(base,n,chapter)
  const [zh,en]=chapters[chapter]
  rows.push([result.title,'居家關卡',zh+'・'+String(part+1).padStart(2,'0'),'',en+' '+String(part+1).padStart(2,'0')].join('\t'))
  ids.push(result.id)
  await writeFile('data/levels/home/'+result.id+'.json',JSON.stringify(result,null,2)+'\n')
}
const file='data/campaigns.json'
const campaign=JSON.parse((await readFile(file,'utf8')).replace(/^\uFEFF/,''))
campaign.categories.find((v:{id:string})=>v.id==='home').levels=[...Array.from({length:10},(_,i)=>key(i+1)),...ids]
await writeFile(file,JSON.stringify(campaign,null,2)+'\n')
const head=['key','位置與字數上限','zh-Hant','zh-Hans','en'].join('\t')
await writeFile('data/source/generated-home.tsv',[head,...rows].join('\n')+'\n')
console.log('Generated and checked '+ids.length+' home levels')
