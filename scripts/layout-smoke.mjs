import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import { chromium } from 'playwright-core'

const base=process.env.FENGSHUI_TEST_URL??'http://127.0.0.1:5173/'
const chrome='C:/Program Files/Google/Chrome/Application/chrome.exe'
const executablePath=process.env.FENGSHUI_CHROME??await fs.access(chrome).then(()=>chrome,()=>undefined)
const browser=await chromium.launch({executablePath,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
const output='reports/design-review/layout'
const layoutPath='src/layout/layout.json'
const baseline=await fs.readFile(layoutPath,'utf8')
let savedText
let uploaded
try {
  await fs.mkdir(output,{recursive:true})
  const page=await browser.newPage({locale:'zh-TW',viewport:{width:1600,height:1000}})
  const errors=[]
  page.on('pageerror',error=>errors.push(error.message))
  await page.goto(base+'?layout')
  const frame=page.frameLocator('iframe')
  const submit=frame.locator('[data-layout-id="S04.submit"]')
  const object=page.getByLabel('元件',{exact:true})
  const scenario=page.getByLabel('預覽情境')
  const x=page.getByLabel('水平位移 X')
  const clipboard=frame.locator('[data-layout-id="S01.commissionBook"]')
  await clipboard.waitFor()
  await object.selectOption('S01.commissionBook')
  await x.fill('-36')
  await x.press('Tab')
  assert.equal(await clipboard.evaluate(node=>getComputedStyle(node).translate),'-36px')
  const menu=frame.getByRole('button',{name:'開始遊戲',exact:true})
  const start=await menu.boundingBox()
  await page.mouse.move(start.x+start.width/2,start.y+start.height/2)
  await page.mouse.down()
  await page.mouse.move(start.x+start.width/2+14,start.y+start.height/2+8,{steps:4})
  await page.mouse.up()
  assert.notEqual(await frame.locator('[data-layout-id="S01.start"]').evaluate(node=>getComputedStyle(node).translate),'none')
  const upload=async (name,asset='public/layout-art/complete-stamp.png')=>{
    const [chooser]=await Promise.all([page.waitForEvent('filechooser'),page.getByRole('button',{name,exact:true}).click()])
    await chooser.setFiles(asset)
  }
  await upload('新增裝飾圖')
  await frame.locator('[data-layout-decoration]').waitFor()
  await page.getByRole('button',{name:'刪除裝飾圖',exact:true}).click()
  await frame.locator('[data-layout-decoration]').waitFor({state:'detached'})
  await object.selectOption('S01.commissionBook')
  await upload('換圖','assets/ui/title-clipboard.png')
  await frame.locator('[data-layout-id="S01.commissionBook"][style*="data:image/png"]').waitFor()
  assert.match(await clipboard.evaluate(node=>node.style.backgroundImage),/data:image\/png/)
  await page.screenshot({path:output+'/S01-panel.png'})
  await page.getByRole('button',{name:'儲存至專案',exact:true}).click()
  await page.getByRole('status').getByText('已儲存，可以在 Git 檢查變更。').waitFor()
  savedText=await fs.readFile(layoutPath,'utf8')
  const saved=JSON.parse(savedText)
  uploaded=saved.elements['S01.commissionBook']?.image
  assert.equal(saved.elements['S01.commissionBook'].x,-36)
  await fs.access('public/layout-art/'+uploaded)
  await page.reload()
  await clipboard.waitFor()
  assert.equal(await clipboard.evaluate(node=>getComputedStyle(node).translate),'-36px')
  assert.ok((await clipboard.evaluate(node=>node.style.backgroundImage)).includes(uploaded))

  await scenario.selectOption('level')
  await submit.waitFor()
  await object.selectOption('S04.submit')
  await x.fill('-30')
  await x.press('Tab')
  assert.equal(await submit.evaluate(node=>getComputedStyle(node).translate),'-30px')
  await page.getByRole('button',{name:'切換至試玩'}).click()
  await submit.click()
  await frame.getByText('老師批閱',{exact:true}).waitFor()
  await scenario.selectOption('openings')
  await frame.locator('.opening-target').first().waitFor()
  await scenario.selectOption('failed')
  await frame.getByRole('button',{name:'回去修改',exact:true}).waitFor()
  await scenario.selectOption('complete')
  await frame.getByRole('button',{name:'下一關',exact:true}).waitFor()
  await frame.getByRole('button',{name:'重新開始',exact:true}).click()
  await frame.getByRole('dialog').last().getByRole('button',{name:'取消',exact:true}).click()
  const next=frame.getByRole('button',{name:'下一關',exact:true})
  await next.click()
  await frame.locator('.commission-complete').waitFor({state:'detached'})
  await submit.waitFor()
  await scenario.selectOption('completeLast')
  await frame.getByRole('heading',{name:'委託完成',exact:true}).last().waitFor()
  assert.equal(await frame.getByRole('button',{name:'下一關',exact:true}).count(),0)
  await page.getByLabel('畫面比例').selectOption('deck')
  await scenario.selectOption('completeEnglish')
  await frame.getByText('Commission Complete',{exact:true}).last().waitFor()
  assert.equal(await frame.locator('html').evaluate(node=>node.style.getPropertyValue('--type-scale')),'1.4')
  const stage=frame.locator('.stage')
  assert.ok((await stage.boundingBox()).width>600)
  await page.screenshot({path:output+'/S04-panel-deck.png'})
  for(const [scene,id] of [['category','S02'],['list','S03'],['notes','S05'],['notePage','S05'],
    ['pause','S06'],['howto','S07'],['settings','S08'],['credits','S09'],['community','S10'],
    ['browse','S11'],['detail','S12'],['workshop','S13'],['editor','S14']]){
    await scenario.selectOption(scene)
    await frame.locator('[data-layout-surface="'+id+'"]').waitFor()
    await object.locator('option').nth(1).waitFor({state:'attached'})
  }

  for (const [state,width,height] of [['complete',1920,1080],['completeLast',1280,800],['completeEnglish',1280,800]]) {
    await page.setViewportSize({width,height})
    await page.goto(base+'?layout-preview='+state)
    const dialog=page.locator('.commission-complete')
    await dialog.waitFor()
    await page.evaluate(()=>document.fonts.ready)
    const action=dialog.locator('.complete-actions')
    const bounds=await action.boundingBox()
    assert.ok(bounds.x>=0&&bounds.x+bounds.width<=width&&bounds.y+bounds.height<=height)
    const caption=await dialog.locator('.complete-level').boundingBox()
    const title=await dialog.locator('.complete-title').boundingBox()
    const summary=await dialog.locator('.complete-summary').boundingBox()
    assert.ok(caption.y+caption.height<=title.y&&title.y+title.height<=summary.y,'Result text overlaps in '+state)
    await page.screenshot({path:output+'/'+state+'.png'})
  }
  assert.deepEqual(errors,[])
  console.log('S01/S04 layout, asset save, preview and action checks passed.')
} finally {
  await browser.close()
  if(savedText&&await fs.readFile(layoutPath,'utf8')===savedText)await fs.writeFile(layoutPath,baseline)
  if(uploaded&&/^[a-f0-9-]{36}\.png$/.test(uploaded)&&!(await fs.readFile(layoutPath,'utf8')).includes(uploaded))
    await fs.rm('public/layout-art/'+uploaded,{force:true})
}
