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

export const union = (boxes:Bounds[]):Bounds => {
  const x=Math.min(...boxes.map(box=>box.x)),y=Math.min(...boxes.map(box=>box.y))
  return {x,y,width:Math.max(...boxes.map(box=>box.x+box.width))-x,height:Math.max(...boxes.map(box=>box.y+box.height))-y}
}

/** Start position of each box along the axis, in the given order, so that the gaps between them are equal. */
export function distribute(boxes:Bounds[], axis:Axis, gap?:number) {
  if(!boxes.length)return []
  const span=union(boxes)
  const spacing=gap??(extent(span,axis)-boxes.reduce((sum,box)=>sum+extent(box,axis),0))/Math.max(1,boxes.length-1)
  let start=span[axis]
  return boxes.map(box=>{const value=start;start+=extent(box,axis)+spacing;return value})
}

export const encloses = (outer:Bounds, inner:Bounds) =>
  inner.x>=outer.x&&inner.y>=outer.y&&inner.x+inner.width<=outer.x+outer.width&&inner.y+inner.height<=outer.y+outer.height

export const fromCorners = (ax:number, ay:number, bx:number, by:number):Bounds =>
  ({x:Math.min(ax,bx),y:Math.min(ay,by),width:Math.abs(bx-ax),height:Math.abs(by-ay)})

export type View = { zoom:number; x:number; y:number }
export const zoomLimits = [0.25, 8] as const
/** Screen sizes the editor can preview at their real pixel count, in physical pixels. */
export const previewSizes = { qhd:[2560,1440], uhd:[3840,2160] } as const satisfies Record<string,readonly [number,number]>
/**
 * Scale that fits a preview screen of the given physical size into a box of fitWidth CSS pixels,
 * and the CSS size the preview document must have so that it covers that many physical pixels.
 */
export function previewFit(physical:readonly [number,number], fitWidth:number, pixelRatio:number) {
  const width=physical[0]/pixelRatio,height=physical[1]/pixelRatio
  return {width,height,scale:fitWidth>0?fitWidth/width:1}
}
export const isFitted = (view:View) => Math.abs(view.zoom-1)<1e-3&&Math.abs(view.x)<0.5&&Math.abs(view.y)<0.5

/** Zooms by factor while the point (px, py), in the viewport's untransformed coordinates, stays under the pointer. */
export function zoomAround(view:View, factor:number, px:number, py:number, max:number=zoomLimits[1]):View {
  const zoom=Math.min(max,Math.max(zoomLimits[0],view.zoom*factor))
  const ratio=zoom/view.zoom
  return {zoom,x:px-(px-view.x)*ratio,y:py-(py-view.y)*ratio}
}

/** Angle in whole degrees, kept within -180..180 and optionally snapped to a step. */
export function normalizeAngle(degrees:number, step=0) {
  const snapped=step?Math.round(degrees/step)*step:Math.round(degrees)
  return ((snapped%360)+540)%360-180
}
