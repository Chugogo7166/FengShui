/** Letting go of something on the desk: it slides on, comes to rest, or leaves the screen. */
import { HEIGHT, WIDTH } from './stage'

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
export const calm=()=>matchMedia('(prefers-reduced-motion:reduce)').matches
/** Plays the slide from where it was let go to where the node now stands. */
export function slide(node:HTMLElement,dx:number,dy:number) {
  if(calm()||Math.hypot(dx,dy)<2)return
  node.animate([{translate:-dx+'px '+-dy+'px'},{translate:'0px 0px'}],{duration:520,easing:'cubic-bezier(.12,.75,.25,1)'})
}
/** Sends a node flying past the edge, then removes it. */
export function flyOff(node:HTMLElement,box:Box,to:{x:number;y:number}) {
  let dx=to.x-box.x,dy=to.y-box.y
  if(Math.hypot(dx,dy)<60){dx=box.x+box.w/2<WIDTH/2?-box.w:box.w;dy=40}
  const done=()=>node.remove()
  if(calm()){done();return}
  node.animate([{translate:'0px 0px',rotate:'0deg'},{translate:dx+'px '+dy+'px',rotate:(dx<0?-24:24)+'deg',opacity:.4}],
    {duration:380,easing:'cubic-bezier(.2,.6,.5,1)'}).finished.then(done,done)
}
