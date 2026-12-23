import type { Pose } from '../../data/schemas'
import { furniture } from '../../data/loader'
import { spriteUrl } from '../../board/sprites'
import { t } from '../../i18n'

type Line=[number,number,number,number]
type Piece=[id:string,x:number,y:number,r?:Pose['r']]
/** One small floor plan, measured in tiles. */
type Pane={
  pieces?:Piece[]
  /** Extra walls inside the plan. */
  walls?:Line[]
  windows?:Line[]
  /** Door gaps, drawn as a leaf and swing. The last value is the side the leaf opens to. */
  doors?:[...Line,'N'|'E'|'S'|'W'][]
  beam?:[number,number,number,number]
  zone?:[number,number,number,number]
  /** Arrow showing a line of sight or what touches. */
  arrows?:Line[]
  bars?:Line[]
  spot?:[number,number]
  check?:[number,number]
  note?:[number,number,string]
}
type Diagram={ size?:[number,number]; around?:boolean; plain?:boolean; bad:Pane; good:Pane }
const centre:[number,number,number,number]=[1.5,1,2,2]
/** The bad and good example of every rule. */
const diagrams:Record<string,Diagram>={
  draft:{around:true,
    bad:{windows:[[2,0,4,0]],doors:[[2,4,4,4,'N']],arrows:[[3,2,3,.3]]},
    good:{windows:[[2,0,4,0]],doors:[[2,4,4,4,'N']],pieces:[['wardrobe',.5,.6]],check:[3,2]}},
  wealth:{around:true,
    bad:{doors:[[3,4,5,4,'N']],spot:[0,0]},
    good:{doors:[[3,4,5,4,'N']],pieces:[['plant',0,0]],check:[1.6,.6]}},
  door_door:{around:true,
    bad:{walls:[[0,1.6,2,1.6],[4,1.6,5,1.6]],doors:[[2,1.6,4,1.6,'N'],[2,4,4,4,'N']],arrows:[[1.7,3.6,1.7,1.9]]},
    good:{walls:[[2,1.6,5,1.6]],doors:[[0,1.6,2,1.6,'N'],[3,4,5,4,'N']],check:[2.2,2.8]}},
  sofa:{bad:{pieces:[['sofa',.5,1.4]],arrows:[[2.5,.25,2.5,1.25]]},good:{pieces:[['sofa',.5,0]],check:[2.5,2.9]}},
  center:{around:true,bad:{zone:centre,pieces:[['sofa',.5,1]]},good:{zone:centre,pieces:[['sofa',.5,0]],check:[2.5,2.7]}},
  bed_window:{around:true,
    bad:{pieces:[['bed_double',1,0]],windows:[[1.5,0,3.5,0]]},
    good:{pieces:[['bed_double',1,0]],windows:[[5,1,5,3]],check:[4.5,.6]}},
  bed_door:{size:[7,5],around:true,
    bad:{doors:[[0,1,0,3,'W']],pieces:[['bed_double',4,.5]],arrows:[[.4,2,3.8,2]]},
    good:{doors:[[0,1,0,3,'W']],pieces:[['wardrobe',2,.4,1],['bed_double',4,.5]],check:[1,4]}},
  beam:{plain:true,bad:{pieces:[['bed_double',2,0]],beam:[4,0,1,4]},good:{pieces:[['bed_double',1,0]],beam:[4,0,1,4]}},
  mirror:{size:[7,5],
    bad:{pieces:[['dresser',0,1],['bed_double',4,0]],arrows:[[2.2,2,3.8,2]]},
    good:{pieces:[['dresser',0,0,1],['bed_double',4,0]],check:[1,3.4]}},
  stove_entry:{around:true,
    bad:{pieces:[['stove',2,0]],doors:[[2,4,4,4,'N']],arrows:[[3,2,3,1.1]]},
    good:{pieces:[['stove',0,0]],doors:[[3,4,5,4,'N']],check:[2.6,.7]}},
  water_fire:{
    bad:{pieces:[['stove',0,0],['sink',2,0]],bars:[[2,0,2,1]],arrows:[[2,1.7,2,1.15]],note:[2.05,2.65,'diagram.shared']},
    good:{pieces:[['stove',0,0],['prep',2,0],['sink',3,0]],bars:[[2,2,3,2]],check:[2.5,2.55]}},
  kitchen_bath:{around:true,
    bad:{walls:[[0,2,5,2]],pieces:[['toilet',2,0,2],['stove',1.5,2]],bars:[[1.5,2,3.5,2]]},
    good:{walls:[[0,2,5,2]],pieces:[['toilet',4,0,2],['stove',0,2]],check:[3,3]}},
  bath_center:{around:true,bad:{zone:centre,pieces:[['toilet',2,1]]},good:{zone:centre,pieces:[['toilet',4,0]],check:[2.5,2]}},
  window_block:{around:true,
    bad:{windows:[[1.5,0,3.5,0]],pieces:[['wardrobe',.5,.1]],arrows:[[2.5,2.3,2.5,1.3]]},
    good:{windows:[[1.5,0,3.5,0]],pieces:[['wardrobe',.5,2.9,2]],check:[2.5,1.4]}},
  desk_backdoor:{around:true,
    bad:{pieces:[['desk',1.5,0]],doors:[[1.5,4,3.5,4,'N']],arrows:[[4,3.5,3,2.2]]},
    good:{pieces:[['desk',0,0,2]],doors:[[3,4,5,4,'N']],check:[3,1]}},
  shoe_entry:{around:true,
    bad:{pieces:[['shoe_cabinet',3,2.9,2]],doors:[[1,4,3,4,'N']],arrows:[[4,1.8,4,2.7]]},
    good:{pieces:[['shoe_cabinet',3,0]],doors:[[0,4,2,4,'N']],check:[3.9,2]}},
  bed_noise:{size:[6,6],
    bad:{walls:[[0,1.2,6,1.2]],pieces:[['tv_stand',1,.1,2],['bed_double',1.5,1.3]],bars:[[1.5,1.2,4.5,1.2]]},
    good:{walls:[[0,1.2,6,1.2]],pieces:[['tv_stand',1,.1,2],['bed_double',0,2,3]],check:[5,4]}},
  one_side:{around:true,bad:{pieces:[['desk',1.5,1]],arrows:[[.3,2,1.3,2],[4.7,2,3.7,2]]},good:{pieces:[['desk',0,1]],check:[3.2,2]}},
}
export const diagramStyle=(id:string)=>diagrams[id]?.plain?'plain':'full'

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
function door([x1,y1,x2,y2,side]:NonNullable<Pane['doors']>[number]) {
  const [a,b,c,d]=units([x1,y1,x2,y2]),reach=Math.hypot(c-a,d-b)
  const [dx,dy]={N:[0,-1],S:[0,1],E:[1,0],W:[-1,0]}[side]
  const [ex,ey]=[c+dx*reach,d+dy*reach]
  const sweep=(a-c)*dy-(b-d)*dx>0?1:0
  return [shape('path',{class:'gap',d:`M${a} ${b}L${c} ${d}`}),
    shape('path',{class:'swing',d:`M${c} ${d}L${a} ${b}A${reach} ${reach} 0 0 ${sweep} ${ex} ${ey}Z`}),
    shape('path',{class:'leaf',d:`M${c} ${d}L${ex} ${ey}`})]
}
export function drawPane(id:string,good:boolean) {
  const diagram=diagrams[id]
  if(!diagram)return shape('svg',{viewBox:'0 0 200 160'})
  const [w,h]=diagram.size??[5,4],pane=good?diagram.good:diagram.bad
  const W=w*U,H=h*U
  const node=shape('svg',{viewBox:`-4 -4 ${W+8} ${H+8}`,class:good?'plan good':'plan bad','aria-hidden':'true'})
  node.append(shape('rect',{class:'floor',x:0,y:0,width:W,height:H}))
  for(let x=1;x<w;x++)node.append(stroke([x,0,x,h],'grid',.6))
  for(let y=1;y<h;y++)node.append(stroke([0,y,w,y],'grid',-.6))
  if(pane.zone)node.append(shape('rect',{class:'zone',x:pane.zone[0]*U,y:pane.zone[1]*U,width:pane.zone[2]*U,height:pane.zone[3]*U}))
  for(const line of diagram.around?[[0,0,w,0],[0,0,0,h],[w,0,w,h],[0,h,w,h]] as Line[]:[[0,0,w,0]] as Line[])node.append(stroke(line,'wall',1))
  for(const line of pane.walls??[])node.append(stroke(line,'wall',1))
  for(const line of pane.windows??[])node.append(stroke(line,'window-edge'),stroke(line,'window'))
  for(const line of pane.doors??[])node.append(...door(line))
  for(const [piece,x,y,r=0] of pane.pieces??[]){
    const def=furniture[piece]
    if(!def)continue
    const pw=def.cells[0].length*U,ph=def.cells.length*U,[bw,bh]=r%2?[ph,pw]:[pw,ph]
    const [cx,cy]=[x*U+bw/2,y*U+bh/2]
    node.append(shape('image',{href:spriteUrl(def.sprite)??'',x:cx-pw/2,y:cy-ph/2,width:pw,height:ph,preserveAspectRatio:'none',transform:`rotate(${r*90} ${cx} ${cy})`}))
  }
  if(pane.beam){
    const [x,y,bw,bh]=pane.beam.map(value=>value*U)
    node.append(shape('rect',{class:'beam',x,y,width:bw,height:bh}))
    for(let i=9;i<bw+bh;i+=9)node.append(shape('path',{class:'beam-line',d:`M${x+Math.max(0,i-bh)} ${y+Math.min(i,bh)}L${x+Math.min(i,bw)} ${y+Math.max(0,i-bw)}`}))
  }
  if(pane.spot)node.append(shape('circle',{class:'spot',cx:(pane.spot[0]+.5)*U,cy:(pane.spot[1]+.5)*U,r:U*.4}))
  for(const line of pane.bars??[])node.append(stroke(line,'bar',.8))
  for(const line of pane.arrows??[]){
    const [a,b,c,d]=units(line),angle=Math.atan2(d-b,c-a)
    const wing=(turn:number)=>`L${c-Math.cos(angle+turn)*11} ${d-Math.sin(angle+turn)*11}`
    node.append(shape('path',{class:'arrow',d:`M${a} ${b}L${c} ${d}M${c} ${d}${wing(.65)}M${c} ${d}${wing(-.65)}`}))
  }
  if(pane.check){
    const [x,y]=[pane.check[0]*U,pane.check[1]*U]
    node.append(shape('path',{class:'tick',d:`M${x-13} ${y}L${x-3} ${y+11}Q${x+6} ${y-4} ${x+14} ${y-13}`}))
  }
  if(pane.note)node.append(shape('text',{class:'note',x:pane.note[0]*U,y:pane.note[1]*U,'text-anchor':'middle'},t(pane.note[2])))
  return node
}
