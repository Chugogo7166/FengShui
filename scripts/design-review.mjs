import fs from 'node:fs/promises'
import { chromium } from 'playwright-core'

const name=process.argv[2]??'baseline'
const url=process.env.FENGSHUI_TEST_URL??'http://127.0.0.1:5173/'
const out='reports/design-review/'+name
const chrome='C:/Program Files/Google/Chrome/Application/chrome.exe'
const path=process.env.FENGSHUI_CHROME??(await fs.access(chrome).then(()=>chrome,()=>undefined))
const browser=await chromium.launch({executablePath:path,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
try {
  await fs.mkdir(out,{recursive:true})
  const page=await browser.newPage({locale:'zh-TW',viewport:{width:1920,height:1080}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.addInitScript(()=>{
    localStorage.setItem('fengshui:progress',JSON.stringify({version:1,levels:{'home-001':{cleared:true,board:{items:{},openings:{}},memos:[]}}}))
  })
  await page.addInitScript(()=>addEventListener('DOMContentLoaded',()=>document.head.insertAdjacentHTML('beforeend','<style>.layout-shortcut,.layout-editor-shortcut,[data-layout-shortcut]{display:none!important}</style>')))
  const shot=async id=>{
    await page.locator('.screen-entering').waitFor({state:'detached'}).catch(()=>{})
    await page.waitForFunction(()=>!document.querySelector('.screen-entering,.splash'))
    await page.waitForTimeout(350)
    await page.evaluate(()=>document.fonts.ready)
    await page.screenshot({path:out+'/'+id+'.jpg',quality:90})
    console.log(id)
  }
  await page.goto(url)
  await page.getByRole('button',{name:'開始遊戲',exact:true}).waitFor()
  await shot('S01')
  await page.getByRole('button',{name:'開始遊戲',exact:true}).hover()
  await shot('S01-hover')
  await page.getByRole('button',{name:'開始遊戲',exact:true}).click()
  await shot('S02')
  await page.getByRole('button',{name:'居家',exact:true}).click()
  await shot('S03')
  await page.getByRole('button',{name:/02.*廚居有序/}).click()
  await page.locator('.board-surface canvas').waitFor()
  await page.waitForTimeout(650)
  await shot('S04')
  await page.mouse.move(960,1060)
  await page.keyboard.press('1')
  await page.waitForTimeout(3200)
  await shot('S04-memo')
  await page.getByRole('button',{name:'學徒筆記',exact:true}).click()
  await shot('S05-index')
  await page.getByRole('button',{name:/水火相沖.*水火相濟/}).click()
  await shot('S05-page')
  await page.getByRole('dialog').getByRole('button',{name:'關閉',exact:true}).click()
  await page.getByRole('button',{name:'遊戲選單',exact:true}).click()
  await page.getByRole('button',{name:'回到遊戲',exact:true}).hover()
  await shot('S06')
  if(errors.length)throw Error(errors.join('\n'))
} finally {
  await browser.close()
}
