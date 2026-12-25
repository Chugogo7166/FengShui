import { z } from 'zod'
import { coordinate, rotation } from '../data/schemas'
import { platform } from '../platform'
import type { Gain, LevelSave } from './session'

const levelSave = z.object({
  cleared: z.boolean(),
  board: z.object({
    items: z.record(z.string(),z.object({ x: z.number().int().nonnegative(), y: z.number().int().nonnegative(), r: rotation })),
    openings: z.record(z.string(), coordinate),
    loose: z.record(z.string(),z.object({ x: z.number(), y: z.number(), r: rotation })).optional(),
    thrown: z.array(z.string()).optional(),
    thrownAt: z.record(z.string(),z.object({ edge:z.enum(['left','right','top','bottom']), along:z.number().nonnegative() })).optional().catch(undefined),
  }),
  memos: z.array(z.object({ id: z.string(), x: z.number(), y: z.number() })).max(4),
})
/** Coins for passing another player's level. Each one pays once, so replaying it cannot be farmed. */
export const coinPrize = 100
const ids = z.array(z.string()).catch([])
/** How many levels have paid out. One met on Steam is listed twice: under its number there and under its own name. */
const prizes = (visited: string[]) => {
  const numbers = visited.filter(id => /^\d+$/.test(id)).length
  return Math.max(numbers,visited.length - numbers)
}
/** One unreadable level or field must not cost the player the rest of their progress. */
export const progressSchema = z.object({
  version: z.literal(1),
  levels: z.record(z.string(),z.unknown()).transform(levels => Object.fromEntries(Object.entries(levels).flatMap(([id,value]) => {
    const result = levelSave.safeParse(value)
    return result.success ? [[id,result.data as LevelSave]] : []
  }))),
  coins: z.number().int().nonnegative().optional().catch(undefined),
  /** Levels by other players that have already paid out, under every id they are known by. */
  visited: ids,
  /** Levels this player has handed out. Clearing one never pays, even after its draft is gone. */
  made: ids,
  /** Levels the player no longer wants to see on the board. */
  hidden: ids,
}).transform(saved => ({ ...saved, coins: saved.coins ?? prizes(saved.visited) * coinPrize }))
export const languages = ['zh-Hant','zh-Hans','en'] as const
const settings = z.object({
  language: z.enum(languages), textSize: z.number().min(1).max(1.4),
  drawing:z.object({grid:z.boolean(),names:z.boolean(),facing:z.boolean(),fortune:z.boolean(),access:z.boolean(),faults:z.boolean()}).default({grid:true,names:false,facing:false,fortune:false,access:false,faults:true}),
  /** Whether furniture turns its front to the room when it is dragged against a wall. */
  faceRoom: z.boolean().default(true),
  seen: z.array(z.string()).default([]),
  music: z.number().min(0).max(1), sound: z.number().min(0).max(1),
})
function read<T>(schema: z.ZodType<T,unknown>, key: string): T | undefined {
  try {
    const result = schema.safeParse(JSON.parse(platform.read(key) ?? 'null'))
    if (result.success) return result.data
  } catch { /* Unreadable saves start fresh. */ }
}
export const progress = read(progressSchema,'progress') ?? progressSchema.parse({ version: 1, levels: {} })
export function saveLevel(id: string, value: LevelSave) {
  progress.levels[id] = value
  return keep()
}
const keep = () => platform.write('progress',JSON.stringify(progress))
export function claimLevel(id: string) {
  if (!progress.made.includes(id)) progress.made.push(id)
  return keep()
}
export function hideLevel(id: string) { progress.hidden.push(id); keep() }
export function showHidden() { progress.hidden = []; keep() }
/** A level shared both on Steam and as a code goes by two ids; having passed it under one of them is enough. */
export function earnCoins(...names: string[]): Gain & { unsaved?: boolean } {
  const { coins: from, visited } = progress, unknown = [...new Set(names)].filter(name => !visited.includes(name))
  if (!unknown.length) return { from, to: from }
  const paid = names.some(name => visited.includes(name))
  // Another name of a level that has paid is remembered too, so that meeting it under that name alone pays nothing.
  Object.assign(progress,{ coins: paid ? from : from + coinPrize, visited: [...visited,...unknown] })
  if (keep()) return { from, to: progress.coins }
  Object.assign(progress,{ coins: from, visited })
  return paid ? { from, to: from } : { from, to: from, unsaved: true }
}
export const preferences = read(settings,'settings') ?? {
  language: (/^en/i.test(platform.language()) ? 'en' : /^zh-(CN|SG|Hans)/i.test(platform.language()) ? 'zh-Hans' : 'zh-Hant') as 'en' | 'zh-Hans' | 'zh-Hant',
  textSize: 1, seen: [] as string[], drawing:{grid:true,names:false,facing:false,fortune:false,access:false,faults:true}, music: 0.5, sound: 0.7, faceRoom: true,
}
export function savePreferences() { platform.write('settings',JSON.stringify(preferences)) }
