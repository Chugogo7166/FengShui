import assert from 'node:assert/strict'
import { access, readFile } from 'node:fs/promises'
import { chromium } from 'playwright-core'

const reference=JSON.parse(await readFile('data/levels/home/home-002.json','utf8'))
const chrome='C:/Program Files/Google/Chrome/Application/chrome.exe'
const executablePath=process.env.FENGSHUI_CHROME??(await access(chrome).then(()=>chrome,()=>undefined))
const browser=await chromium.launch({executablePath,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
try{
  const page=await browser.newPage({locale:'zh-TW',viewport:{width:1920,height:1080}})
  page.setDefaultTimeout(12000)
  await page.goto(process.env.FENGSHUI_TEST_URL??'http://127.0.0.1:5173')
  const button=name=>page.getByRole('button',{name,exact:true})
  await button('社群創作').click()
  await button('＋ 製作關卡').click()
  await page.getByLabel('欄數',{exact:true}).fill(String(reference.grid.cols))
  await page.getByLabel('列數',{exact:true}).fill(String(reference.grid.rows))
  await button('套用').click()
  function cells(region){
    return region.flatMap(row=>typeof row==='string'?[]:Array.from({length:row[2]*row[3]},(_,i)=>[row[0]+i%row[2],row[1]+Math.floor(i/row[2])]))
  }
  async function tiles(points){
    await page.evaluate(points=>{
      for(const [x,y] of points){
        const tile=document.querySelector('.editor-grid [data-tile="'+x+','+y+'"]')
        if(!(tile instanceof HTMLButtonElement))throw new Error('Missing editor tile')
        tile.click()
      }
    },points)
  }
  for(const zone of reference.rooms){
    await page.getByLabel('塗格',{exact:true}).selectOption(zone.id)
    await tiles(cells(zone.cells))
  }
  await page.getByLabel('塗格',{exact:true}).selectOption('outside')
  await tiles(cells(reference.blocked))
  await page.getByLabel('塗格',{exact:true}).selectOption('wealth')
  await tiles([reference.wealthSpot])

  await button('門窗與樑').click()
  for(const [kind,openings] of [['entry',[reference.entry]],['door',reference.doors],['window',reference.windows]]){
    await page.getByLabel('工具',{exact:true}).selectOption(kind)
    for(const a of openings){
      await page.getByLabel('牆邊',{exact:true}).selectOption(a.side)
      const input=page.getByLabel('長度',{exact:true})
      await input.fill(String(a.len))
      await input.press('Tab')
      await tiles([[a.x,a.y]])
    }
  }
  await page.getByLabel('工具',{exact:true}).selectOption('beam')
  await tiles(cells(reference.beams.map(b=>[b.x,b.y,b.w,b.h])))

  await button('家具').click()
  for(const item of reference.tray){
    await page.getByLabel('家具',{exact:true}).selectOption(item.furniture)
    await page.getByLabel('工具',{exact:true}).selectOption(item.start?'start':'tray')
    if(item.start){
      await page.getByLabel('旋轉角度',{exact:true}).selectOption(String(item.start.r))
      await tiles([[item.start.x,item.start.y]])
    }else await button('套用').click()
  }
  await button('規則').click()
  const ruleNames={
    beam:'橫樑壓頂',water_fire:'水火相沖',stove_entry:'開門見灶',bed_door:'門沖床',sofa:'沙發無靠',
    wealth:'財位空虛',bed_window:'床頭無靠',mirror:'鏡子對床或門',desk_backdoor:'背門而坐',
  }
  for(const rule of reference.rules)await page.getByLabel(ruleNames[rule],{exact:true}).check()
  const exporting=page.waitForEvent('download')
  await button('匯出 JSON').click()
  const file=await exporting
  const bytes=await readFile(await file.path(),'utf8')
  const recreated=JSON.parse(bytes)
  const coords=region=>cells(region).map(pair=>pair.join(',')).sort()
  const openings=values=>values.map(({id:_,...value})=>value)
  const inventory=items=>items.map(({instance:_,optional=false,...item})=>({...item,optional}))
  assert.deepEqual(recreated.grid,reference.grid)
  assert.deepEqual(recreated.blocked&&coords(recreated.blocked),coords(reference.blocked))
  assert.deepEqual(recreated.rooms.map(r=>[r.id,coords(r.cells)]).sort(),reference.rooms.map(r=>[r.id,coords(r.cells)]).sort())
  assert.deepEqual(recreated.entry,reference.entry)
  assert.deepEqual(openings(recreated.doors),openings(reference.doors))
  assert.deepEqual(openings(recreated.windows),openings(reference.windows))
  assert.deepEqual(coords(recreated.beams.map(b=>[b.x,b.y,b.w,b.h])),coords(reference.beams.map(b=>[b.x,b.y,b.w,b.h])))
  assert.deepEqual(recreated.wealthSpot,reference.wealthSpot)
  assert.deepEqual(inventory(recreated.tray),inventory(reference.tray))
  assert.deepEqual(recreated.rules,reference.rules)
  assert.equal(recreated.solution,undefined)
  await button('試玩').click()
  await page.locator('.board-surface canvas').waitFor()
  assert.match(await page.locator('.tip-count').innerText(),/5\s*\/\s*9/)
  console.log('Second level rebuilt in the editor: layout, openings, furniture, and rules match')
}finally{await browser.close()}

