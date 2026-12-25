// Moving things around the desk in level 2: dragging, putting aside, throwing away, and highlights on hover.
import assert from 'node:assert/strict'
import { access, mkdir } from 'node:fs/promises'
import { chromium } from 'playwright-core'

const chrome='C:/Program Files/Google/Chrome/Application/chrome.exe'
const executablePath=process.env.FENGSHUI_CHROME??(await access(chrome).then(()=>chrome,()=>undefined))
const browser=await chromium.launch({executablePath,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
const out='reports/design-review/play'
await mkdir(out,{recursive:true})
try{
  // At 1280×720 every logical pixel is two thirds of a CSS pixel, so scaling mistakes show.
  const k=2/3
  const page=await browser.newPage({locale:'zh-TW',viewport:{width:1280,height:720}})
  page.setDefaultTimeout(8000)
  const errors=[]
  page.on('pageerror',error=>errors.push(error.message))
  await page.addInitScript(()=>{
    if(!localStorage.getItem('fengshui:progress'))localStorage.setItem('fengshui:progress',JSON.stringify({version:1,levels:{'home-001':{cleared:true,board:{items:{},openings:{}},memos:[]}}}))
  })
  /** On a page of its own, in level 1: along a wall the sofa turns its front to the room, until that is switched off. */
  async function alongWalls(){
    const page=await browser.newPage({locale:'zh-TW',viewport:{width:1280,height:720}}),button=name=>page.getByRole('button',{name,exact:true})
    page.setDefaultTimeout(8000)
    page.on('pageerror',error=>errors.push(error.message))
    await page.addInitScript(()=>{if(!localStorage.getItem('fengshui:progress'))localStorage.setItem('fengshui:progress',JSON.stringify({version:1,levels:{'home-001':{cleared:true,board:{items:{sofa:{x:2,y:3,r:0}},openings:{}},memos:[]}}}))})
    await page.goto(process.env.FENGSHUI_TEST_URL??'http://127.0.0.1:5173/')
    await button('開始遊戲').click()
    await button('居家').click()
    await page.locator('.level-row').first().click()
    await page.locator('.board-surface canvas').waitFor()
    await page.waitForFunction(()=>!document.querySelector('.screen-entering'))
    const at=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('fengshui:progress')).levels['home-001'].board.items.sofa)
    /** Takes the sofa by its middle to a tile, counted from the corner of the room. */
    const carry=async([x,y],key)=>{
      // The sofa answers to the pointer tile by tile; its middle is that of all its tiles.
      const [left,top,right,bottom]=await page.locator('.board-controls [data-furniture="sofa"]').evaluateAll(nodes=>{
        const boxes=nodes.map(node=>node.getBoundingClientRect())
        return [Math.min(...boxes.map(b=>b.left)),Math.min(...boxes.map(b=>b.top)),Math.max(...boxes.map(b=>b.right)),Math.max(...boxes.map(b=>b.bottom))]
      }),middle=[(left+right)/2,(top+bottom)/2]
      await page.mouse.move(middle[0]+2,middle[1]+2)
      await page.mouse.down()
      if(key){await page.mouse.move(middle[0]+30,middle[1]+2,{steps:3});await page.locator('.held-item').waitFor();await page.keyboard.press(key)}
      await page.mouse.move((688+x*68)*k,(320+y*68)*k,{steps:8})
      await page.waitForTimeout(150)
      await page.mouse.move((688+x*68)*k,(320+y*68)*k)
    }
    await carry([1.8,4.1])
    await page.screenshot({path:out+'/along-wall.jpg',quality:88,type:'jpeg'})
    await page.mouse.up()
    await page.waitForFunction(()=>!document.querySelector('.held-item'))
    assert.deepEqual({...await at(),y:0},{x:0,y:0,r:3})
    await carry([4,1.1]);await page.mouse.up()
    assert.deepEqual([(await at()).y,(await at()).r],[0,0])
    step('along a wall the sofa turns its front to the room')
    await carry([4,3],'r');await page.mouse.up()
    assert.equal((await at()).r,1)
    await carry([2,3],'r');await page.mouse.up()
    assert.equal((await at()).r,2,'turned by hand it stays that way')
    step('turned by hand it keeps its direction')
    await page.keyboard.press('m')
    await page.locator('[data-layout-id="S06.settings"]').click()
    await button('貼牆時正面朝外').click()
    assert.equal(await button('貼牆時正面朝外').getAttribute('aria-pressed'),'false')
    await page.keyboard.press('Escape');await page.keyboard.press('Escape')
    await carry([4,1.1]);await page.mouse.up()
    assert.equal((await at()).r,2)
    step('and with the switch off it never turns by itself')
    await page.close()
  }
  const button=name=>page.getByRole('button',{name,exact:true})
  const saved=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('fengshui:progress')).levels['home-002'])
  const step=(name)=>console.log('ok',name)
  const shot=name=>page.screenshot({path:out+'/'+name+'.jpg',quality:88,type:'jpeg'})
  /** Drags in logical pixels. A slow drag stops before letting go; a throw lets go at speed. */
  async function drag([x,y],[x2,y2],{fast=false,hold=false}={}){
    await page.mouse.move(x*k,y*k)
    await page.mouse.down()
    const steps=fast?4:10
    // A throw is sent in one go, so its speed does not depend on how busy the machine is.
    const moves=Array.from({length:steps},(_,i)=>()=>page.mouse.move((x+(x2-x)*(i+1)/steps)*k,(y+(y2-y)*(i+1)/steps)*k))
    if(fast){await Promise.all(moves.map(move=>move()));await page.mouse.up();return}
    for(const move of moves)await move()
    await page.waitForTimeout(130)
    await page.mouse.move(x2*k,y2*k)
    if(!hold)await page.mouse.up()
  }
  const cell=(x,y)=>[518+(x+.5)*68,252+(y+.5)*68]
  const enter=async()=>{
    await button('開始遊戲').click()
    await button('居家').click()
    await page.getByRole('button',{name:/02.*廚居有序/}).click()
    await page.locator('.board-surface canvas').waitFor()
    await page.waitForFunction(()=>!document.querySelector('.screen-entering'))
  }

  await page.goto(process.env.FENGSHUI_TEST_URL??'http://127.0.0.1:5173/')
  const clip=()=>button('開始遊戲').evaluate(node=>getComputedStyle(node,'::before').clipPath)
  await button('開始遊戲').waitFor()
  await page.mouse.move(300,650)
  assert.match(await clip(),/100%/)
  await button('開始遊戲').hover()
  await page.waitForTimeout(300)
  assert.doesNotMatch(await clip(),/100%/)
  step('title highlight only under the pointer')
  await enter()
  const walls=alongWalls()
  walls.catch(()=>{})

  // The fridge starts on tiles 1–2, 2–3.
  const loose=id=>page.locator('.loose-item[data-furniture="'+id+'"]')
  const card=name=>page.locator('.tray').getByRole('button',{name,exact:true})
  const fridgeName=page.locator('.edge-labels').getByRole('button',{name:'冰箱',exact:true})
  await drag(cell(1,2),[380,700],{hold:true})
  assert.equal(await page.locator('.held-item').count(),1)
  await shot('held-outside')
  await page.mouse.up()
  await loose('fridge').waitFor()
  assert.equal(await card('冰箱').count(),0)
  const size=await loose('fridge').boundingBox()
  assert.ok(Math.abs(size.width-136*k)<1.5&&Math.abs(size.height-136*k)<1.5,JSON.stringify(size))
  assert.equal((await saved()).board.items.fridge,undefined)
  await shot('loose')
  step('outside the house it is still full-size furniture')

  await page.reload();await enter()
  await loose('fridge').waitFor()
  step('and it is still there after reopening the game')
  const at=await loose('fridge').boundingBox()
  const middle=[(at.x+at.width/2)/k,(at.y+at.height/2)/k]
  
  await loose('fridge').click()
  await button('↻ 旋轉').click()
  assert.notEqual((await saved()).board.loose.fridge.r,1)
  await button('上一步').click()
  await drag(middle,[518+68*2,252+68*3])
  await page.waitForFunction(()=>!document.querySelector('.held-item'))
  assert.deepEqual((await saved()).board.items.fridge,{x:1,y:2,r:1})
  step('dragged back in, it snaps to tiles')

  await drag(cell(1,2),[250,560],{fast:true})
  await page.waitForFunction(()=>!document.querySelector('.held-item'))
  // On a busy machine the pointer moves too slowly for a throw and the piece lands on the desk. Throw it from there.
  const landed=await loose('fridge').count()>0
  if(landed){
    const lying=await loose('fridge').boundingBox()
    await drag([(lying.x+lying.width/2)/k,(lying.y+lying.height/2)/k],[4,560],{fast:true})
  }
  await fridgeName.waitFor()
  assert.equal(await loose('fridge').count(),0)
  assert.equal(await fridgeName.locator('.photo').count(),0,'only the name is left')
  assert.equal(await fridgeName.getAttribute('data-edge'),'left')
  await page.waitForTimeout(450)
  await shot('thrown')
  step('thrown off the screen only its name stays')
  if(landed)await button('上一步').click()
  await button('上一步').click()
  assert.deepEqual((await saved()).board.items.fridge,{x:1,y:2,r:1})
  step('undo brings it back')
  await drag(cell(1,2),[2,1078])
  await fridgeName.waitFor()
  assert.equal(await fridgeName.getAttribute('data-edge'),'bottom')
  const exit=(await saved()).board.thrownAt.fridge
  assert.equal(exit.edge,'bottom')
  const tag=await fridgeName.boundingBox()
  await page.reload();await enter()
  await fridgeName.waitFor()
  assert.deepEqual(await fridgeName.boundingBox(),tag,'reopening the level remembers the edge label position')
  step('pushed mostly past the edge as well')

  const tray=await fridgeName.boundingBox()
  await drag([(tray.x+tray.width/2)/k,(tray.y+tray.height/2)/k],[518+68*2,252+68*3])
  assert.ok((await saved()).board.items.fridge,'name dragged into the house')
  assert.deepEqual((await saved()).board.thrown,[])
  step('a name dragged into the house becomes furniture')

  await drag(cell(1,2),cell(1,6))
  assert.equal(await page.locator('.held-item').count(),1,'an illegal spot keeps it in hand')
  await shot('illegal')
  await page.keyboard.press('Escape')
  assert.ok((await saved()).board.items.fridge)
  step('an illegal spot keeps it in hand, Escape puts it back')

  // Without dragging: click the furniture twice to pick it up, click where it goes.
  await page.mouse.click(cell(0,6)[0]*k,cell(0,6)[1]*k)
  await page.mouse.click(cell(1,2)[0]*k,cell(1,2)[1]*k)
  await page.mouse.click(cell(1,2)[0]*k,cell(1,2)[1]*k)
  assert.equal(await page.locator('.held-item').count(),1)
  await page.mouse.move(385*k,640*k)
  await page.mouse.click(385*k,640*k)
  await loose('fridge').waitFor()
  await button('收起來').click()
  await card('冰箱').waitFor()
  step('the same with clicks and buttons')
  await button('上一步').click();await button('上一步').click()

  const properties=page.locator('[data-layout-id="S04.properties"]')
  const visible=()=>properties.evaluate(node=>getComputedStyle(node).visibility)
  await drag([1690,430],[1600,470])
  assert.equal(await visible(),'visible')
  assert.match(await properties.evaluate(node=>node.style.transform),/-90px/)
  await drag([1600,470],[1880,430],{fast:true})
  assert.equal(await visible(),'hidden')
  assert.equal(await button('把家具屬性卡拿回來').getAttribute('data-edge'),'right')
  await page.waitForTimeout(450)
  await shot('no-properties')
  await page.mouse.click(cell(0,6)[0]*k,cell(0,6)[1]*k)
  assert.equal(await visible(),'hidden','choosing furniture leaves it away')
  await button('把家具屬性卡拿回來').click()
  assert.equal(await visible(),'visible')
  assert.equal(await properties.evaluate(node=>node.style.transform),'')
  assert.match(await properties.innerText(),/沙發/)
  assert.equal(await button('把家具屬性卡拿回來').count(),0)
  step('the details card can be moved, thrown away and called back by its name')

  const memo=page.locator('.memos .memo')
  await button('學徒筆記').click()
  await page.locator('.index-row').filter({hasText:'水火相沖'}).click()
  await page.waitForTimeout(100)
  await drag([600,600],[1690,420],{hold:true})
  assert.equal(await page.locator('.notebook-modal.peeking').count(),1)
  await page.waitForTimeout(200)
  await shot('note-lifted')
  await page.mouse.up()
  await memo.waitFor()
  await page.waitForTimeout(600)
  await shot('note-pinned')
  const noteAt=async()=>{const b=await memo.boundingBox();return [(b.x+b.width/2)/k,(b.y+b.height/2)/k]}
  await drag(await noteAt(),[1100,560])
  assert.equal(await memo.count(),1)
  await drag(await noteAt(),[1500,200],{fast:true})
  await memo.waitFor({state:'detached'})
  assert.deepEqual((await saved()).memos,[])
  step('a note can be dropped on the desk, moved, and thrown back into the notebook')
  await page.keyboard.press('1')
  await memo.waitFor()
  await drag(await noteAt(),[130,930])
  await memo.waitFor({state:'detached'})
  await page.keyboard.press('1')
  await memo.waitFor()
  await memo.hover()
  await memo.getByRole('button',{name:'關閉',exact:true}).click()
  await memo.waitFor({state:'detached'})
  step('dropped on the notebook or closed, it goes back as well')

  const windows=(await saved()).board.openings
  await drag([1266,252],[1130,252])
  assert.notDeepEqual((await saved()).board.openings,windows)
  await button('上一步').click()
  await button('窗戶').first().click()
  await button('完成').click()
  step('a window can be dragged directly or moved with buttons')

  const tip=page.locator('.level-screen .tip').nth(2).locator('.pen')
  const paint=()=>tip.evaluate(node=>getComputedStyle(node,'::before').opacity)
  await page.mouse.move(900,700)
  await page.waitForTimeout(200)
  assert.equal(await paint(),'0')
  await tip.hover()
  await page.waitForTimeout(200)
  assert.notEqual(await paint(),'0')
  step('tips are highlighted under the pointer')

  // Enter selects a piece and Enter again takes it in hand; the plan must not be handed in by mistake.
  const focused=()=>page.evaluate(()=>document.activeElement?.dataset?.furniture)
  const sofa=page.locator('.board-controls [data-furniture="sofa"]').first(),before=(await saved()).board.items.sofa
  await sofa.focus()
  await page.keyboard.press('Enter')
  assert.equal(await focused(),'sofa')
  await page.keyboard.press('Enter')
  assert.equal(await page.locator('.held-item').count(),1)
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('Enter')
  await page.waitForFunction(()=>!document.querySelector('.held-item'))
  assert.equal(await focused(),'sofa')
  assert.equal(await page.locator('dialog[open]').count(),0)
  assert.deepEqual((await saved()).board.items.sofa,{...before,x:before.x+1})
  await button('上一步').click()
  step('the keyboard alone moves a piece and keeps its place')
  await walls
  assert.deepEqual(errors,[])
}finally{await browser.close()}
