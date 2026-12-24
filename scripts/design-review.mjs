// Screenshots of the designed screens, one page per flow so they run side by side.
// node scripts/design-review.mjs <folder> [flow…]
import fs from 'node:fs/promises'
import { chromium } from 'playwright-core'

const [name='baseline',...only]=process.argv.slice(2)
const url=process.env.FENGSHUI_TEST_URL??'http://127.0.0.1:5173/'
const out='reports/design-review/'+name
const chrome='C:/Program Files/Google/Chrome/Application/chrome.exe'
const path=process.env.FENGSHUI_CHROME??(await fs.access(chrome).then(()=>chrome,()=>undefined))
const id=n=>'home-'+String(n).padStart(3,'0')
const cleared=n=>JSON.stringify({version:1,coins:360,visited:[],levels:Object.fromEntries(Array.from({length:n},(_,i)=>[id(i+1),{cleared:true,board:{items:{},openings:{}},memos:[]}]))})
const text=(page,name)=>page.getByRole('button',{name,exact:typeof name==='string'})
const list=async page=>{
  await text(page,'開始遊戲').click()
  await text(page,'居家').click()
}
const level=async(page,name)=>{
  await list(page)
  await text(page,name).click()
  await page.locator('.board-surface canvas').waitFor()
}
const flows={
  async S01(page,shot){await shot('S01');await text(page,'開始遊戲').hover();await shot('S01-hover')},
  async S02(page,shot){await text(page,'開始遊戲').click();await shot('S02');await text(page,'居家').hover();await shot('S02-hover')},
  async S03(page,shot){await list(page);await shot('S03');await text(page,/02.*廚居有序/).hover();await shot('S03-hover')},
  async S04(page,shot){await level(page,/02.*廚居有序/);await shot('S04');await page.mouse.move(960,1060);await page.keyboard.press('1');await page.waitForTimeout(900);await shot('S04-memo')},
  async S05(page,shot){
    await level(page,/02.*廚居有序/)
    await text(page,'學徒筆記').click();await shot('S05-index')
    await page.getByRole('dialog').getByRole('button',{name:/水火/}).last().click();await shot('S05-page')
    await text(page,'下一頁').click();await text(page,'下一頁').click();await shot('S05-page2')
  },
  async S06(page,shot){await level(page,/02.*廚居有序/);await text(page,'遊戲選單').click();await text(page,'回到遊戲').hover();await shot('S06')},
}
flows.S10=async(page,shot)=>{
  await text(page,'社群創作').click();await shot('S10')
  await text(page,'製作委託').click();await shot('S14-rooms')
  await page.locator('.editor-steps .tip').nth(1).click();await shot('S14-openings')
  await page.locator('.editor-steps .tip').nth(2).click();await shot('S14-furniture')
  await page.locator('.editor-steps .tip').nth(3).click();await page.locator('.rule-row').first().hover();await shot('S14-rules')
  await page.locator('.editor-steps .tip').nth(4).click();await shot('S14-publish')
}
flows.letter=async(page,shot)=>{await level(page,/01.*一室好風水/);await page.waitForTimeout(700);await shot('S04-letter')}
flows.done=async(page,shot)=>{for(const state of ['complete','completeAgain','completeCoins']){
  await page.goto(page.url().split('?')[0]+'?layout-preview='+state);await page.locator('.commission-complete').waitFor();await page.waitForTimeout(1900);await shot(state)
}}
const browser=await chromium.launch({executablePath:path,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
try {
  await fs.mkdir(out,{recursive:true})
  const failures=await Promise.all(Object.entries(flows).filter(([key])=>!only.length||only.includes(key)).map(async([key,flow])=>{
    const context=await browser.newContext({locale:'zh-TW',viewport:{width:1920,height:1080}})
    const page=await context.newPage(),errors=[]
    page.setDefaultTimeout(30000)
    page.on('pageerror',e=>errors.push(key+': '+e.message))
    await page.addInitScript(saved=>localStorage.setItem('fengshui:progress',saved),cleared(['S02','S03'].includes(key)?4:key==='letter'?0:1))
    const shot=async file=>{
      await page.waitForFunction(()=>!document.querySelector('.screen-entering,.splash'))
      await page.addStyleTag({content:'.layout-open{display:none!important}'})
      await page.waitForTimeout(450)
      await page.evaluate(()=>document.fonts.ready)
      await page.screenshot({path:out+'/'+file+'.jpg',quality:90})
    }
    try{
      await page.goto(url)
      await text(page,'開始遊戲').waitFor()
      await flow(page,shot)
    }catch(error){errors.push(key+': '+error.message)}
    return errors
  }))
  if(failures.flat().length)throw Error(failures.flat().join('\n'))
} finally {
  await browser.close()
}
