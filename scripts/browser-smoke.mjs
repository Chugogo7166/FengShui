// Plays the first two levels with buttons and keys only, and opens the game at every size it is sold for.
import assert from 'node:assert/strict'
import { mkdir, access, readFile } from 'node:fs/promises'
import { chromium } from 'playwright-core'

const windows='C:/Program Files/Google/Chrome/Application/chrome.exe'
const executablePath=process.env.FENGSHUI_CHROME??(await access(windows).then(()=>windows,()=>undefined))
const json=async path=>JSON.parse((await readFile(path,'utf8')).replace(/^\uFEFF/,''))
const text=await json('data/i18n/zh-Hant.json'),level=id=>json('data/levels/home/'+id+'.json')
const server=process.env.FENGSHUI_TEST_URL??'http://127.0.0.1:5173'
const browser=await chromium.launch({executablePath,args:['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
await mkdir('dist/smoke',{recursive:true})

async function open(viewport,cleared=[],extra={}){
  const context=await browser.newContext({viewport,locale:'zh-TW',...extra}),page=await context.newPage(),failures=[]
  page.setDefaultTimeout(20000)
  page.on('pageerror',error=>failures.push(error.message))
  if(cleared.length)await page.addInitScript(ids=>{
    if(!localStorage.getItem('fengshui:progress'))localStorage.setItem('fengshui:progress',JSON.stringify({version:1,levels:Object.fromEntries(ids.map(id=>[id,{cleared:true,board:{items:{},openings:{}},memos:[]}]))}))
  },cleared)
  await page.goto(server)
  const button=(name,exact=true)=>page.getByRole('button',{name,exact})
  return {page,button,failures,
    list:async()=>{await button('開始遊戲').click();await button('居家').click()},
    ready:async()=>{await page.locator('.board-surface canvas').waitFor();await page.waitForFunction(()=>!document.querySelector('.screen-entering'))},
    saved:()=>page.evaluate(()=>JSON.parse(localStorage.getItem('fengshui:progress')))}
}
/** Empties the plan, then rebuilds the level's own answer without dragging anything. */
async function solve({page,button},{solution,doors,windows}){
  const placed=page.locator('.furniture-target[tabindex="0"]')
  while(await placed.count()){
    await placed.first().press('Enter')
    await page.locator('.floating-tools').getByRole('button',{name:'收起來',exact:true}).click()
  }
  for(const [id,to] of Object.entries(solution.openings??{})){
    const all=[...doors,...windows],opening=all.find(item=>item.id===id),kind=doors.includes(opening)?'房門':'窗戶'
    const axis='NS'.includes(opening.side)?0:1,steps=to[axis]-[opening.x,opening.y][axis]
    await page.keyboard.press('d')
    await button(kind).nth((doors.includes(opening)?doors:windows).indexOf(opening)).click()
    for(let i=0;i<Math.abs(steps);i++)await button(steps<0?/前一格/:/下一格/,false).click()
    await button('完成').click()
  }
  for(const item of solution.items){
    const name=text['furniture.'+item.furniture.replace(/-\d+$/,'')]
    await page.locator('.tray').getByRole('button',{name,exact:true}).first().press('Enter')
    for(let i=0;i<item.r;i++)await page.locator('.hand-tools').getByRole('button',{name:'↻ 旋轉',exact:true}).click()
    await button('放在第 '+(item.x+1)+' 欄、第 '+(item.y+1)+' 列').press('Enter')
  }
  await button('完稿送審',false).click()
}
async function first(){
  const game=await open({width:1920,height:1080}),{page,button,saved}=game
  await game.list()
  assert.equal(await button(/02.*廚居有序/).isDisabled(),true)
  await button(/01.*一室好風水/).click()
  await game.ready()
  const letter=page.locator('aside[data-layout-id="S04.letter"]'),envelope=button(/第一關/)
  const letterName=page.locator('[data-layout-id="S04.letterName"]')
  const settleLetter=()=>letter.evaluate(async node=>{await Promise.all(node.getAnimations().map(animation=>animation.finished))})
  await letter.waitFor();await settleLetter()
  assert.equal(await letter.getByRole('button').count(),0,'the letter has no close button')
  const start=await letter.boundingBox()
  await page.mouse.move(start.x+start.width*.8,start.y+start.height/2)
  await page.mouse.down()
  await page.mouse.move(start.x+start.width*.8+180,start.y+start.height/2+70)
  await page.waitForTimeout(120)
  await page.mouse.up()
  const moved=await letter.boundingBox()
  assert.ok(Math.abs(moved.x-start.x-180)<5,'the letter can be moved across the desk')
  await page.mouse.move(moved.x+moved.width*.9,moved.y+moved.height/2)
  await page.mouse.down()
  await page.mouse.move(5,moved.y+moved.height/2)
  const release=await letter.boundingBox()
  await page.mouse.up()
  await letter.waitFor({state:'hidden'})
  assert.equal(await envelope.getAttribute('aria-expanded'),'false')
  await letterName.locator('.tray-label').waitFor()
  assert.equal(await letterName.innerText(),'委託信')
  assert.equal(await letterName.getAttribute('data-edge'),'left')
  const tag=await letterName.boundingBox()
  assert.ok(tag.x<16&&Math.abs(tag.y+tag.height/2-release.y-release.height/2)<5,'the label stays where the letter crossed the edge')
  await letterName.press('Enter');await letter.waitFor();await settleLetter()
  await letterName.waitFor({state:'hidden'})
  assert.equal(await envelope.getAttribute('aria-expanded'),'true')
  assert.ok(Math.abs((await letter.boundingBox()).x-start.x)<2,'the name tag brings the letter back to its original place')
  await envelope.click();await letter.waitFor({state:'hidden'})
  assert.equal(await letterName.isVisible(),false,'folding the letter puts it in the envelope')
  await button('完稿送審',false).click();await button('回去修改').click()
  await button('學徒筆記').click();await page.locator('.index-row').first().click();await button('貼到桌面').click()
  await page.locator('.memo').waitFor()
  await page.reload();await game.list();await button(/01.*一室好風水/).click();await page.locator('.memo').waitFor()
  assert.equal(await letter.isVisible(),false,'the letter opens by itself only once')
  await game.ready()
  await solve(game,await level('home-001'))
  await page.locator('.complete-title').waitFor()
  assert.equal((await saved()).levels['home-001'].cleared,true)
  assert.equal((await saved()).coins??0,0,'official levels pay no coins')
  await button('下一關').click()
  await game.ready()
  assert.deepEqual(game.failures,[])
  return 'level 1 cleared with buttons and keys, on to level 2'
}
async function second(){
  const game=await open({width:1920,height:1080},['home-001']),{page,button}=game
  await game.list();await button(/02.*廚居有序/).click();await game.ready()
  await solve(game,await level('home-002'))
  await page.locator('.complete-title').waitFor()
  await page.getByRole('dialog',{name:'委託完成'}).getByRole('button',{name:'關閉',exact:true}).click()
  await button('遊戲選單').click()
  const menu=page.getByRole('dialog',{name:'遊戲選單'})
  await menu.getByRole('button',{name:'遊戲設定'}).click()
  await page.getByRole('dialog',{name:'設定',exact:true}).getByRole('button',{name:'關閉'}).click()
  await menu.getByRole('button',{name:'返回主選單'}).click()
  await button('回主選單').click()
  await button('開始遊戲').waitFor()
  assert.deepEqual(game.failures,[])
  return 'level 2 cleared with buttons and keys, back to the title'
}
async function size(width,height){
  const game=await open({width,height},['home-001']),{page,button}=game
  await game.list();await button(/02.*廚居有序/).click();await game.ready()
  const raster=await page.locator('.board-surface canvas').evaluate(node=>({w:node.width,css:node.getBoundingClientRect().width}))
  assert.ok(Math.abs(raster.w-raster.css)<=2,'the plan is drawn at screen resolution')
  await page.evaluate(()=>document.fonts.ready)
  await page.screenshot({path:'dist/smoke/'+width+'x'+height+'.jpg',type:'jpeg',quality:83})
  assert.deepEqual(game.failures,[])
  return width+'x'+height
}
/** A landscape phone: the 16:9 stage must fit the screen, not the page's overflow. */
async function phone(){
  const {page,button}=await open({width:844,height:390},[],{deviceScaleFactor:3,isMobile:true,hasTouch:true})
  await button('開始遊戲').waitFor()
  const box=await page.locator('.stage').boundingBox()
  assert.ok(box.x>=-1&&box.y>=-1&&box.x+box.width<=845&&box.y+box.height<=391,'stage fits the phone: '+JSON.stringify(box))
  await page.screenshot({path:'dist/smoke/phone-844x390.png'})
  return 'phone 844x390'
}
try{
  const jobs=[second,first,phone,...[[1920,1080],[2560,1440],[3840,2160],[1280,800]].map(([w,h])=>()=>size(w,h))]
  // Two pages at a time: more would starve the software renderer and turn slowness into failures.
  const worker=async()=>{for(let job;job=jobs.shift();)console.log(await job()+' OK')}
  await Promise.all([worker(),worker()])
}finally{await browser.close()}
