import type { Opening, Point, Rule } from '../../data/schemas'
import { furniture } from '../../data/loader'
import { spriteUrl } from '../../board/sprites'
import type { BoardIndex } from '../../engine/board'
import { inZone, primitives } from '../../engine/checks'
import { exampleBoard } from '../../engine/example'
import { opposite, pointKey, rect } from '../../engine/geometry'
import { t } from '../../i18n'

type Line=[number,number,number,number]
const ns='http://www.w3.org/2000/svg'
function shape(tag:string,attributes:Record<string,string|number>,...content:(Node|string)[]) {
  const node=document.createElementNS(ns,tag)
  for(const [name,value] of Object.entries(attributes))node.setAttribute(name,String(value))
  node.append(...content)
  return node
}
const U=40
const units=(line:Line)=>line.map(value=>value*U)
function stroke(line:Line,className:string,bow=0) {
  const [a,b,c,d]=units(line),length=Math.hypot(c-a,d-b)||1
  // A slight bow keeps ruled lines looking drawn by hand.
  return shape('path',{class:className,d:`M${a} ${b}Q${(a+c)/2+(d-b)/length*bow} ${(b+d)/2-(c-a)/length*bow} ${c} ${d}`})
}
/** Where an opening or a wall runs along the edge of its tiles. */
const along=({x,y,side,len}:Opening):Line=>side==='N'?[x,y,x+len,y]:side==='S'?[x,y+1,x+len,y+1]:side==='W'?[x,y,x,y+len]:[x+1,y,x+1,y+len]
function door(opening:Opening&{swing?:'in'|'out'}) {
  const [a,b,c,d]=units(along(opening)),reach=Math.hypot(c-a,d-b)
  const [dx,dy]={N:[0,-1],S:[0,1],E:[1,0],W:[-1,0]}[opening.swing==='out'?opening.side:opposite(opening.side)]
  const [ex,ey]=[c+dx*reach,d+dy*reach]
  const sweep=(a-c)*dy-(b-d)*dx>0?1:0
  return [shape('path',{class:'gap',d:`M${a} ${b}L${c} ${d}`}),
    shape('path',{class:'swing',d:`M${c} ${d}L${a} ${b}A${reach} ${reach} 0 0 ${sweep} ${ex} ${ey}Z`}),
    shape('path',{class:'leaf',d:`M${c} ${d}L${ex} ${ey}`})]
}
function walls(board:BoardIndex,around:boolean) {
  const {cols,rows}=board.level.grid
  const lines:Line[]=around?[[0,0,cols,0],[0,0,0,rows],[cols,0,cols,rows],[0,rows,cols,rows]]:[[0,0,cols,0]]
  for(const [x,y] of rect(0,0,cols,rows)){
    if(x+1<cols&&board.boundary([x,y,'E']))lines.push([x+1,y,x+1,y+1])
    if(y+1<rows&&board.boundary([x,y,'S']))lines.push([x,y+1,x+1,y+1])
  }
  return lines
}
/** The line of sight that breaks the rule: the first straight run of marked tiles. */
function sightline(cells:Point[]):Line|undefined {
  const [first,second]=cells
  if(!second)return
  const [dx,dy]=[second[0]-first[0],second[1]-first[1]]
  if(Math.abs(dx)+Math.abs(dy)!==1)return
  let last=first
  for(const cell of cells.slice(1)){
    if(cell[0]!==last[0]+dx||cell[1]!==last[1]+dy)break
    last=cell
  }
  return [first[0]+.5-dx*.3,first[1]+.5-dy*.3,last[0]+.5+dx*.3,last[1]+.5+dy*.3]
}
/** A free spot for the tick, as near the middle as the furniture allows. */
function freeSpot(board:BoardIndex):[number,number]|undefined {
  const {cols,rows}=board.level.grid,away=([x,y]:Point)=>Math.hypot(x+.5-cols/2,y+.5-rows/2)
  const cell=rect(0,0,cols,rows).filter(point=>{
    const key=pointKey(point)
    return !board.occupancy.has(key)&&!board.overhead.has(key)&&!board.clearance.has(key)&&!board.beams.has(key)
  }).sort((a,b)=>away(a)-away(b))[0]
  return cell&&[cell[0]+.5,cell[1]+.5]
}
/** A beam is shown by the drawing alone, as on the teacher's first note. */
export const diagramStyle=(rule:Rule)=>rule.example.beams?'plain':'full'

/** Draws one side of a rule's example. The rule itself judges the plan, so the marked tiles are the ones the game marks. */
export function drawPane(rule:Rule,good:boolean) {
  const {board,pane,result}=exampleBoard(rule,good,furniture),{cols,rows}=board.level.grid
  const checks=primitives(rule.check),looks=checks.some(check=>check.type==='notInSight'||check.type==='openingsApart')
  const W=cols*U,H=rows*U
  const node=shape('svg',{viewBox:`-4 -4 ${W+8} ${H+8}`,class:good?'plan good':'plan bad','aria-hidden':'true'})
  node.append(shape('rect',{class:'floor',x:0,y:0,width:W,height:H}))
  const zone=checks.find(check=>check.type==='notInZone')
  if(zone?.type==='notInZone'&&!pane.rooms?.[zone.zone]){
    const inside=inZone(board,zone.zone,zone.radius)
    for(const cell of rect(0,0,cols,rows).filter(inside))node.append(shape('rect',{class:'zone',x:cell[0]*U,y:cell[1]*U,width:U,height:U}))
  }
  for(let x=1;x<cols;x++)node.append(stroke([x,0,x,rows],'grid',.6))
  for(let y=1;y<rows;y++)node.append(stroke([0,y,cols,y],'grid',-.6))
  if(!good&&!pane.bars)for(const [x,y] of result.cells)node.append(shape('rect',{class:'fault',x:x*U,y:y*U,width:U,height:U}))
  const loose=checks.every(check=>check.type==='notAdjacent'||check.type==='notUnder')&&!pane.rooms
  for(const line of walls(board,!loose))node.append(stroke(line,'wall',1))
  for(const opening of pane.windows??[])node.append(stroke(along(opening),'window-edge'),stroke(along(opening),'window'))
  for(const opening of [...pane.entry?[pane.entry]:[],...pane.doors??[]])node.append(...door(opening))
  for(const {def,pose} of [...board.items].sort((a,b)=>Number(a.def.layer==='overhead')-Number(b.def.layer==='overhead'))){
    const w=def.cells[0].length*U,h=def.cells.length*U,[across,down]=pose.r%2?[h,w]:[w,h]
    const [cx,cy]=[pose.x*U+across/2,pose.y*U+down/2]
    node.append(shape('image',{class:def.layer,href:spriteUrl(def.sprite)??'',x:cx-w/2,y:cy-h/2,width:w,height:h,preserveAspectRatio:'none',transform:`rotate(${pose.r*90} ${cx} ${cy})`}))
  }
  for(const beam of pane.beams??[]){
    const [x,y,w,h]=[beam.x,beam.y,beam.w,beam.h].map(value=>value*U)
    node.append(shape('rect',{class:'beam',x,y,width:w,height:h}))
    for(let i=9;i<w+h;i+=9)node.append(shape('path',{class:'beam-line',d:`M${x+Math.max(0,i-h)} ${y+Math.min(i,h)}L${x+Math.min(i,w)} ${y+Math.max(0,i-w)}`}))
  }
  for(const line of pane.bars??[])node.append(stroke(line,'bar',.8))
  const seen=!good&&looks?sightline(result.cells):undefined
  for(const line of pane.arrows??(seen?[seen]:[])){
    const [a,b,c,d]=units(line),angle=Math.atan2(d-b,c-a)
    const wing=(turn:number)=>`L${c-Math.cos(angle+turn)*11} ${d-Math.sin(angle+turn)*11}`
    node.append(shape('path',{class:'arrow',d:`M${a} ${b}L${c} ${d}M${c} ${d}${wing(.65)}M${c} ${d}${wing(-.65)}`}))
  }
  const check=pane.check??(good&&diagramStyle(rule)==='full'?freeSpot(board):undefined)
  if(check){
    const [x,y]=[check[0]*U,check[1]*U]
    node.append(shape('path',{class:'tick',d:`M${x-13} ${y}L${x-3} ${y+11}Q${x+6} ${y-4} ${x+14} ${y-13}`}))
  }
  if(pane.note)node.append(shape('text',{class:'note',x:pane.note[0]*U,y:pane.note[1]*U,'text-anchor':'middle'},t(pane.note[2])))
  return node
}
