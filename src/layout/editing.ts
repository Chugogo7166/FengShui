import type { Layout, Placement } from './schema'

export type Axis = 'x' | 'y'
export type Bounds = Record<Axis,number> & { width:number; height:number }
export const extent = (box:Bounds, axis:Axis) => axis==='x'?box.width:box.height
export const anchors = (box:Bounds,axis:Axis) => [box[axis],box[axis]+extent(box,axis)/2,box[axis]+extent(box,axis)]
export const clampOffset = (value:number) => Math.max(-3840,Math.min(3840,Math.round(value)))

export function snapAxis(delta:number, values:number[], targets:number[], grid:number, tolerance:number) {
  const guide = targets.flatMap(position=>values.map(value=>({position, correction:position-value-delta})))
    .reduce<{position:number;correction:number}|undefined>((best,next)=>
      Math.abs(next.correction)<=tolerance&&(!best||Math.abs(next.correction)<Math.abs(best.correction))?next:best,undefined)
  if(guide)return {delta:delta+guide.correction,guide:guide.position}
  return {delta:grid?Math.round((values[0]+delta)/grid)*grid-values[0]:delta,guide:undefined}
}

export function layoutEntries(layout:Layout) {
  const entries = new Map<string, Placement>()
  for(const [id,item] of Object.entries(layout.elements))entries.set(id,item)
  for(const [surface,items] of Object.entries(layout.decorations))
    for(const item of items)entries.set(surface+' / @'+item.id,item)
  return entries
}
