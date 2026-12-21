import assert from 'node:assert/strict'
import { mkdir, access, readFile } from 'node:fs/promises'
import { chromium } from 'playwright-core'

const windows = 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const executablePath=process.env.FENGSHUI_CHROME??(await access(windows).then(()=>windows,()=>undefined))
const second=JSON.parse(await readFile('data/levels/home/home-002.json','utf8'))
const server=process.env.FENGSHUI_TEST_URL??'http://127.0.0.1:5173'
const browser=await chromium.launch({executablePath,args:['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
await mkdir('dist/smoke',{recursive:true})
try{
  for(const [width,height] of [[1920,1080],[2560,1440],[3840,2160],[1280,800]]){
    const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:1,locale:'zh-TW'})
    const failures=[]
    page.on('pageerror',error=>failures.push(error.message))
    await page.goto(server)
    await page.getByRole('button',{name:'開始遊戲'}).click()
    await page.getByRole('button',{name:'居家',exact:true}).click()
    assert.equal(await page.getByRole('button',{name:/02.*廚居有序/}).isDisabled(),true)
    if(width===1920){
      await page.getByRole('button',{name:/01.*一室好風水/}).click()
      await page.locator('.board-surface canvas').waitFor()
      await page.getByRole('button',{name:/發財盆栽/}).first().click()
      await page.getByRole('button',{name:'放在第 1 欄、第 1 列',exact:true}).click()
      await page.getByRole('button',{name:'上一步',exact:true}).click()
      await page.getByRole('button',{name:'下一步',exact:true}).click()
      await page.getByRole('button',{name:'完稿送審'}).click()
      await page.getByRole('button',{name:'回去修改'}).click()
      await page.getByRole('button',{name:'學徒筆記',exact:true}).click()
      await page.getByRole('button',{name:/財位空虛.*明財生旺/}).click()
      await page.getByRole('button',{name:'貼到桌面'}).click()
      await page.locator('.memo').waitFor()
      await page.reload()
      await page.getByRole('button',{name:'開始遊戲'}).click()
      await page.getByRole('button',{name:'居家',exact:true}).click()
      await page.getByRole('button',{name:/01.*一室好風水/}).click()
      await page.locator('.memo').waitFor()
    }
    await page.evaluate(()=>localStorage.setItem('fengshui:progress',JSON.stringify({version:1,levels:{'home-001':{cleared:true,board:{items:{},openings:{}},memos:[]}}})))
    await page.reload()
    await page.getByRole('button',{name:'開始遊戲'}).click()
    await page.getByRole('button',{name:'居家',exact:true}).click()
    await page.getByRole('button',{name:/02.*廚居有序/}).click()
    const canvas=page.locator('.board-surface canvas')
    await canvas.waitFor()
    const raster=await canvas.evaluate(node=>({w:node.width,h:node.height,css:node.getBoundingClientRect().width}))
    assert.ok(Math.abs(raster.w-raster.css)<=2)
    await page.evaluate(()=>document.fonts.ready)
    await page.screenshot({path:'dist/smoke/'+width+'x'+height+'.jpg',type:'jpeg',quality:83})
    await page.getByRole('button',{name:'門窗模式',exact:true}).click()
    await page.getByRole('button',{name:'窗戶',exact:true}).first().click()
    const prev=page.getByRole('button',{name:'← 前一格'})
    if(await prev.isEnabled())await prev.click()
    await page.getByRole('button',{name:'完成門窗調整'}).click()
    if(width===1920){
      const placed=page.locator('.furniture-target[tabindex="0"]')
      while(await placed.count()){
        await placed.first().click()
        await page.locator('.property-actions').getByRole('button',{name:'放回',exact:true}).click()
      }
      await page.getByRole('button',{name:'門窗模式',exact:true}).click()
      await page.getByRole('button',{name:'房門',exact:true}).click()
      const nudge=page.getByRole('button',{name:'← 前一格'})
      for(let i=0;i<3;i++)await nudge.click()
      await page.getByRole('button',{name:'完成門窗調整'}).click()
      const names={plant:'發財盆栽',stove:'爐灶',prep:'備餐櫃',sink:'水槽',fridge:'冰箱',dresser:'梳妝台',bed_double:'雙人床',sofa:'雙人沙發',tv_stand:'電視櫃',wardrobe:'衣櫃',aquarium:'魚缸',prep_2:'備餐櫃'}
      for(const item of second.solution.items){
        await page.locator('.tray-card').filter({hasText:names[item.furniture]}).first().click()
        const card=page.locator('.property-actions')
        for(let i=0;i<item.r;i++)await card.getByRole('button',{name:'↻ 旋轉',exact:true}).click()
        const properties=await page.locator('.property-grid dd').nth(1).innerText()
        const dimensions=properties.match(/(\d+)×(\d+)/)
        assert.ok(dimensions,properties)
        const offset=item.r?[Math.floor(Number(dimensions[1])/2),Math.floor(Number(dimensions[2])/2)]:[0,0]
        const x=item.x+offset[0]+1,y=item.y+offset[1]+1
        await page.getByRole('button',{name:'放在第 '+x+' 欄、第 '+y+' 列',exact:true}).click()
      }
      await page.getByRole('button',{name:'完稿送審'}).click()
      await page.getByText('全部通過',{exact:true}).waitFor()
      await page.getByRole('dialog',{name:'委託完成'}).getByRole('button',{name:'關閉',exact:true}).click()
    }
    await page.getByRole('button',{name:'遊戲選單',exact:true}).click()
    const dialog=page.getByRole('dialog',{name:'遊戲選單'})
    await dialog.getByRole('button',{name:'遊戲設定'}).click()
    await page.getByRole('dialog',{name:'設定',exact:true}).getByRole('button',{name:'關閉'}).click()
    await dialog.getByRole('button',{name:'返回主選單'}).click()
    await page.getByRole('button',{name:'回主選單',exact:true}).click()
    if(width===1920){
      await page.getByRole('button',{name:'社群創作'}).click()
      await page.getByRole('button',{name:'＋ 製作關卡'}).click()
      await page.getByRole('button',{name:'保存草稿'}).click()
      await page.getByText('草稿已保存。',{exact:true}).waitFor()
      await page.getByRole('button',{name:'試玩',exact:true}).click()
      await page.locator('.board-surface canvas').waitFor()
      await page.getByRole('button',{name:'完稿送審'}).click()
      await page.getByText('合格',{exact:true}).waitFor()
    }
    assert.deepEqual(failures,[])
    console.log(width+'x'+height+' OK')
    await page.close()
  }
  // A landscape phone: the 16:9 stage must fit the screen, not the page's overflow.
  const phone=await browser.newContext({viewport:{width:844,height:390},deviceScaleFactor:3,isMobile:true,hasTouch:true,locale:'zh-TW'})
  const page=await phone.newPage()
  await page.goto(server)
  await page.getByRole('button',{name:'開始遊戲'}).waitFor()
  const box=await page.locator('.stage').boundingBox()
  assert.ok(box.x>=-1&&box.y>=-1&&box.x+box.width<=845&&box.y+box.height<=391,'stage fits the phone: '+JSON.stringify(box))
  await page.screenshot({path:'dist/smoke/phone-844x390.png'})
  console.log('phone 844x390 OK')
  await phone.close()
} finally { await browser.close() }
