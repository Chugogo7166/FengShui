import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import { Converter } from 'opencc-js'

const convert = Converter({ from: 'tw', to: 'cn' })
const languages = ['zh-Hant','zh-Hans','en']
const records = Object.fromEntries(languages.map(language => [language,{}]))
const missing = Object.fromEntries(languages.map(language => [language,[]]))
const tables = (await readdir('data/source')).filter(name=>name.endsWith('.tsv')).sort()
const source = (await Promise.all(tables.map(async name=>(await readFile('data/source/'+name,'utf8')).replace(/^\uFEFF/,'').trimEnd().split(/\r?\n/).slice(1)))).flat()
const keys = new Set()
for (const [line, row] of source.entries()) {
  const [key,,traditional,simplified,english] = row.split('\t').map(value => value.trim())
  if (!key || keys.has(key) || !traditional) throw new Error('Invalid text row ' + (line+2))
  keys.add(key)
  for (const [index, text] of [traditional,simplified || convert(traditional),english].entries()) {
    const lang = languages[index]
    if (text) records[lang][key] = text
    else missing[lang].push(key)
  }
}
await mkdir('data/i18n',{recursive:true})
for (const language of languages) {
  await writeFile('data/i18n/'+language+'.json',JSON.stringify(records[language],null,2)+'\n')
  console.log(language + ': ' + missing[language].length + ' missing')
  for (const key of missing[language]) console.log('  ' + key)
}
