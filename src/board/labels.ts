import type { Point } from '../data/schemas'
import type { BoardIndex } from '../engine/board'
import { edgeLine, openingEdges, opposite, rect, regionCells, step } from '../engine/geometry'
import { t } from '../i18n'
import { el, position } from '../screens/dom'

/** The middle of the largest block of ground outside the house that has room for a label. */
function yard(cells: Point[]) {
  const free=new Set(cells.map(cell=>cell.join(','))), clear=(x:number,y:number,w:number)=>rect(x,y,w,1).every(cell=>free.has(cell.join(',')))
  let best=0,spot:{x:number;y:number;w:number}|undefined
  for(const [x,y] of cells)for(let w=3;clear(x,y,w);w++) {
    let h=1
    while(clear(x,y+h,w))h++
    // A single row is where the front door's own label goes.
    if(h>1&&w*h>best){best=w*h;spot={x:x+w/2,y:y+h/2,w}}
  }
  return spot
}
/** The writing on a floor plan: room names, doors, beams, measurements and axis marks. `c` is the size of a tile. */
export function planLabels(index: BoardIndex, c: number): HTMLElement[] {
  const { level } = index, house=level.rooms.flatMap(room=>regionCells(room.cells))
  const span=(axis:0|1)=>[Math.min(...house.map(cell=>cell[axis])),Math.max(...house.map(cell=>cell[axis]))+1] as const
  const [left,right]=span(0),[top,bottom]=span(1)
  const open=([x,y]:Point)=>!index.occupancy.has(x+','+y)&&!index.clearance.has(x+','+y)&&!index.beams.has(x+','+y)
  const at=(node:HTMLElement,x:number,y:number)=>position(node,x*c,y*c)
  const roomNames=level.rooms.map(room=>{
    const cells=regionCells(room.cells).filter(cell=>index.room(cell)===room.id)
    const mid=(axis:0|1)=>cells.reduce((sum,cell)=>sum+cell[axis]+.5,0)/Math.max(1,cells.length)
    // The name needs two free tiles side by side.
    const spots=cells.filter(cell=>open(cell)&&open([cell[0]+1,cell[1]])&&index.room([cell[0]+1,cell[1]])===room.id).map(([x,y]):[number,number]=>[x+1,y+.5])
    const goal=room.labelAt??[mid(0),mid(1)]
    const clear=room.labelAt&&open([Math.floor(goal[0]-.5),Math.floor(goal[1])])&&open([Math.floor(goal[0]+.4),Math.floor(goal[1])])
    const spot=clear?goal:spots.sort((a,b)=>Math.hypot(a[0]-goal[0],a[1]-goal[1])-Math.hypot(b[0]-goal[0],b[1]-goal[1]))[0]??goal
    return at(el('div','room-label',[t(room.label)]),spot[0],spot[1])
  })
  const outside=yard(regionCells(level.blocked))
  const sign=el('div','room-label outside-label',[t('level.outside')])
  if(outside)sign.style.maxWidth=outside.w*c-20+'px'
  const beams=level.beams.map(beam=>at(el('div','room-label beam-label',[t('level.beam')]),beam.x+beam.w/2,beam.y+.5))
  // Axis marks sit on the outer walls and on every long inner wall.
  const axes=(across:boolean)=>{
    const [from,to]=across?[left,right]:[top,bottom],[start,end]=across?[top,bottom]:[left,right]
    const inner=Array.from({length:to-from-1},(_,i)=>from+i+1).filter(i=>Array.from({length:end-start},(_,n)=>start+n).filter(n=>
      index.boundary(across?[i,n,'W']:[n,i,'N'])).length>=(end-start)*.4)
    return [from,...inner,to]
  }
  const columns=axes(true),lines=axes(false)
  /** Steps aside from the round axis marks, which hang just outside the top and the left wall. */
  const dodge=(place:number,marks:number[],gap:number)=>{
    const mark=marks.find(mark=>Math.abs(mark-place)<gap)
    return mark===undefined?place:mark+(place<mark?-gap:gap)
  }
  const named:Point[]=[]
  const doors=index.apertures.filter(a=>a.kind!=='window').flatMap(a=>{
    const edges=openingEdges(a),[x,y]=edgeLine(edges[0],1),[,,x2,y2]=edgeLine(edges[edges.length-1],1)
    const away=a.kind==='entry'||a.swing!=='out'?a.side:opposite(a.side)
    const [dx,dy]=step([0,0],away),entry=a.kind==='entry'
    const spot:Point=[(x+x2)/2+dx*(entry?.75:.55),(y+y2)/2+dy*(entry?.33:.36)]
    if(entry){
      if(a.side==='N')spot[0]=dodge(spot[0],columns,1)
      if(a.side==='W')spot[1]=dodge(spot[1],lines,.5)
      return [at(el('div','room-label entry-label '+a.side,[t('opening.entry')]),...spot)]
    }
    // Two doors that face each other across a passage share one word.
    if(index.occupancy.has(Math.floor(spot[0])+','+Math.floor(spot[1]))||named.some(other=>Math.abs(other[0]-spot[0])<1&&Math.abs(other[1]-spot[1])<.6))return []
    named.push(spot)
    return [at(el('div','room-label door-label',[t('opening.door')]),...spot)]
  })
  return [...roomNames,...beams,...doors,
    position(el('span','dimension horizontal',[el('b','',[t('level.cells',{n:right-left})])]),left*c,top*c-84,(right-left)*c,34),
    position(el('span','dimension vertical',[el('b','',[t('level.cells',{n:bottom-top})])]),left*c-97,top*c,76,(bottom-top)*c),
    ...columns.map((x,i)=>position(el('span','axis top',[String(i+1)]),x*c,top*c-28)),
    ...lines.map((y,i)=>position(el('span','axis side',[String.fromCharCode(65+i)]),left*c-27,y*c)),
    ...(outside?[at(sign,outside.x,outside.y)]:[])]
}
