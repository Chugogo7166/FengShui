// Draws a home from nothing, clears it, hands it over as a code, and lets another player clear it for coins.
import assert from 'node:assert/strict'
import { access, mkdir } from 'node:fs/promises'
import { chromium } from 'playwright-core'

const chrome='C:/Program Files/Google/Chrome/Application/chrome.exe'
const executablePath=process.env.FENGSHUI_CHROME??(await access(chrome).then(()=>chrome,()=>undefined))
const browser=await chromium.launch({executablePath,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
const cell=68,sheet=[518,252]
async function player(){
  const page=await browser.newPage({locale:'zh-TW',viewport:{width:1920,height:1080}}),errors=[]
  page.setDefaultTimeout(6000)
  page.on('pageerror',error=>errors.push(String(error)))
  await page.goto(process.env.FENGSHUI_TEST_URL??'http://127.0.0.1:5173')
  const drag=async(from,to)=>{
    await page.mouse.move(...from);await page.mouse.down()
    await page.mouse.move((from[0]+to[0])/2,(from[1]+to[1])/2,{steps:3});await page.mouse.move(...to,{steps:3})
    // A quick release is a throw, so hold still first.
    await page.waitForTimeout(110);await page.mouse.up()
  }
  const middle=async locator=>{const box=await locator.boundingBox();return [box.x+box.width/2,box.y+box.height/2]}
  const board=async()=>{const box=await page.locator('.trial .board-surface').boundingBox();return [box.x,box.y]}
  return {
    page,errors,drag,middle,
    button:(name,exact=true)=>page.getByRole('button',{name,exact}),
    at:([left,top],x,y)=>[left+x*cell,top+y*cell],
    stored:key=>page.evaluate(key=>JSON.parse(localStorage.getItem('fengshui:'+key)??'null'),key),
    // The sofa starts away from every wall; pushing it to the north wall clears the level.
    async clear(){
      const from=await board(),sofa=page.locator('.trial .furniture-target[aria-label="雙人沙發"]')
      const [first,last]=[await sofa.first().boundingBox(),await sofa.last().boundingBox()]
      await drag([(first.x+last.x+cell)/2,(first.y+last.y+cell)/2],[from[0]+2*cell,from[1]+cell])
      await drag(await middle(page.locator('.trial .furniture-photo, .trial .tray button').first()),[from[0]+2*cell,from[1]+4.5*cell])
      await page.screenshot({path:'reports/editor/cleared.png'})
      await page.locator('.trial .send').click()
    },
  }
}
try{
  const maker=await player(),{page,button,drag,middle}=maker,on=(x,y)=>maker.at(sheet,x,y)
  const draft=async()=>(await maker.stored('drafts'))[0]
  const step=n=>page.locator('.editor-steps .tip').nth(n-1).click()
  await button('社群創作').click()
  assert.equal(await page.locator('.pin-card').count(),6)
  await button('製作委託').click()

  // Rooms: a fresh sheet, one room by hand, then undo and redo.
  await button('製圖選單').click();await button('換張白紙').click();await page.locator('dialog[open]').last().getByRole('button',{name:'換張白紙'}).click()
  await page.locator('.paint-pot').first().click()
  await drag(on(1.5,1.5),on(8.5,7.5))
  assert.deepEqual((await draft()).level.grid,{cols:8,rows:7})
  await button('臥室',false).first().click()
  await drag(on(9.5,1.5),on(11.5,4.5))
  assert.equal((await draft()).level.rooms.length,2)
  await button('上一步').click();assert.equal((await draft()).level.rooms.length,1)
  await button('下一步').click();assert.equal((await draft()).level.rooms.length,2)

  // Doors and windows snap to the walls; a chosen one can be widened, dragged and removed.
  await step(2)
  await button('大門').first().click();await page.mouse.click(...on(5,7.9))
  await page.locator('.opening-tool.door').click();await page.mouse.click(...on(9,2.6))
  await page.locator('.opening-tool.window').click();await page.mouse.click(...on(7,1.1))
  let level=(await draft()).level
  assert.deepEqual([level.entry.side,level.doors.length,level.windows.length],['S',1,1])
  const wide=level.windows[0].len
  await button('加寬').click();assert.equal((await draft()).level.windows[0].len,wide+1)
  await drag(await middle(page.locator('.opening-target[aria-label="窗戶"]')),on(11,1.1))
  assert.notEqual((await draft()).level.windows[0].x,level.windows[0].x)
  const before=(await draft()).level.windows[0].x
  await button('往左移').click();assert.ok((await draft()).level.windows[0].x<before)
  await page.keyboard.press('ArrowRight');assert.equal((await draft()).level.windows[0].x,before)
  await button('拿掉').click();assert.equal((await draft()).level.windows.length,0)
  await button('上一步').click()
  await page.locator('.opening-tool.beam').click();await drag(on(1.5,6.5),on(3.5,6.5))
  assert.deepEqual((await draft()).level.beams.map(beam=>[beam.w,beam.h]),[[3,1]])

  // Furniture: dragged onto the plan, put on the shelf, turned, thrown away.
  await step(3)
  await drag(await middle(button('雙人沙發').or(button('三人沙發')).first()),on(4.5,4.5))
  await button('茶几').first().click()
  await drag(await middle(button('單人沙發').first()),on(7.5,3.5))
  level=(await draft()).level
  assert.deepEqual(level.tray.map(item=>Boolean(item.start)),[true,false,true])
  await button('↻ 旋轉').click()
  assert.equal((await draft()).level.tray[2].start.r,1)
  await button('往下移').click()
  assert.equal((await draft()).level.tray[2].start.y,level.tray[2].start.y+1)
  await drag(on(7.5,4.5),[1700,700])
  assert.equal((await draft()).level.tray.length,2)

  // Tips: the sofa rule is broken at the start, which is the point of the level.
  await step(4)
  await page.locator('.rule-row').first().click()
  assert.equal((await draft()).level.rules.length,1)

  await step(5)
  await page.locator('.title-input').fill('考官的客廳');await page.getByLabel('委託人',{exact:true}).fill('測試員')
  await page.getByLabel('家裡的煩惱').fill('沙發浮在半空中，\n坐著不踏實。');await page.getByLabel('作者').fill('阿測');await page.getByLabel('作者').blur()
  assert.equal(await page.locator('.chore-list .done').count(),5)
  await button('試玩看看',false).click()
  await maker.clear()
  await page.locator('dialog[open]').getByRole('button',{name:'回製圖桌'}).click()
  assert.equal(await page.locator('.chore-list .done').count(),6)
  await button('發布委託',false).click()
  await page.waitForFunction(()=>document.querySelector('.level-code')?.value.startsWith('FS1-'))
  const code=await page.locator('.level-code').inputValue()

  // Another player.
  const guest=await player()
  await guest.button('社群創作').click();await guest.button('輸入關卡碼').click()
  await guest.page.getByLabel('關卡碼',{exact:true}).fill('FS1-broken');await guest.button('貼上佈告欄').click()
  await guest.page.getByText('這份關卡讀不出來',{exact:false}).waitFor()
  await guest.page.getByLabel('關卡碼',{exact:true}).fill(code);await guest.button('貼上佈告欄').click()
  await guest.page.getByText('阿測 出題',{exact:false}).last().waitFor()
  await guest.button('接下委託').click()
  await guest.page.locator('.letter').getByText('坐著不踏實',{exact:false}).waitFor()
  await guest.clear()
  await guest.page.locator('.commission-complete').waitFor()
  const purse=await guest.stored('progress')
  assert.equal(purse.coins,100)
  assert.equal(Object.values(purse.levels).filter(save=>save.cleared&&!save.community).length>0,true)

  // The maker gets nothing for their own level, even once its draft is gone.
  await page.keyboard.press('Escape');await button('製圖選單').click();await button('存檔離開').click()
  await button('我的作品').click();await page.locator('.pin-card').first().click();await button('刪除草稿').click()
  await page.locator('dialog[open]').last().getByRole('button',{name:'刪除草稿',exact:true}).click()
  assert.deepEqual(await maker.stored('drafts'),[])
  await button('輸入關卡碼').click();await page.getByLabel('關卡碼',{exact:true}).fill(code);await button('貼上佈告欄').click()
  await button('接下委託').click();await maker.clear();await page.locator('.commission-complete').waitFor()
  assert.equal((await maker.stored('progress'))?.coins??0,0)
  await page.locator('.commission-complete .complete-button').first().click()

  // A level the player does not want to see leaves the board until it is called back; the search answers while typing.
  await button('我的作品').click();await button('大家的').click()
  await page.waitForFunction(()=>document.querySelectorAll('.pin-card').length>1)
  const total=await page.locator('.pin-card strong').allTextContents()
  // The samples on a board without Steam are not the work of a player: they promise no coins.
  assert.equal(await page.locator('.pin-card[data-id^="sample-"]').count()>0,true)
  assert.equal(await page.locator('.pin-card[data-id^="sample-"] .pin-coins').count(),0)
  await page.locator('.pin-card').last().click();await button('不想看到').click()
  await page.waitForFunction(name=>![...document.querySelectorAll('.pin-card strong')].some(node=>node.textContent===name),total.at(-1))
  await button('放回藏起來的',false).click()
  await page.getByRole('searchbox').pressSequentially(total.at(-1),{delay:20})
  await page.waitForFunction(()=>document.querySelectorAll('.pin-card').length===1)
  assert.equal(await page.getByRole('searchbox').evaluate(node=>node===document.activeElement),true)
  assert.deepEqual([...maker.errors,...guest.errors],[])
  console.log('A home was drawn, cleared, shared as a code and cleared by another player for 100 coins.')
}catch(error){
  await mkdir('reports/editor',{recursive:true})
  const pages=browser.contexts().flatMap(context=>context.pages())
  await Promise.all(pages.map((page,i)=>page.screenshot({path:'reports/editor/failed-'+(i+1)+'.png'})))
  throw error
}finally{await browser.close()}
