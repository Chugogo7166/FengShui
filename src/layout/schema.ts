import { z } from 'zod'

const id = z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,95}$/)
const asset = z.string().regex(/^[a-z0-9][a-z0-9-]{0,95}\.(png|webp|jpg)$/)
const offset = z.number().int().min(-3840).max(3840)
const size = z.number().int().min(1).max(3840)
const placement = z.object({
  x: offset, y: offset, width: size.optional(), height: size.optional(),
  image: asset.optional(), order: z.number().int().min(0).max(999).optional(),
  rotation: z.number().int().min(-360).max(360).optional(),
  scale: z.number().int().min(1).max(1000).optional(),
  opacity: z.number().int().min(0).max(100).optional(),
  flipX: z.boolean().optional(), flipY: z.boolean().optional(),
}).strict()
export const layoutSchema = z.object({
  version: z.literal(1),
  elements: z.record(id, placement),
  decorations: z.record(id, z.array(placement.extend({
    id, image: asset, width: size, height: size,
  })).max(100)),
}).strict()
export type Layout = z.infer<typeof layoutSchema>
export type Placement = z.infer<typeof placement>
