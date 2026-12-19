import { describe, expect, test } from 'vitest'
import { campaigns, furniture, levels, rules } from '../src/data/loader'
import { verifyLevel } from '../src/data/validation'
import messages from '../data/i18n/zh-Hant.json'
import simplified from '../data/i18n/zh-Hans.json'
import english from '../data/i18n/en.json'
import { readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'

describe('official data',()=>{
  for(const level of Object.values(levels))test(level.id,()=>expect(verifyLevel(level,furniture,rules)).toEqual([]))
  test('campaign level ids and dictionary coverage',()=>{
    const ids=campaigns.categories.flatMap(c=>c.levels)
    expect(new Set(ids)).toEqual(new Set(Object.keys(levels)))
    expect(ids).toHaveLength(new Set(ids).size)
    const keys=new Set(Object.keys(messages))
    const has=(key:string)=>expect(keys.has(key),key).toBe(true)
    for(const item of Object.values(furniture)){has(item.name);has(item.hint)}
    for(const rule of Object.values(rules)){
      has(rule.bad.name);has(rule.bad.omen);has(rule.good.name);has(rule.good.omen)
      for(const field of ['where','how','ok','master'] as const)has(rule.notebook[field])
    }
    for(const level of Object.values(levels)){
      has(level.title)
      for(const r of level.rooms)has(r.label)
      for(const cp of level.checkpoints)has(cp.label)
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
