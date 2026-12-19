import type { Level } from '../data/schemas'
import { migrateLevel } from '../data/validation'
import { platform } from '../platform'

export type Draft = {
  id:string; title:string; author:string; description:string; goal:string;
  level:Level; updated:number; publicCopy?:Level; plays:number; subscribed:boolean; steamId?:string; steamPublished?:boolean;
}
export function drafts():Draft[] {
  try {
    const records:unknown=JSON.parse(platform.read('drafts')??'[]')
    if(!Array.isArray(records))return []
    return records.flatMap((record:unknown)=>{
      if(!record||typeof record!=='object')return []
      const d=record as Draft
      if(typeof d.id!=='string'||typeof d.title!=='string')return []
      try{return [{...d,level:migrateLevel(d.level),publicCopy:d.publicCopy?migrateLevel(d.publicCopy):undefined}]}
      catch{return []}
    })
  }catch{return []}
}
export function storeDraft(draft:Draft) {
  return platform.write('drafts',JSON.stringify([...drafts().filter(d=>d.id!==draft.id),draft]))
}
export function removeDraft(id:string) {
  return platform.write('drafts',JSON.stringify(drafts().filter(d=>d.id!==id)))
}
