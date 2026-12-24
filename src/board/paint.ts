import { Application, Container, Graphics, Sprite, type Texture } from 'pixi.js'
import type { Edge, Furniture, Point, Pose } from '../data/schemas'
import type { BoardIndex, Aperture } from '../engine/board'
import { edgeLine, footprint, openingEdges, opposite, pointKey, rect, sides, step, transform } from '../engine/geometry'
import { boardAssets } from './assets'
import { roomTints } from './picture'
import { CELL } from './stage'

const ink = 0x3b3025
const wall = 0x2f2822
const teal = 0x14746f
const colors: Record<string,number> = {
  bed_double: 0x71c8bc, sofa: 0xeb9b7b, fridge: 0x82c5c1, television: 0x775748,
  dresser: 0xe8a576, sink: 0x92d4ca, aquarium: 0x84cfcf, plant: 0x83ad6d,
}
/** Room around the board for wall outlines and handles. */
const PAD = 14
function line(g: Graphics,x:number,y:number,x1:number,y1:number,color:number,width=2,alpha=1) {
  g.moveTo(x,y).lineTo(x1,y1).stroke({color,width,alpha,cap:'round'})
}
/** Pen hatching that runs on across neighbouring cells. */
function hatch(g: Graphics,x:number,y:number,c:number,color:number,alpha:number,gap=12,fill=.1) {
  g.rect(x,y,c,c).fill({color,alpha:fill})
  const first=Math.ceil((x+y)/gap)*gap
  for(let sum=first;sum<x+y+2*c;sum+=gap){
    const i=sum-x-y
    line(g,x+Math.max(0,i-c),y+Math.min(i,c),x+Math.min(i,c),y+Math.max(0,i-c),color,1.1,alpha)
  }
}
/** Paper, not white: the mockup's floors are a warm cream. */
const floor=0xfffaf4
const jitter=(n:number)=>{const v=Math.sin(n*127.1)*43758.5453;return v-Math.floor(v)-.5}
/** A wall drawn by hand: thick, dark, with an edge that wavers a little. */
function penWall(g:Graphics,x:number,y:number,x1:number,y1:number) {
  const length=Math.hypot(x1-x,y1-y),steps=Math.max(2,Math.round(length/17)),flat=y===y1
  line(g,x,y,x1,y1,wall,7)
  for(let i=0;i<steps;i++){
    const a=i/steps,b=(i+1)/steps,off=jitter(x*3.1+y*7.7+i)*1.8
    const [ox,oy]=flat?[0,off]:[off,0]
    line(g,x+(x1-x)*a+ox,y+(y1-y)*a+oy,x+(x1-x)*b+ox,y+(y1-y)*b+oy,wall,7.4+jitter(i+x+y)*1.6)
  }
}
function tile(g:Graphics,x:number,y:number,w:number,h:number,color:number,r=8) {
  g.roundRect(x,y,w,h,r).fill(color).stroke({color:ink,width:2})
}
function drawUnit(g:Graphics,id:string,w:number,h:number) {
  const color=colors[id]??0xe6bc95
  if(id==='plant'){
    g.circle(w*.5,h*.5,w*.27).fill(0xb47849).stroke({color:ink,width:2})
    for(let i=0;i<7;i++){
      const a=i*2.4, dx=Math.cos(a)*w*.23,dy=Math.sin(a)*h*.23
      g.ellipse(w/2+dx,h/2+dy,w*.13,h*.1).fill(i%2?0x78ad81:0x9ec594).stroke({color:ink,width:1.4})
      line(g,w/2,h/2,w/2+dx,h/2+dy,ink,1)
    }
    return
  }
  tile(g,0,0,w,h,color)
  if(id==='bed_double'){
    tile(g,1,1,w-2,h*.12,0xc78a66)
    for(let i=0;i<2;i++)tile(g,w*(.08+.47*i),h*.15,w*.37,h*.24,0xffedd7)
    tile(g,w*.04,h*.43,w*.92,h*.52,0x6abdaf)
    for(let y=h*.53;y<h*.92;y+=15)line(g,w*.1,y,w*.89,y-10,0xecf4df,2,.4)
    return
  }
  if(id==='sofa'){
    tile(g,2,2,w-4,h*.26,0xdb886c)
    for(let i=0;i<3;i++)tile(g,w*(.09+.275*i),h*.32,w*.26,h*.58,0xf4af91)
    tile(g,2,h*.2,w*.08,h*.74,0xe78e73)
    tile(g,w*.9,h*.2,w*.08,h*.74,0xe78e73)
    return
  }
  if(id==='stove'){
    for(const x of [w*.27,w*.73])g.circle(x,h*.43,h*.27).fill(0x4c4a43).stroke({color:ink,width:2}).circle(x,h*.43,h*.16).fill(0xd8d0c3).stroke({color:ink,width:2})
    for(const x of [w*.27,w*.73])g.circle(x,h*.81,h*.05).fill(0xc46a43)
    return
  }
  if(id==='sink'){
    tile(g,w*.05,h*.12,w*.48,h*.76,0xb5e0d4)
    g.roundRect(w*.15,h*.24,w*.28,h*.52,6).stroke({color:0x5c8c80,width:3})
    for(let i=0;i<4;i++)line(g,w*.6,h*(.25+.15*i),w*.92,h*(.25+.15*i),0x5c8c80)
    return
  }
  if(id==='dresser'){
    g.ellipse(w*.25,h*.5,w*.17,h*.38).fill(0xb7ddd4).stroke({color:ink,width:2})
    g.roundRect(w*.57,h*.26,w*.36,h*.48,14).fill(0xf0c09e).stroke({color:ink,width:2})
    return
  }
  if(id==='aquarium'){
    g.roundRect(w*.1,h*.08,w*.8,h*.84,8).fill(0xb0e4dd).stroke({color:ink,width:2})
    for(let i=0;i<3;i++)g.ellipse(w*(.32+i*.15),h*(.31+i*.19),w*.12,h*.07).fill(i%2?0xe8a37d:0xf6dfaa).stroke({color:ink,width:1})
    return
  }
  if(id==='tv_stand'){
    tile(g,w*.1,h*.28,w*.8,h*.32,0x433b32,4)
    line(g,w*.17,h*.37,w*.82,h*.37,0xa2b7ae,2)
    return
  }
  if(id==='prep'){
    tile(g,w*.16,h*.16,w*.68,h*.62,0xf5ce97)
    line(g,w*.28,h*.58,w*.74,h*.27,0x9e563c,4)
    return
  }
  const n=Math.max(2,Math.round(w/h))
  for(let i=1;i<n;i++)line(g,w*i/n,h*.1,w*i/n,h*.9,ink)
  for(let i=0;i<n;i++)line(g,w*(i+.36)/n,h*.77,w*(i+.64)/n,h*.77,ink,3)
}
export function furnitureArt(g: Graphics, item: Furniture, pose: Pose, c: number, ghost=false, textures:Record<string,Texture>={}) {
  const cells=footprint(item,pose)
  if(item.cells.some(row=>row.includes('.'))){
    for(const [x,y] of cells)tile(g,x*c+3,y*c+3,c-6,c-6,colors[item.id]??0xe6bc95)
    return
  }
  const w=item.cells[0].length,h=item.cells.length
  const variant=textures[item.sprite+'_r'+pose.r]
  if(variant){
    const sprite=new Sprite(variant)
    sprite.position.set(pose.x*c,pose.y*c)
    sprite.width=(pose.r%2?h:w)*c;sprite.height=(pose.r%2?w:h)*c
    sprite.alpha=ghost?.64:1;g.addChild(sprite);return
  }
  const [x,y]=transform([0,0],pose,w,h)
  const shape=new Graphics()
  const radians=pose.r*Math.PI/2
  const corners=[[0,0],[1,0],[1,1],[0,1]]
  shape.position.set((x+corners[pose.r][0])*c,(y+corners[pose.r][1])*c)
  shape.rotation=radians
  const pad=new Graphics()
  const texture=textures[item.sprite]??textures[item.sprite+'_r0']
  if(texture){
    const sprite=new Sprite(texture);sprite.width=w*c;sprite.height=h*c;pad.addChild(sprite)
  }else {pad.position.set(4,4);drawUnit(pad,item.id,w*c-8,h*c-8)}
  shape.addChild(pad)
  shape.alpha=ghost?.64:1
  g.addChild(shape)
}

/** Colours a door's swing the way the mockup does: pale slanted strokes, and a warmer rub along the arc. */
function crayon(g:Graphics,x:number,y:number,r:number,angle:number,sweep:number) {
  const [ux,uy]=[Math.cos(angle),Math.sin(angle)],[vx,vy]=[Math.cos(angle+sweep),Math.sin(angle+sweep)]
  for(let d=9;d<r*1.38;d+=9) {
    // A stroke runs from one straight side to the other, cut off where the arc is.
    const at=(t:number)=>[ux*d*t+vx*d*(1-t),uy*d*t+vy*d*(1-t)] as const
    const inside=Array.from({length:21},(_,i)=>i/20).filter(t=>Math.hypot(...at(t))<r-5)
    if(inside.length<3)continue
    const [a,b]=[at(inside[0]),at(inside[inside.length-1])]
    line(g,x+a[0],y+a[1],x+b[0],y+b[1],0xfffaf4,2.2,.5)
  }
  const strokes=Math.round(r/4)
  for(let i=0;i<strokes;i++) {
    const turn=angle+sweep*(i+.6+jitter(i)*.7)/strokes,deep=r*(.8+jitter(i+31)*.1),lean=.05*Math.sign(sweep)
    line(g,x+Math.cos(turn)*(r-4),y+Math.sin(turn)*(r-4),x+Math.cos(turn+lean)*deep,y+Math.sin(turn+lean)*deep,0xffb98a,3.4,.3)
  }
}
function aperture(g:Graphics,a:Aperture,c:number,active:boolean,preview=false) {
  const edges=openingEdges(a),first=edges[0],last=edges[edges.length-1]
  const [x,y]=edgeLine(first,c),[, , x2,y2]=edgeLine(last,c)
  if(a.kind==='window'){
    const flat=y===y2,w=flat?x2-x:9,h=flat?9:y2-y,left=flat?x:x-4.5,top=flat?y-4.5:y
    g.rect(left,top,w,h).fill(0xe2f3ec)
    line(g,x,y,x2,y2,0x4fbcb8,4.6)
    line(g,x,y,x2,y2,0x1f7f82,1.2)
    g.rect(left,top,w,h).stroke({color:ink,width:1.7})
    const [mx,my]=[(x+x2)/2,(y+y2)/2]
    if(flat)line(g,mx,my-6,mx,my+6,ink,1.9);else line(g,mx-6,my,mx+6,my,ink,1.9)
  } else {
    const direction=a.kind==='entry'||a.swing!=='out'?opposite(a.side):a.side
    const [dx,dy]=step([0,0],direction)
    const r=a.len*c
    const hingeEnd=a.hinge!=='start'
    const startX=hingeEnd?x2:x,startY=hingeEnd?y2:y
    const endX=hingeEnd?x:x2,endY=hingeEnd?y:y2
    const angle=Math.atan2(endY-startY,endX-startX), end=Math.atan2(dy,dx)
    let sweep=end-angle
    while(sweep>Math.PI)sweep-=2*Math.PI
    while(sweep<-Math.PI)sweep+=2*Math.PI
    line(g,x,y,x2,y2,0xfffaf4,10)
    line(g,x,y,x2,y2,0xa9714f,1.2)
    g.moveTo(startX,startY).lineTo(endX,endY)
    for(let i=1;i<=24;i++)g.lineTo(startX+Math.cos(angle+sweep*i/24)*r,startY+Math.sin(angle+sweep*i/24)*r)
    g.lineTo(startX,startY).fill({color:0xffd3ae,alpha:.5})
    crayon(g,startX,startY,r,angle,sweep)
    const dashes=Math.max(8,Math.round(r/7))
    for(let i=0;i<dashes;i++){
      const a1=angle+sweep*(i+.1)/dashes,a2=angle+sweep*(i+.68)/dashes
      line(g,startX+Math.cos(a1)*r,startY+Math.sin(a1)*r,startX+Math.cos(a2)*r,startY+Math.sin(a2)*r,ink,1.5)
    }
    const [ax,ay]=[Math.abs(dy)*4.6,Math.abs(dx)*4.6]
    g.rect(Math.min(startX,startX+dx*r)-ax,Math.min(startY,startY+dy*r)-ay,Math.abs(dx*r)+ax*2,Math.abs(dy*r)+ay*2).fill(0xf9ad78).stroke({color:ink,width:1.8})
    for(let d=9;d<r-3;d+=6)line(g,startX+dx*d-ax*.7,startY+dy*d-ay*.7,startX+dx*(d-3)+ax*.7,startY+dy*(d-3)+ay*.7,0xe8824a,1.2,.6)
    // The knob sits on the side the door closes towards.
    const [kx,ky]=[Math.cos(angle)*8.5,Math.sin(angle)*8.5]
    g.circle(startX+dx*(r-13)+kx,startY+dy*(r-13)+ky,2.6).fill(0xffcf6a).stroke({color:ink,width:1.5})
    g.circle(startX,startY,3.8).fill(0xffcf6a).stroke({color:ink,width:1.6})
  }
  if((active && a.movable)||preview)line(g,x,y,x2,y2,0x3387b7,preview?10:7,.8)
}
export type View = { selected?:string; highlights:Point[]; apertureMode:boolean; preview?:{def:Furniture;pose:Pose;valid:boolean}; opening?:Aperture; openings?:Aperture[]; fortune?:boolean; grid?:boolean; access?:boolean; faultIds?:string[]; dragging?:boolean; tint?:boolean }
export class BoardPainter {
  private app?: Application
  private art?: Container
  private textures:Record<string,Texture>={}
  private disposed=false
  private observer?:ResizeObserver
  private view?: [BoardIndex,View]
  constructor(private host:HTMLElement, private size:number,private ready:()=>void) {}
  async start() {
    const app = new Application()
    const bounds=this.host.getBoundingClientRect()
    await app.init({width:Math.max(1,bounds.width),height:Math.max(1,bounds.height),resolution:devicePixelRatio||1,antialias:true,backgroundAlpha:0,autoStart:false,preference:'webgl'})
    if(this.disposed){app.destroy({removeView:true},{children:true});return}
    this.app=app
    this.art=new Container()
    app.stage.addChild(this.art)
    this.host.append(app.canvas)
    Object.assign(app.canvas.style,{position:'absolute',left:-PAD+'px',top:-PAD+'px',width:this.host.clientWidth+PAD*2+'px',height:this.host.clientHeight+PAD*2+'px'})
    const update=()=>{
      const box=this.host.getBoundingClientRect()
      if(!box.width||!box.height)return
      const scale=box.width/this.host.clientWidth
      app.renderer.resize(Math.ceil(box.width+PAD*2*scale),Math.ceil(box.height+PAD*2*scale),devicePixelRatio||1)
      this.art?.scale.set(scale)
      this.art?.position.set(PAD*scale,PAD*scale)
      if(this.view)this.paint(...this.view)
    }
    const art=boardAssets(bounds.width/this.host.clientWidth*(devicePixelRatio||1)).then(textures=>{
      if(this.disposed)return
      this.textures=textures
      if(this.view)this.paint(...this.view)
      this.ready()
    })
    this.observer=new ResizeObserver(update)
    this.observer.observe(document.documentElement)
    update()
    this.ready()
    await art
  }
  draw(index:BoardIndex,view:View){this.view=[index,view];this.paint(index,view)}
  private paint(index:BoardIndex,view:View){
    if(!this.app||!this.art)return
    this.art.removeChildren().forEach(child=>child.destroy({children:true}))
    const {cols,rows}=index.level.grid,c=this.size
    const ground=new Graphics(),items=new Graphics(),above=new Graphics(),overlay=new Graphics()
    this.art.addChild(ground,items,above,overlay)
    const beams:Point[]=[]
    for(const [x,y] of rect(0,0,cols,rows)){
      const cell:Point=[x,y],room=index.room(cell)
      if(!room){
        if(index.level.blocked.length&&!view.tint)hatch(ground,x*c,y*c,c,0xb08d66,.3,17,.1)
        continue
      }
      ground.rect(x*c,y*c,c,c).fill(view.tint?roomTints[room]??floor:floor)
      if(view.grid!==false)ground.rect(x*c,y*c,c,c).stroke({color:0xa89a7c,width:.8,alpha:.6})
      if(view.access&&index.reachable.has(pointKey(cell)))ground.rect(x*c+1,y*c+1,c-2,c-2).fill({color:0x7fb68a,alpha:.25})
      if(index.beams.has(pointKey(cell)))beams.push(cell)
    }
    // The beam hangs over the furniture, so it is drawn on top of it.
    for(const [x,y] of beams){
      hatch(above,x*c,y*c,c,0xc5452f,.7,14,.16)
      for(const side of sides){
        const next=step([x,y],side)
        if(index.beams.has(pointKey(next))||!index.room(next))continue
        const [a,b,a2,b2]=edgeLine([x,y,side],c)
        for(let i=0;i<8;i++)line(above,a+(a2-a)*(i+.1)/8,b+(b2-b)*(i+.1)/8,a+(a2-a)*(i+.6)/8,b+(b2-b)*(i+.6)/8,0xc5452f,1.5,.9)
      }
    }
    for(const [x,y] of rect(0,0,cols,rows))if(index.room([x,y]))for(const side of sides){
      const edge:Edge=[x,y,side]
      if(index.solid(edge))penWall(ground,...edgeLine(edge,c))
    }
    for(const a of index.apertures)aperture(ground,a,c,view.apertureMode)
    if(view.fortune&&index.wealth){
      const [x,y]=index.wealth
      ground.circle((x+.5)*c,(y+.5)*c,c*.4).stroke({color:0xa87933,alpha:.8,width:3})
    }
    items.alpha=view.apertureMode?.4:1
    for(const item of index.items){
      if(view.dragging&&view.selected===item.id){
        for(const [x,y] of item.cells)overlay.rect(x*c+3,y*c+3,c-6,c-6).stroke({color:teal,width:1.6,alpha:.3})
        continue
      }
      furnitureArt(items,item.def,item.pose,c,false,this.textures)
      if(view.selected===item.id&&!view.apertureMode){
        const shape=new Set(item.cells.map(pointKey))
        for(const [x,y] of item.cells)for(const side of sides){
          if(!shape.has(pointKey(step([x,y],side))))line(overlay,...edgeLine([x,y,side],c),teal,3.6,.95)
        }
        const left=Math.min(...item.cells.map(([x])=>x))*c
        const right=(Math.max(...item.cells.map(([x])=>x))+1)*c
        const top=Math.min(...item.cells.map(([,y])=>y))*c
        const bottom=(Math.max(...item.cells.map(([,y])=>y))+1)*c
        for(const [x,y] of [[left,top],[right,top],[left,bottom],[right,bottom]]){
          overlay.roundRect(x-6,y-6,12,12,2.5).fill(0xfffdf6).stroke({color:teal,width:2.2})
        }
      }
    }
    for(const options of view.openings??[])for(const edge of openingEdges(options)){
      const [x,y,x2,y2]=edgeLine(edge,c)
      for(let i=0;i<6;i+=2)line(overlay,x+(x2-x)*i/6,y+(y2-y)*i/6,x+(x2-x)*(i+1)/6,y+(y2-y)*(i+1)/6,0x347a9e,3,.7)
    }
    if(view.opening)aperture(overlay,view.opening,c,true,true)
    if(view.preview){
      const {def,pose,valid}=view.preview
      const color=valid?0x2f8f7c:0xbb4434
      for(const [x,y] of footprint(def,pose))if(index.inBounds([x,y]))overlay.rect(x*c+2,y*c+2,c-4,c-4).fill({color,alpha:valid?.2:.16}).stroke({color,width:2.4})
    }
    for(const item of index.items){
      if(!view.faultIds?.includes(item.id))continue
      const xmax=Math.max(...item.cells.map(p=>p[0])),ymax=Math.max(...item.cells.map(p=>p[1]))
      const w=(xmax-item.pose.x+1)*c,h=(ymax-item.pose.y+1)*c
      overlay.ellipse(item.pose.x*c+w/2,item.pose.y*c+h/2,w*.51,h*.51).stroke({color:0xb34a38,width:3,alpha:.82})
    }
    for(const [x,y] of view.highlights)if(index.inBounds([x,y]))hatch(overlay,x*c,y*c,c,0xb63d2e,.85)
    this.app.render()
  }
  // Shared Pixi resources stay: the next level's renderer may already be running.
  dispose(){this.disposed=true;this.observer?.disconnect();this.app?.destroy({removeView:true},{children:true})}
}
export const cellSize=(cols:number,rows:number)=>Math.min(CELL,Math.floor(884/cols),Math.floor(612/rows))
