import { readdir, readFile, writeFile, mkdir } from 'node:fs/promises'
const strings = JSON.parse(await readFile('data/i18n/zh-Hant.json','utf8'))
const table = value => String(value).replaceAll('\t',' ').replaceAll('\n',' ')
const formats = {
  furniture: { header: ['id','name','hint','cells','element','tags'], row: v => [v.id,strings[v.name],strings[v.hint],v.cells.join('/'),v.element,v.tags.join(',')] },
  rules: { header: ['id','bad','good','where','how','ok','master'], row: v => [v.id,strings[v.bad.name],strings[v.good.name],...['where','how','ok','master'].map(key=>strings[v.notebook[key]])] },
}
await mkdir('dist/catalog',{recursive:true})
for (const [dir,{header,row}] of Object.entries(formats)) {
  const records = await Promise.all((await readdir('data/'+dir)).filter(name=>name.endsWith('.json')).map(async name=>JSON.parse((await readFile('data/'+dir+'/'+name,'utf8')).replace(/^\uFEFF/,''))))
  await writeFile('dist/catalog/'+dir+'.tsv',[header,...records.map(row)].map(values=>values.map(table).join('\t')).join('\n')+'\n','utf8')
}
