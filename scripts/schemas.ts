import { mkdir, writeFile } from 'node:fs/promises'
import { z } from 'zod'
import { campaignsSchema, furnitureSchema, levelSchema, ruleSchema } from '../src/data/schemas'

await mkdir('schemas',{recursive:true})
for(const [id,schema] of Object.entries({furniture:furnitureSchema,rule:ruleSchema,level:levelSchema,campaigns:campaignsSchema})) {
  const json=z.toJSONSchema(schema,{io:'input',unrepresentable:'any'})
  await writeFile('schemas/'+id+'.schema.json',JSON.stringify(json,null,2)+'\n')
}
