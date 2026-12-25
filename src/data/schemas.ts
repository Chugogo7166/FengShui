import { z } from 'zod'

const id = z.string().regex(/^[a-z][a-z0-9_-]*$/)
const key = z.string().min(1)
const integer = z.number().int()
const natural = integer.nonnegative()
const positive = integer.positive()
export const direction = z.enum(['N', 'E', 'S', 'W'])
export const rotation = z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)])
export const coordinate = z.tuple([natural, natural])
const rect = z.tuple([natural, natural, positive, positive])
const mask = z.array(z.string().regex(/^[X.]+$/)).min(1).refine(rows =>
  rows.every(row => row.length === rows[0].length) && rows.some(row => row.includes('X')))
const region = z.union([z.array(rect), mask])
const edge = z.tuple([natural, natural, direction])
const pose = z.object({ x: natural, y: natural, r: rotation })
const placement = pose.extend({ furniture: id })
const opening = z.object({ x: natural, y: natural, side: direction, len: positive.default(1), hinge: z.enum(['start','end']).optional() })
const movable = opening.extend({ id, movable: z.boolean().default(false) })
export const furnitureSchema = z.object({
  id, name: key, room: z.array(id), cells: mask, element: id, tall: z.boolean(),
  layer: z.enum(['floor','overhead']).default('floor').describe('Overhead pieces hang above the floor and may share tiles with floor pieces.'),
  mount: z.boolean().default(false).describe('The back must sit on a solid wall wherever the piece is placed.'),
  edges: z.record(id, z.array(edge)), useSide: z.array(direction), tags: z.array(id), sprite: id, hint: key,
}).refine(item => Object.values(item.edges).flat().every(([x, y]) => item.cells[y]?.[x] === 'X'))

const selector = z.union([z.object({ tag: id }), z.object({ id })])
/** Which openings a check looks at. A door belongs to both rooms it joins. */
const openingSelector = z.union([
  z.enum(['entry', 'doors', 'doorways', 'windows']),
  z.object({ kind: z.enum(['entry', 'door', 'window']), room: id.optional(), side: direction.optional() }),
])
export type OpeningSelector = z.infer<typeof openingSelector>
const primitive = z.discriminatedUnion('type', [
  z.object({ type: z.literal('notAdjacent'), a: selector, b: selector, diagonalOk: z.boolean().default(true), acrossWall: z.boolean().default(false), edge: id.optional() }),
  z.object({ type: z.literal('notUnder'), a: selector, by: selector.optional().describe('Overhead furniture to keep clear of; beams when absent.') }),
  z.object({ type: z.literal('backAgainstWall'), a: selector, edge: id }),
  z.object({ type: z.literal('notBacking'), a: selector, edge: id, rooms: z.array(id).min(1) }),
  z.object({ type: z.literal('notInSight'), a: selector, from: openingSelector.optional(), edge: id.optional(), b: selector.optional(), through: id.optional(),
    openings: openingSelector.optional(), softBlocker: selector.optional(), sameRoom: z.boolean().optional().describe('Openings seen through a doorway into another room do not count.'), wide: z.boolean().default(false).describe('Also look along slanted lines, not only straight ahead.') }),
  z.object({ type: z.literal('openingsApart'), from: openingSelector, to: openingSelector, shared: z.boolean().optional().describe('Also fails when one opening is both.') }),
  z.object({ type: z.literal('faces'), a: selector, edge: id, b: selector }),
  z.object({ type: z.literal('touching'), a: selector, edge: id, b: selector }),
  z.object({ type: z.literal('notOppositeEntry'), a: selector, edge: id }),
  z.object({ type: z.literal('placeAt'), a: selector }),
  z.object({ type: z.literal('notInZone'), a: selector, zone: id.describe('A room id, or center, south or entrance.'), radius: positive.default(2) }),
  z.object({ type: z.literal('keepClear'), a: selector, openings: openingSelector, maxHeight: z.boolean().optional(), safeDistance: natural.default(1), beside: z.boolean().optional().describe('Also the tiles next to the opening along its wall.') }),
  z.object({ type: z.literal('frontClear'), a: selector, edge: id }),
  z.object({ type: z.literal('notSameWall'), a: selector, b: selector }),
  z.object({ type: z.literal('absent'), a: selector }),
  z.object({ type: z.literal('reachable'), a: selector }),
])
export type Primitive = z.infer<typeof primitive>
export type Check = Primitive | { type: 'allOf' | 'anyOf'; checks: Check[] } | { type: 'not'; check: Check }
const check: z.ZodType<Check> = z.lazy(() => z.union([
  primitive,
  z.object({ type: z.enum(['allOf', 'anyOf']), checks: z.array(check).min(1) }),
  z.object({ type: z.literal('not'), check }),
]))
const roomSchema = z.object({ id, label: key, cells: region, labelAt: z.tuple([z.number(), z.number()]).optional() })
const doorSchema = movable.extend({ swing: z.enum(['in', 'out']) })
const beamSchema = z.object({ x: natural, y: natural, w: positive, h: positive })
const spot = z.number()
/** One small plan. Anything left out comes from the example around it. */
const pane = z.object({
  items: z.array(z.tuple([id, natural, natural, rotation])).default([]),
  rooms: z.record(id, z.array(rect)).optional(), entry: opening.optional(),
  doors: z.array(doorSchema).optional(), windows: z.array(movable).optional(), beams: z.array(beamSchema).optional(),
  arrows: z.array(z.tuple([spot, spot, spot, spot])).optional(),
  bars: z.array(z.tuple([spot, spot, spot, spot])).optional(),
  zone: z.tuple([spot, spot, spot, spot]).optional(),
  note: z.tuple([spot, spot, key]).optional(), check: z.tuple([spot, spot]).optional(),
})
export type Pane = z.infer<typeof pane>
export const ruleSchema = z.object({
  id, room: id, order: positive, check,
  example: pane.omit({ items: true }).extend({ cols: positive.max(12), rows: positive.max(10), bad: pane, good: pane }),
})
/** The teacher's slip holds this many tips. */
export const maxRules = 9
export const levelSchema = z.object({
  id, version: z.literal(1), title: key, brief: z.object({ client: key, text: key }).optional(), drawingNo: z.string(), floor: z.string(),
  grid: z.object({ cols: positive.max(40), rows: positive.max(30) }), north: z.literal('up'),
  rooms: z.array(roomSchema), blocked: region,
  entry: opening, doors: z.array(doorSchema),
  windows: z.array(movable),
  beams: z.array(beamSchema),
  wealthSpot: z.union([coordinate, z.literal('auto')]),
  fixed: z.array(placement), tray: z.array(z.object({ furniture: id, instance: id.optional(), start: pose.optional(), optional: z.boolean().optional(),
    choice: id.optional().describe('Pieces with the same choice are alternatives: exactly one goes on the plan.') })),
  rules: z.array(id).max(maxRules),
  requireAccess: z.boolean(),
  solution: z.object({ items: z.array(placement), openings: z.record(id, coordinate).optional() }).optional(),
})
export const campaignsSchema = z.object({
  categories: z.array(z.object({ id, label: key, levels: z.array(id), tabSize: positive, total: positive, comingSoon: z.boolean().optional() })),
  unlock: z.literal('sequential'),
})
export type Furniture = z.infer<typeof furnitureSchema>
export type Rule = z.infer<typeof ruleSchema>
export type Level = z.infer<typeof levelSchema>
export type Direction = z.infer<typeof direction>
export type Pose = z.infer<typeof pose>
export type Point = z.infer<typeof coordinate>
export type Opening = z.infer<typeof opening>
export type Edge = [number, number, Direction]
export type Region = z.infer<typeof region>
