import { campaignsSchema, furnitureSchema, levelSchema, ruleSchema } from './schemas'
import type { Furniture, Level, Rule } from './schemas'
import campaignsJson from '../../data/campaigns.json'

type Schema<T> = { safeParse(value: unknown): { success: true; data: T } | { success: false; error: Error } }
/** Reads every valid record. A bad one is reported and left out, so it cannot stop the game from starting. */
export function parseRecords<T extends { id: string }>(files: Record<string,unknown>, schema: Schema<T>, errors: string[]): Record<string,T> {
  return Object.fromEntries(Object.entries(files).flatMap(([file,value]) => {
    const result = schema.safeParse(value)
    if (result.success) return [[result.data.id,result.data]]
    errors.push(file + ': ' + result.error.message)
    return []
  }))
}
/** Problems found while reading the bundled data; `npm run validate` fails on any. */
export const rejected: string[] = []
export const furniture = parseRecords<Furniture>(import.meta.glob('../../data/furniture/*.json',{ eager: true, import: 'default' }),furnitureSchema,rejected)
export const rules = parseRecords<Rule>(import.meta.glob('../../data/rules/*.json',{ eager: true, import: 'default' }),ruleSchema,rejected)
export const levels = parseRecords<Level>(import.meta.glob('../../data/levels/*/*.json',{ eager: true, import: 'default' }),levelSchema,rejected)
for (const [id,level] of Object.entries(levels)) {
  const missing = [...[...level.tray,...level.fixed].map(item => item.furniture).filter(item => !furniture[item]),...level.rules.filter(rule => !rules[rule])]
  if (!missing.length) continue
  delete levels[id]
  rejected.push(id + ': unknown ' + missing.join(', '))
}
for (const problem of rejected) console.error('Game data skipped: ' + problem)
export const campaigns = campaignsSchema.parse(campaignsJson)
