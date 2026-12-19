import { campaignsSchema, furnitureSchema, levelSchema, ruleSchema } from './schemas'
import type { Furniture, Level, Rule } from './schemas'
import campaignsJson from '../../data/campaigns.json'

const load = <T extends { id: string }>(files: Record<string,unknown>, schema: { parse(value: unknown): T }) =>
  Object.fromEntries(Object.values(files).map(value => { const record = schema.parse(value); return [record.id,record] }))
export const furniture = load<Furniture>(import.meta.glob('../../data/furniture/*.json',{ eager: true, import: 'default' }),furnitureSchema)
export const rules = load<Rule>(import.meta.glob('../../data/rules/*.json',{ eager: true, import: 'default' }),ruleSchema)
export const levels = load<Level>(import.meta.glob('../../data/levels/*/*.json',{ eager: true, import: 'default' }),levelSchema)
export const campaigns = campaignsSchema.parse(campaignsJson)
