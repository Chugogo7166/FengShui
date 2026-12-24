import { furniture } from '../data/loader'
import type { Level, Pose } from '../data/schemas'
import { BoardIndex, initialBoard } from '../engine/board'
import { edgeLine, openingEdges, opposite, pointKey, rect, sides, step } from '../engine/geometry'
import { spriteUrl } from './sprites'

/** One colour a room, the same as its tab in the notebook. */
export const roomTints: Record<string,string> = {
  entryway: '#fbe9ac', living: '#cfeee6', bedroom: '#e2d9f3', kitchen: '#fcdcc7', bathroom: '#d3e8f8', study: '#dcefcd',
}
const pictures = new Map<string,Promise<HTMLImageElement | undefined>>()
function picture(url: string) {
  let known = pictures.get(url)
  if (!known) {
    const image = new Image()
    image.src = url
    known = image.decode().then(() => image,() => undefined)
    pictures.set(url,known)
  }
  return known
}
type Options = { width: number; height: number; tint?: boolean; pad?: number; paper?: string }
/** Draws a small copy of a level's opening board. `done` settles when the furniture is on it too. */
export function levelPicture(level: Level, { width, height, tint, pad = 14, paper }: Options) {
  const canvas = document.createElement('canvas')
  canvas.width = width; canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas unavailable')
  const index = new BoardIndex(level,initialBoard(level),furniture), { cols, rows } = level.grid
  const homeCells = rect(0,0,cols,rows).filter(cell => index.room(cell))
  if (!homeCells.length) return { canvas, done: Promise.resolve() }
  const [left,top] = [0,1].map(axis => Math.min(...homeCells.map(cell => cell[axis])))
  const [right,bottom] = [0,1].map(axis => Math.max(...homeCells.map(cell => cell[axis])) + 1)
  const c = Math.min((width - pad * 2) / (right - left),(height - pad * 2) / (bottom - top))
  const line = ([x1,y1,x2,y2]: number[], color: string, size: number) => {
    ctx.strokeStyle = color; ctx.lineWidth = size; ctx.beginPath(); ctx.moveTo(x1,y1); ctx.lineTo(x2,y2); ctx.stroke()
  }
  if (paper) { ctx.fillStyle = paper; ctx.fillRect(0,0,width,height) }
  ctx.lineCap = 'round'
  ctx.translate((width - (right + left) * c) / 2,(height - (bottom + top) * c) / 2)
  for (const cell of homeCells) {
    const [x,y] = cell
    ctx.fillStyle = tint ? roomTints[index.room(cell)!] ?? '#fffdf6' : '#fffdf6'
    ctx.fillRect(x * c,y * c,c + .5,c + .5)
    ctx.strokeStyle = '#b9a88a66'; ctx.lineWidth = .8; ctx.strokeRect(x * c,y * c,c,c)
    if (index.beams.has(pointKey(cell))) { ctx.fillStyle = '#c6473d2e'; ctx.fillRect(x * c,y * c,c,c) }
  }
  const ink = Math.max(1.6,c * .11)
  for (const cell of homeCells) for (const side of sides) if (index.solid([...cell,side])) line(edgeLine([...cell,side],c),'#33291f',ink)
  for (const opening of index.apertures) {
    const edges = openingEdges(opening), [x1,y1] = edgeLine(edges[0],c), [,,x2,y2] = edgeLine(edges[edges.length - 1],c)
    if (opening.kind === 'window') { line([x1,y1,x2,y2],'#1c6f73',ink * 1.3); line([x1,y1,x2,y2],'#7ad4d0',ink * .7); continue }
    line([x1,y1,x2,y2],'#fffdf6',ink * 1.4)
    const [hx,hy,ex,ey] = opening.hinge === 'start' ? [x1,y1,x2,y2] : [x2,y2,x1,y1]
    const [dx,dy] = step([0,0],opening.kind === 'entry' || opening.swing !== 'out' ? opposite(opening.side) : opening.side), reach = opening.len * c
    const from = Math.atan2(ey - hy,ex - hx)
    let turn = Math.atan2(dy,dx) - from
    if (turn > Math.PI) turn -= Math.PI * 2
    if (turn < -Math.PI) turn += Math.PI * 2
    ctx.fillStyle = '#f6b98855'
    ctx.beginPath(); ctx.moveTo(hx,hy); ctx.arc(hx,hy,reach,from,from + turn,turn < 0); ctx.closePath(); ctx.fill()
    line([hx,hy,hx + dx * reach,hy + dy * reach],'#c87b4d',ink * .8)
  }
  const furnish = async () => {
    const items = [...index.items].sort((a,b) => Number(a.def.layer === 'overhead') - Number(b.def.layer === 'overhead'))
    const images = await Promise.all(items.map(item => picture(spriteUrl(item.def.sprite) ?? '')))
    for (const [i,{ def, pose }] of items.entries()) {
      const image = images[i], w = def.cells[0].length * c, h = def.cells.length * c, flat = pose.r % 2 === 1
      if (!image) continue
      ctx.save()
      ctx.translate(pose.x * c + (flat ? h : w) / 2,pose.y * c + (flat ? w : h) / 2)
      ctx.rotate((pose as Pose).r * Math.PI / 2)
      ctx.drawImage(image,-w / 2,-h / 2,w,h)
      ctx.restore()
    }
  }
  return { canvas, done: tint ? Promise.resolve() : furnish() }
}
