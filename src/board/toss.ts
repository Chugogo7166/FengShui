/** Letting go of something on the desk: it slides on, comes to rest, or leaves the screen. */
import { HEIGHT, WIDTH } from './stage'
import type { DeskExit } from '../engine/board'

export type Box = { x:number; y:number; w:number; h:number }
export type Velocity = [number,number]
const friction=.0048
/** Slower than this (logical px per ms) is putting down, not throwing. */
const throwSpeed=1.15

/** How much of the box is still on screen, 0–1. */
export function visible({x,y,w,h}:Box) {
  const across=Math.max(0,Math.min(WIDTH,x+w)-Math.max(0,x)),down=Math.max(0,Math.min(HEIGHT,y+h)-Math.max(0,y))
  return across*down/(w*h)
}
export function toss(box:Box,[vx,vy]:Velocity) {
  const thrown=Math.hypot(vx,vy)>throwSpeed
  const end:Box=thrown?{...box,x:box.x+vx/friction,y:box.y+vy/friction}:box
  const cx=end.x+end.w/2,cy=end.y+end.h/2
  return {x:end.x,y:end.y,thrown,gone:thrown&&(cx<0||cy<0||cx>WIDTH||cy>HEIGHT)||visible(end)<.35}
}
const clamp=(value:number,min:number,max:number)=>Math.max(min,Math.min(max,value))
/** Where the centre crosses an edge. A mostly off-desk drop can leave the centre inside a corner. */
export function deskExit(box:Box,to:{x:number;y:number}):DeskExit {
  const x=clamp(box.x+box.w/2,0,WIDTH),y=clamp(box.y+box.h/2,0,HEIGHT)
  const endX=to.x+box.w/2,endY=to.y+box.h/2
  const horizontal=endX<0?x/(x-endX):endX>WIDTH?(WIDTH-x)/(endX-x):Infinity
  const vertical=endY<0?y/(y-endY):endY>HEIGHT?(HEIGHT-y)/(endY-y):Infinity
  if(horizontal<Infinity&&horizontal<=vertical)
    return {edge:endX<0?'left':'right',along:Math.round(clamp(y+(endY-y)*horizontal,0,HEIGHT))}
  if(vertical<Infinity)
    return {edge:endY<0?'top':'bottom',along:Math.round(clamp(x+(endX-x)*vertical,0,WIDTH))}
  const sides: Array<DeskExit & {distance:number}> = [
    {edge:'left',along:endY,distance:endX/box.w},{edge:'right',along:endY,distance:(WIDTH-endX)/box.w},
    {edge:'top',along:endX,distance:endY/box.h},{edge:'bottom',along:endX,distance:(HEIGHT-endY)/box.h},
  ]
  const {edge,along}=sides.reduce((nearest,side)=>side.distance<nearest.distance?side:nearest)
  return {edge,along:Math.round(along)}
}
/** Keep a label inside the desk, as close to its exit as the other labels allow. */
export function edgeLabelBox({edge,along}:DeskExit,w:number,h:number,occupied:Box[]):Box {
  const gap=8,side=edge==='left'||edge==='right',far=edge==='right'||edge==='bottom'
  const length=side?h:w,depth=side?w:h,span=side?HEIGHT:WIDTH,across=side?WIDTH:HEIGHT
  const alongLimit=span-length-gap,desired=clamp(along-length/2,gap,alongLimit)
  const boxAt=(a:number,d:number):Box=>{
    const cross=far?across-depth-d:d
    return side?{x:cross,y:a,w,h}:{x:a,y:cross,w,h}
  }
  const candidates=[desired,...occupied.flatMap(box=>{
    const start=side?box.y:box.x,size=side?box.h:box.w
    return [start-length-gap,start+size+gap]
  })].map(value=>clamp(value,gap,alongLimit)).sort((a,b)=>Math.abs(a-desired)-Math.abs(b-desired))
  for(let d=gap;d+depth<=across-gap;d+=depth+gap)for(const a of candidates){
    const box=boxAt(a,d)
    if(!occupied.some(other=>box.x+box.w+gap>other.x&&other.x+other.w+gap>box.x&&box.y+box.h+gap>other.y&&other.y+other.h+gap>box.y))return box
  }
  return boxAt(desired,gap)
}
export const calm=()=>matchMedia('(prefers-reduced-motion:reduce)').matches
/** Plays the slide from where it was let go to where the node now stands. */
export function slide(node:HTMLElement,dx:number,dy:number) {
  if(calm()||Math.hypot(dx,dy)<2)return
  node.animate([{translate:-dx+'px '+-dy+'px'},{translate:'0px 0px'}],{duration:520,easing:'cubic-bezier(.12,.75,.25,1)'})
}
/** Sends a node flying past the edge, then removes it. */
export function flyOff(node:HTMLElement,box:Box,to:{x:number;y:number},edge?:DeskExit['edge']) {
  let dx=to.x-box.x,dy=to.y-box.y
  if(Math.hypot(dx,dy)<60){
    const fallback=edge??(box.x+box.w/2<WIDTH/2?'left':'right')
    dx=fallback==='left'?-box.w:fallback==='right'?box.w:0
    dy=fallback==='top'?-box.h:fallback==='bottom'?box.h:edge?0:40
  }
  const done=()=>node.remove()
  if(calm()){done();return}
  node.animate([{translate:'0px 0px',rotate:'0deg'},{translate:dx+'px '+dy+'px',rotate:(dx<0?-24:24)+'deg',opacity:.4}],
    {duration:380,easing:'cubic-bezier(.2,.6,.5,1)'}).finished.then(done,done)
}
