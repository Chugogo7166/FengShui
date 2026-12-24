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
  edges: z.record(id, z.array(edge)), useSide: z.array(direction), tags: z.array(id), sprite: id, hint: key,
}).refine(item => Object.values(item.edges).flat().every(([x, y]) => item.cells[y]?.[x] === 'X'))

const selector = z.union([z.object({ tag: id }), z.object({ id })])
const sight = z.enum(['entry', 'doors', 'doorways'])
const primitive = z.discriminatedUnion('type', [
  z.object({ type: z.literal('notAdjacent'), a: selector, b: selector, diagonalOk: z.boolean().default(true), acrossWall: z.boolean().default(false), edge: id.optional() }),
  z.object({ type: z.literal('notUnder'), a: selector }),
  z.object({ type: z.literal('backAgainstWall'), a: selector, edge: id, tallOk: z.boolean().default(false) }),
  z.object({ type: z.literal('notInSight'), a: selector, from: sight.optional(), edge: id.optional(), b: selector.optional(), openings: z.enum(['entry', 'doors', 'doorways', 'windows']).optional() }),
  z.object({ type: z.literal('facing'), a: selector, edge: id, awayFrom: sight.optional(), towardOpen: z.boolean().optional() }),
  z.object({ type: z.literal('placeAt'), a: selector }),
  z.object({ type: z.literal('notInZone'), a: selector, zone: z.union([id, z.literal('center')]) }),
  z.object({ type: z.literal('keepClear'), a: selector, openings: z.enum(['windows', 'doorways']), maxHeight: z.boolean().optional(), safeDistance: natural.default(1) }),
  z.object({ type: z.literal('reachable'), a: selector }),
])
type Primitive = z.infer<typeof primitive>
export type Check = Primitive | { type: 'allOf' | 'anyOf'; checks: Check[] } | { type: 'not'; check: Check }
const check: z.ZodType<Check> = z.lazy(() => z.union([
  primitive,
  z.object({ type: z.enum(['allOf', 'anyOf']), checks: z.array(check).min(1) }),
  z.object({ type: z.literal('not'), check }),
]))
const omen = z.object({ name: key, omen: key })
export const ruleSchema = z.object({
  id, room: id, bad: omen, good: omen, check, highlight: id,
  notebook: z.object({ page: id, order: positive, diagram: key, where: key, how: key, ok: key, master: key }),
})
export const levelSchema = z.object({
  id, version: z.literal(1), title: key, drawingNo: z.string(), floor: z.string(),
  grid: z.object({ cols: positive.max(40), rows: positive.max(30) }), north: z.literal('up'),
  rooms: z.array(z.object({ id, label: key, cells: region, labelAt: z.tuple([z.number(), z.number()]).optional() })), blocked: region,
  entry: opening, doors: z.array(movable.extend({ swing: z.enum(['in', 'out']) })),
  windows: z.array(movable),
  beams: z.array(z.object({ x: natural, y: natural, w: positive, h: positive })),
  wealthSpot: z.union([coordinate, z.literal('auto')]),
  fixed: z.array(placement), tray: z.array(z.object({ furniture: id, instance: id.optional(), start: pose.optional(), optional: z.boolean().optional() })),
  rules: z.array(id), checkpoints: z.array(z.object({ id, label: key, focus: id.optional(), rules: z.array(id).min(1) })),
  requireAccess: z.boolean(),
  coins: positive.optional().describe('Coins awarded on the first clear. Most levels give none.'),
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
