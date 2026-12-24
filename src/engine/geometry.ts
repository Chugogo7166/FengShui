import type { Direction, Edge, Furniture, Opening, Point, Pose, Region } from '../data/schemas'

export const sides = ['N', 'E', 'S', 'W'] as const
export const offsets: Point[] = [[0,-1],[1,0],[0,1],[-1,0]]
export const opposite = (side: Direction) => sides[(sides.indexOf(side) + 2) % 4]
export const turn = (side: Direction, r: number) => sides[(sides.indexOf(side) + r) % 4]
export const pointKey = ([x, y]: Point) => x + ',' + y
export const same = (a: Point, b: Point) => a[0] === b[0] && a[1] === b[1]
export function step([x, y]: Point, side: Direction): Point {
  const [dx, dy] = offsets[sides.indexOf(side)]
  return [x + dx, y + dy]
}
export function rect(x: number, y: number, width: number, height: number): Point[] {
  return Array.from({ length: width * height }, (_, i) => [x + i % width, y + Math.floor(i / width)])
}
export function regionCells(region: Region): Point[] {
  const cells: Point[] = []
  for (const [y, row] of region.entries()) {
    if (typeof row === 'string') {
      for (let x = 0; x < row.length; x++) if (row[x] === 'X') cells.push([x, y])
    } else cells.push(...rect(...row))
  }
  return cells
}
export function transform([x, y]: Point, pose: Pose, w: number, h: number): Point {
  const points: Point[] = [[x,y], [h-1-y,x], [w-1-x,h-1-y], [y,w-1-x]]
  const [dx, dy] = points[pose.r]
  return [pose.x + dx, pose.y + dy]
}
export function footprint(item: Furniture, pose: Pose) {
  return regionCells(item.cells).map(point => transform(point, pose, item.cells[0].length, item.cells.length))
}
export function furnitureEdges(item: Furniture, pose: Pose, name: string): Edge[] {
  return (item.edges[name] ?? []).map(([x,y,side]) =>
    [...transform([x,y], pose, item.cells[0].length, item.cells.length), turn(side, pose.r)])
}
export function openingEdges(opening: Opening): Edge[] {
  return Array.from({ length: opening.len }, (_, i) =>
    [opening.x + ('NS'.includes(opening.side) ? i : 0), opening.y + ('EW'.includes(opening.side) ? i : 0), opening.side])
}
export function edgeKey([x, y, side]: Edge) {
  return side === 'N' ? 'h' + x + ',' + y : side === 'S' ? 'h' + x + ',' + (y + 1)
    : side === 'W' ? 'v' + x + ',' + y : 'v' + (x + 1) + ',' + y
}
/** Where an edge runs when tiles are `size` wide. */
export function edgeLine([x,y,side]: Edge, size: number): [number,number,number,number] {
  const l=x*size,t=y*size,r=l+size,b=t+size
  return side==='N'?[l,t,r,t]:side==='S'?[l,b,r,b]:side==='W'?[l,t,l,b]:[r,t,r,b]
}
