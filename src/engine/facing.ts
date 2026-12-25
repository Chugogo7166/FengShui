import type { Direction, Furniture, Point, Pose } from '../data/schemas'
import type { BoardIndex } from './board'
import { footprint, pointKey, step, turn } from './geometry'

const rotations = [0,1,2,3] as const
/**
 * The side of a piece that belongs against a wall, before it is turned: the headboard of a bed, otherwise the back of
 * what is used from the front or hangs on a wall. Pieces that stand well either way have none, and neither has a desk:
 * which of its sides goes to the wall is what the rules of the study ask.
 */
export function wallSide({ edges: { head, back, gaze }, mount, useSide }: Furniture): Direction | undefined {
  if (head?.length) return head[0][2]
  const side = back?.[0]?.[2]
  return side && !gaze && (mount || useSide.length && !useSide.includes(side)) ? side : undefined
}
/**
 * How a piece held over the plan, with its middle at `centre` in tiles, comes to stand against the wall it touches: its
 * back to the wall and its front to the room. `undefined` when it touches no wall, or could not be used or placed there.
 */
export function facingRoom(index: BoardIndex, id: string, def: Furniture, [cx,cy]: Point, r: Pose['r']): Pose | undefined {
  const back = wallSide(def), middle: Point = [Math.floor(cx),Math.floor(cy)]
  if (!back || !index.room(middle)) return
  const size = (r: number): Point => r % 2 ? [def.cells.length,def.cells[0].length] : [def.cells[0].length,def.cells.length]
  const held = size(r)
  const options = rotations.flatMap(r => {
    const side = turn(back,r), axis = 'NS'.includes(side) ? 1 : 0, far = 'ES'.includes(side)
    let cell = middle
    while (!index.boundary([...cell,side])) cell = step(cell,side)
    const wall = cell[axis] + Number(far), push = held[axis] / 2 - Math.abs([cx,cy][axis] - wall)
    // Snapped to tiles, the piece in hand does not reach this wall.
    if (push <= -.5) return []
    const spans = size(r)
    const pose = [0,-1,1].map((shift): Pose => {
      const at = [Math.round(cx - spans[0] / 2) + shift,Math.round(cy - spans[1] / 2) + shift]
      at[axis] = far ? wall - spans[axis] : wall
      return { x: at[0], y: at[1], r }
    }).find(pose => {
      const cells = footprint(def,pose), own = new Set(cells.map(pointKey)), rim = cells.filter(cell => !own.has(pointKey(step(cell,side))))
      return !index.placement(id,def,pose) && rim.filter(cell => index.boundary([...cell,side])).length * 2 >= rim.length &&
        (!def.useSide.length || index.accessPoints({ id, def, pose, cells }).length > 0)
    })
    return pose ? [{ pose, push }] : []
  })
  // The way it is held comes first, then the wall it is pressed against the most.
  return options.sort((a,b) => Number(b.pose.r === r) - Number(a.pose.r === r) || b.push - a.push)[0]?.pose
}
