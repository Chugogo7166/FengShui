import { describe, expect, test } from 'vitest'
import { campaigns, furniture, levels, parseRecords, rejected, rules } from '../src/data/loader'
import { furnitureSchema, levelSchema } from '../src/data/schemas'
import { progressSchema } from '../src/state/progress'
import { verifyLevel } from '../src/data/validation'
import messages from '../data/i18n/zh-Hant.json'
import simplified from '../data/i18n/zh-Hans.json'
import english from '../data/i18n/en.json'
import { readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'

describe('damaged data',()=>{
  test('a bad record is reported and skipped, the rest still load',()=>{
    const errors:string[]=[]
    expect(Object.keys(parseRecords({'a.json':{id:'a'},'plant.json':furniture.plant},furnitureSchema,errors))).toEqual(['plant'])
    expect(errors).toHaveLength(1)
    expect(errors[0]).toContain('a.json')
  })
  test('a bad level save does not discard the others',()=>{
    const good={cleared:true,board:{items:{},openings:{}},memos:[]}
    expect(progressSchema.parse({version:1,levels:{'home-001':good,'home-002':{cleared:'yes'}}}).levels).toEqual({'home-001':good})
  })
})
describe('official data',()=>{
  test('every record is accepted',()=>expect(rejected).toEqual([]))
  for(const level of Object.values(levels))test(level.id,()=>expect(verifyLevel(level,furniture,rules)).toEqual([]))
  for(const file of readdirSync('data/community'))test('sample '+file,()=>{
    const {level}=JSON.parse(readFileSync(resolve('data/community',file),'utf8'))
    expect(verifyLevel(levelSchema.parse(level),furniture,rules)).toEqual([])
  })
  test('campaign level ids and dictionary coverage',()=>{
    const ids=campaigns.categories.flatMap(c=>c.levels)
    expect(new Set(ids)).toEqual(new Set(Object.keys(levels)))
    expect(ids).toHaveLength(new Set(ids).size)
    const keys=new Set(Object.keys(messages))
    const has=(key:string)=>expect(keys.has(key),key).toBe(true)
    for(const item of Object.values(furniture)){has(item.name);has(item.hint)}
    for(const rule of Object.values(rules))for(const field of ['label','bad','good','bad_caption','good_caption','tip','bad_omen','good_omen','subtitle','where','why','how','master','concept'])has('rule.'+rule.id+'.'+field)
    for(const level of Object.values(levels)){
      has(level.title)
      if(level.brief){has(level.brief.client);has(level.brief.text)}
      for(const r of level.rooms)has(r.label)
    }
    for(const cat of campaigns.categories)has(cat.label)
    for(const dict of [english,simplified])expect(new Set(Object.keys(dict))).toEqual(keys)
    const source=(dir:string):string[]=>readdirSync(dir,{withFileTypes:true}).flatMap(entry=>{
      const file=resolve(dir,entry.name)
      return entry.isDirectory()?source(file):entry.name.endsWith('.ts')? [readFileSync(file,'utf8')]:[]
    })
    for(const text of source('src'))for(const match of text.matchAll(/(?:\bt\(|\bbutton\(|\bmodal\([^,\n]+,|\bicon\([^,\n]+,)\s*['"]([a-zA-Z]+\.[a-zA-Z0-9]+(?:\.[a-zA-Z0-9]+)*)['"]/g))match[1].endsWith('.step') || has(match[1])
  })
})
