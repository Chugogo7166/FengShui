// The developers' side: leaving the layout editor for the place it showed, and the cheats.
// Numbers as arguments run only those cases, as often as they are given: `4 4 4` runs the fourth three times.
import assert from 'node:assert/strict'
import { access, mkdir, readFile } from 'node:fs/promises'
import { chromium } from 'playwright-core'

const chrome='C:/Program Files/Google/Chrome/Application/chrome.exe'
const executablePath=process.env.FENGSHUI_CHROME??(await access(chrome).then(()=>chrome,()=>undefined))
const browser=await chromium.launch({executablePath,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
const base=process.env.FENGSHUI_TEST_URL??'http://127.0.0.1:5173/',out='reports/design-review/devtools'
await mkdir(out,{recursive:true})
const level=async id=>JSON.parse(await readFile('data/levels/home/'+id+'.json','utf8'))
const solved=async id=>{
  const {solution}=await level(id)
  return {cleared:true,memos:[],board:{items:Object.fromEntries(solution.items.map(({furniture,...pose})=>[furniture,pose])),openings:solution.openings??{}}}
}
const empty={cleared:true,memos:[],board:{items:{},openings:{}}}
const began=Date.now(),step=name=>console.log('ok',((Date.now()-began)/1000).toFixed(0)+'s',name)
/** A page of its own for each case, so that the cases can run side by side. */
async function visit(levels,run){
  const context=await browser.newContext({locale:'zh-TW',viewport:{width:1280,height:720}}),page=await context.newPage(),errors=[]
  page.setDefaultTimeout(20000)
  page.on('pageerror',error=>errors.push(error.message))
  await page.addInitScript(levels=>{
    if(!localStorage.getItem('fengshui:progress'))localStorage.setItem('fengshui:progress',JSON.stringify({version:1,levels}))
  },levels)
  const layer=id=>page.locator('[data-layout-id="'+id+'"]'),window=id=>page.locator('dialog[data-layout-surface="'+id+'"][open]')
  const button=name=>page.getByRole('button',{name,exact:true})
  const settled=()=>page.waitForFunction(()=>!document.querySelector('.screen-entering'))
  const edit=async()=>{await button('調整版面').click();await page.frameLocator('iframe').locator('[data-layout-surface]').first().waitFor()}
  const leave=()=>button('返回遊戲').click()
  /** Back in the game, whose address says nothing of the way it came. */
  const back=async()=>{await page.locator('.dev-tools:popover-open').waitFor();await settled();assert.equal(new URL(page.url()).search,'')}
  try{
    await run({page,layer,window,button,settled,edit,leave,back,open:async(address='')=>{await page.goto(base+address);if(!address)await layer('S01.start').waitFor()}})
  }catch(error){
    console.log('failed at',page.url(),page.frames().slice(1).map(frame=>frame.url()),errors)
    await page.screenshot({path:out+'/failed.png'}).catch(()=>{})
    throw error
  }
  assert.deepEqual(errors,[])
  await context.close()
}
const cases=[
  ()=>visit({'home-001':empty,'home-002':empty},async({page,layer,window,button,settled,edit,leave,back,open})=>{
    await open()
    await layer('S01.start').click()
    await layer('S02.home').click()
    await page.locator('.list-tabs button').nth(2).click()
    await edit();await leave();await back()
    assert.equal(await page.locator('.list-tabs button').nth(2).evaluate(node=>node.classList.contains('active')),true)
    step('the level list comes back on the same page')
    await page.locator('.list-tabs button').first().click()
    await page.locator('.level-row').nth(2).click()
    await layer('S04.submit').waitFor();await settled()
    await page.keyboard.press('m')
    await window('S06').waitFor()
    await layer('S06.settings').click()
    await window('S08').waitFor();await settled()
    await edit();await leave();await back()
    await window('S06').waitFor();await window('S08').waitFor()
    assert.equal(await page.locator('.level-screen').getAttribute('data-layout-level'),'home-003')
    step('a level comes back with its windows open')
    await page.keyboard.press('Escape');await page.keyboard.press('Escape')
    await page.locator('.board-surface canvas').waitFor()
    await layer('S04.submit').click()
    await window('S04.review').waitFor();await settled()
    await edit();await leave();await back()
    await window('S04.review').waitFor()
    step('so does the marking of a plan that has not passed')
  }),
  ()=>visit({},async({page,layer,window,button,edit,leave,back,open})=>{
    await open('?layout')
    const scene=page.getByLabel('預覽情境'),notice=page.locator('.layout-leaving[open]')
    const choose=async(id,selector)=>{await scene.selectOption(id);await page.frameLocator('iframe').locator(selector).waitFor()}
    await choose('level','[data-layout-id="S04.submit"]')
    await leave()
    await notice.waitFor()
    await page.screenshot({path:out+'/leave.png'})
    await button('留在編輯器').click()
    await notice.waitFor({state:'detached'})
    assert.equal(await notice.count(),0)
    assert.equal(await scene.inputValue(),'level')
    step('a locked level cannot be entered from the editor, and leaving can be called off')
    await choose('completeCoins','dialog[data-layout-surface="S04.complete"]')
    await leave();await notice.waitFor()
    await button('回到主選單').click()
    await layer('S01.start').waitFor();await back()
    step('going on leads to the main menu')
    await open('?layout')
    await choose('credits','dialog[data-layout-surface="S09"]')
    await leave();await back();await window('S09').waitFor()
    step('the credits open over the title')
  }),
  async()=>visit({'home-001':await solved('home-001'),'home-002':await solved('home-002')},async({page,window,edit,leave,back,open})=>{
    await open('?layout')
    const scene=page.getByLabel('預覽情境')
    await scene.selectOption('completeAgain')
    await page.frameLocator('iframe').locator('dialog[data-layout-surface="S04.complete"]').waitFor()
    await leave();await back()
    await window('S04.complete').waitFor()
    step('a level that has passed comes back to its result')
    await page.goto(base+'?layout')
    await scene.selectOption('failed')
    await page.frameLocator('iframe').locator('dialog[data-layout-surface="S04.review"]').waitFor()
    await leave()
    await page.locator('.layout-leaving[open]').waitFor()
    step('but not to a failed marking')
  }),
  ()=>visit({},async({page,layer,button,settled,edit,leave,back,open})=>{
    await open()
    await layer('S01.community').click()
    await page.locator('.pin-card').first().click()
    await button('接下委託').click()
    const game=page.locator('.trial .level-screen')
    await game.waitFor();await settled()
    const id=await game.getAttribute('data-layout-post')
    await edit();await leave();await back()
    await game.waitFor()
    assert.equal(await game.getAttribute('data-layout-post'),id)
    step('another player\'s level comes back')
    await open()
    await layer('S01.community').click()
    await page.locator('.board-create').click()
    await page.locator('.editor-screen').waitFor();await settled()
    await page.keyboard.press('3')
    const draft=await page.locator('.editor-screen').getAttribute('data-layout-draft')
    await edit();await leave();await back()
    assert.equal(await page.locator('.editor-screen').getAttribute('data-step'),'furniture')
    step('the level editor comes back on the same step')
    assert.ok(draft)
  }),
  ()=>visit({},async({page,layer,button,settled,back,open})=>{
    await open()
    const shortcuts=async()=>{
      const [layout,cheats]=await page.locator('.dev-tools').evaluate(node=>[...node.children].map(child=>({
        rect:child.getBoundingClientRect().toJSON(),writing:getComputedStyle(child).writingMode,align:getComputedStyle(child).textAlign,
      })))
      assert.ok(cheats.rect.top>=layout.rect.bottom,'the cheats are below the layout button')
      assert.equal(cheats.rect.right,layout.rect.right,'the right edges are aligned')
      assert.equal(cheats.writing,'horizontal-tb')
      assert.equal(cheats.align,'right')
      return layout.rect
    }
    await shortcuts()
    await button('金手指').click()
    await page.locator('dialog.cheats[open]').waitFor()
    await page.screenshot({path:out+'/cheats.png'})
    await button('解鎖所有關卡').click()
    await button('瀏覽關卡開局').click()
    const slide=page.locator('.cheat-slide .level-screen'),caption=page.locator('.cheat-caption')
    await slide.waitFor()
    assert.match(await caption.innerText(),/^1 \/ 100/)
    await button('下一關 →').click()
    await page.waitForFunction(()=>document.querySelector('.cheat-slide .level-screen')?.dataset.layoutLevel==='home-002')
    await page.locator('.cheat-slide canvas').waitFor()
    await page.waitForTimeout(900)
    await page.screenshot({path:out+'/slides.png'})
    await page.keyboard.press('ArrowRight')
    await page.waitForFunction(()=>document.querySelector('.cheat-slide .level-screen')?.dataset.layoutLevel==='home-003')
    await page.locator('.cheat-controls input').fill('77')
    await page.waitForFunction(()=>document.querySelector('.cheat-slide .level-screen')?.dataset.layoutLevel==='home-077')
    assert.equal(await page.locator('.cheat-slide .level-screen').count(),1)
    const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('fengshui:progress')).levels)
    assert.deepEqual(saved,{},'looking at levels leaves no trace')
    step('the slides show every level as it opens')
    await button('進入這關').click()
    await page.locator('dialog').first().waitFor({state:'detached'})
    await layer('S04.submit').waitFor();await settled()
    assert.equal(await page.locator('.level-screen').getAttribute('data-layout-level'),'home-077')
    const layout=await shortcuts(),toolbar=await layer('S04.tools').boundingBox()
    assert.ok(layout.top>=toolbar.y+toolbar.height,'the shortcuts leave the toolbar clear')
    await button('遊戲選單').click()
    await page.getByRole('dialog',{name:'遊戲選單',exact:true}).waitFor()
    await page.keyboard.press('Escape')
    step('and lead into it once all levels are unlocked')
    await page.goto(base)
    await layer('S01.start').click();await layer('S02.home').click()
    await page.locator('.level-row').first().waitFor()
    assert.equal(await page.locator('.level-row:disabled').count(),0)
    await button('金手指').click()
    await button('解鎖所有關卡').click()
    assert.ok(await page.locator('.level-row:disabled').count()>0)
    step('unlocking can be undone, and the list follows at once')
  }),
]
try{
  // Three pages at a time: more starve the software renderer and turn slowness into failures.
  const asked=process.argv.slice(2).map(number=>cases[number-1]),queue=asked.length?asked:[...cases]
  await Promise.all([1,2,3].map(async()=>{for(let next;next=queue.shift();)await next()}))
}finally{await browser.close()}
