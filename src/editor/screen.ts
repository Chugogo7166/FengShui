import { pointerDrag } from '../board/pointer'
import { furniture, levels, rules } from '../data/loader'
import { levelSchema, type Direction, type Level, type Point, type Pose } from '../data/schemas'
import { migrateLevel, verifyLevel } from '../data/validation'
import { BoardIndex, initialBoard, instanceId } from '../engine/board'
import { evaluate } from '../engine/checks'
import { pointKey, rect, regionCells } from '../engine/geometry'
import { t } from '../i18n'
import { button, buttonText, el } from '../screens/dom'
import { LevelScreen } from '../screens/level'
import { howto, settings } from '../screens/menu'
import { modal, type Route, type Screen } from '../screens/router'
import { storeDraft, type Draft } from './drafts'
import { layoutItem } from '../layout/runtime'

export interface CommunityNavigation { stage:HTMLElement; go(route:Route):void; quit():void; preview?:boolean }
export function editorBatch(stage: HTMLElement) {
  modal(stage,'editor.batch',el('div','review-scroll',Object.values(levels).map(l=>
    el('p','',[t(l.title),' · ',t(verifyLevel(l,furniture,rules).length?'editor.batchFail':'editor.batchPass'),' · ',l.rules.map(id=>t(rules[id].bad.name)).join('、')]))))
}
let active:Draft|undefined
export function setDraft(draft:Draft|undefined) { active=draft?structuredClone(draft):undefined }
const rooms=['living','bedroom','kitchen','bathroom','study','entryway','outside']
const directions=['N','E','S','W'] as const

function blank():Draft {
  const id='draft-'+crypto.randomUUID()
  const level:Level={
    id,version:1,title:'editor.untitled',drawingNo:'A-00',floor:'1F',grid:{cols:8,rows:6},north:'up',
    rooms:[{id:'living',label:'room.living',cells:[[0,0,8,6]]}],blocked:[],
    entry:{x:3,y:5,side:'S',len:1},doors:[],windows:[],beams:[],wealthSpot:'auto',
    fixed:[],tray:[],rules:[],checkpoints:[],requireAccess:true,
  }
  return {id,title:t('editor.untitled'),level,author:'',description:'',goal:'',updated:Date.now(),plays:0,subscribed:false}
}
const input=(value:string,type='text')=>{const node=el('input');node.type=type;node.value=value;return node}
const select=(options:[string,string][],value:string) => {
  const node=el('select')
  for(const [id,text] of options){const option=el('option','',[text]);option.value=id;option.selected=id===value;node.append(option)}
  return node
}
const field=(key:string,node:HTMLElement)=>{
  node.setAttribute('aria-label',t(key))
  return el('label','editor-field',[t(key),node])
}
function download(level:Level) {
  const bytes=new Blob([JSON.stringify(level,null,2)+'\n'],{type:'application/json'})
  const link=el('a')
  const url=URL.createObjectURL(bytes)
  link.href=url
  link.download=level.id+'.json'
  link.click()
  window.setTimeout(()=>URL.revokeObjectURL(url),1000)
}

export function editor(nav:CommunityNavigation):Screen {
  let draft=active??blank()
  let phase='grid'
  let room='bedroom'
  let tool='door'
  let side:Direction='W'
  let swing:'in'|'out'='in'
  let length=1
  let movable=true
  let itemId='bed_double'
  let itemMode='start'
  let optional=false
  let rotation:Pose['r']=0
  let selected:Point=[0,0]
  let message=''
  let play:LevelScreen|undefined
  const root=el('main','app-page')
  const level=()=>draft.level
  const marked=el('p','bad')
  marked.setAttribute('role','status')
  function changed() {delete level().solution;message='';render()}
  function board() {return new BoardIndex(level(),initialBoard(level()),furniture)}
  function save() {
    draft.updated=Date.now()
    message=t(storeDraft(draft)?'editor.saved':'editor.saveFailed')
    render()
  }
  function back() { play?.dispose();play=undefined;render() }
  function testLevel() {
    const snapshot=levelSchema.safeParse(level())
    if(!snapshot.success||verifyLevel(snapshot.data,furniture,rules,false).length){message=t('editor.invalid');render();return}
    play=new LevelScreen(nav.stage,snapshot.data,{
      name:draft.title,list:back,title:back,quit:back,howto:()=>howto(nav.stage),settings:()=>settings(nav.stage),
      solution:session=>{
        const board=session.save.board
        level().solution={items:Object.entries(board.items).map(([furniture,pose])=>({furniture,...pose})),openings:board.openings}
        message=t('editor.done')
      },
    })
    const navBar=el('div','editor-play-nav',[button('ui.back',back),button('editor.save',()=>{
      draft.updated=Date.now()
      message=t(storeDraft(draft)?'editor.saved':'editor.saveFailed')
    })])
    root.replaceChildren(play.render(),navBar)
    root.classList.add('editor-playing')
  }
  function paintRooms(points:Point[]) {
    if(room==='wealth'){
      const last=points.at(-1)
      if(last&&board().room(last)){level().wealthSpot=last;changed()}
      return
    }
    const keys=new Set(points.map(pointKey))
    const r=level().rooms
    const tiles=(cells:Level['blocked'])=>regionCells(cells).filter(cell=>!keys.has(pointKey(cell))).map(([x,y]):[number,number,number,number]=>[x,y,1,1])
    const painted=points.map(([x,y]):[number,number,number,number]=>[x,y,1,1])
    for(const group of r)group.cells=tiles(group.cells)
    level().blocked=tiles(level().blocked)
    if(room==='outside')level().blocked=[...(level().blocked as [number,number,number,number][]),...painted]
    else {
      const target=r.find(group=>group.id===room)
      if(target)target.cells=[...(target.cells as [number,number,number,number][]),...painted]
      else r.push({id:room,label:'room.'+room,cells:painted})
    }
    level().rooms=r.filter(group=>group.cells.length)
    changed()
  }
  function paintTile(point:Point) {
    selected=point
    const [x,y]=point
    if(phase==='grid'){
      paintRooms([point]);return
    }
    if(phase==='openings'){
      if(tool==='erase'){
        level().doors=level().doors.filter(a=>!(a.x===x&&a.y===y))
        level().windows=level().windows.filter(a=>!(a.x===x&&a.y===y))
        level().beams=level().beams.filter(a=>!(a.x===x&&a.y===y))
      }else if(tool==='beam'){
        const previous=level().beams.find(a=>a.x===x&&a.y===y)
        level().beams=level().beams.filter(a=>a!==previous)
        if(!previous)level().beams.push({x,y,w:1,h:1})
      }else{
        const entry={x,y,side,len:length}
        const id='a-'+crypto.randomUUID()
        const aperture={...entry,id,movable}
        const copy={...level()}
        if(tool==='entry')copy.entry=entry
        if(tool==='door')copy.doors=[...copy.doors,{...aperture,swing}]
        if(tool==='window')copy.windows=[...copy.windows,aperture]
        const index=new BoardIndex(copy,initialBoard(copy),furniture)
        if(index.apertures.some(a=>!index.openingValid(a))){message=t('editor.openingsInvalid');render();return}
        draft.level=copy
      }
      changed();return
    }
    if(phase==='furniture'){
      if(itemMode==='erase'){
        const present=board().occupancy.get(pointKey(point))?.[0]
        if(present){
          level().tray=level().tray.filter(item=>instanceId(item)!==present.id)
          level().fixed=level().fixed.filter(item=>item.furniture!==present.id)
          changed()
        }
      } else putItem(point)
      return
    }
    render()
  }
  function putItem([x,y]:Point) {
    const def=furniture[itemId]
    const pose:Pose={x,y,r:rotation}
    const existing=new Set([...level().fixed.map(item=>item.furniture),...level().tray.map(instanceId)])
    const id=existing.has(itemId)?itemId+'-'+crypto.randomUUID():itemId
    if(itemMode==='fixed'&&id!==itemId){message=t('editor.invalid');render();return}
    if(itemMode!=='tray'&&board().placement(id,def,pose)){message=t('editor.invalid');render();return}
    if(itemMode==='fixed')level().fixed.push({furniture:itemId,...pose})
    else level().tray.push({furniture:itemId,instance:id===itemId?undefined:id,optional,start:itemMode==='tray'?undefined:pose})
    changed()
  }
  function adjustGrid(cols:number,rows:number) {
    if(!Number.isInteger(cols)||!Number.isInteger(rows)||cols<2||rows<2||cols>40||rows>30)return
    level().grid={cols,rows}
    const inside=(cell:Point)=>cell[0]<cols&&cell[1]<rows
    level().rooms=level().rooms.map(r=>({...r,cells:regionCells(r.cells).filter(inside).map(([x,y])=>[x,y,1,1] as [number,number,number,number])})).filter(r=>r.cells.length)
    level().blocked=regionCells(level().blocked).filter(inside).map(([x,y]):[number,number,number,number]=>[x,y,1,1])
    level().doors=level().doors.filter(a=>inside([a.x,a.y]))
    level().windows=level().windows.filter(a=>inside([a.x,a.y]))
    level().beams=level().beams.filter(a=>inside([a.x+a.w-1,a.y+a.h-1]))
    level().tray=level().tray.map(item=>item.start&&!inside([item.start.x,item.start.y])?{...item,start:undefined}:item)
    changed()
  }
  function bindSelect(key:string,items:[string,string][],value:string,assign:(value:string)=>void) {
    const node=select(items,value)
    node.onchange=()=>assign(node.value)
    return field(key,node)
  }
  function flag(key:string,value:boolean,assign:(value:boolean)=>void) {
    const node=input('','checkbox');node.checked=value;node.onchange=()=>assign(node.checked);return field(key,node)
  }
  function tools(index:BoardIndex) {
    const box=el('section','editor-panel paper')
    const navItems=['grid','openings','furniture','rules']
    box.append(el('div','action-row',navItems.map(id=>button('editor.'+id,()=>{phase=id;render()},phase===id?'active':''))))
    if(phase==='grid'){
      const width=input(String(level().grid.cols),'number'),height=input(String(level().grid.rows),'number')
      width.min=height.min='2';width.max='40';height.max='30'
      box.append(field('editor.width',width),field('editor.height',height),
        button('editor.apply',()=>adjustGrid(Number(width.value),Number(height.value))),
        bindSelect('editor.paint',[...rooms,'wealth'].map(id=>[id,t(id==='outside'?'editor.outside':id==='wealth'?'level.fortune':'room.'+id)]),room,v=>{room=v}),button('editor.wealthAuto',()=>{level().wealthSpot='auto';changed()}))
    }else if(phase==='openings'){
      const lens=input(String(length),'number');lens.min='1';lens.max='6';lens.onchange=()=>{length=Math.max(1,Math.min(6,Math.round(Number(lens.value)||1)))}
      box.append(bindSelect('editor.tool',['entry','door','window','beam','erase'].map(id=>[id,t(id==='beam'||id==='erase'?'editor.'+id:'opening.'+id)]),tool,v=>{tool=v}),
        bindSelect('editor.side',directions.map(id=>[id,t('direction.'+id)]),side,value=>{side=value as Direction}),
        field('editor.length',lens),bindSelect('editor.swing',['in','out'].map(id=>[id,t('editor.'+id)]),swing,v=>{swing=v as typeof swing}),
        flag('editor.movable',movable,v=>{movable=v}))
    }else if(phase==='furniture'){
      const piece=buttonText('＋ '+t(furniture[itemId].name),()=>paintTile(selected),'editor-piece')
      pointerDrag(piece,{
        start:()=>{},move:()=>piece.classList.add('active'),
        end:(event,moved)=>{piece.classList.remove('active');if(moved){const tile=editorPoint(event);if(tile)paintTile(tile)}},
        cancel:()=>piece.classList.remove('active'),
      })
      box.append(bindSelect('editor.furniture',Object.values(furniture).map(def=>[def.id,t(def.name)]),itemId,v=>{itemId=v;piece.textContent='＋ '+t(furniture[itemId].name)}),piece,
        bindSelect('editor.tool',['fixed','start','tray','erase'].map(id=>[id,t('editor.'+id)]),itemMode,v=>{itemMode=v}),
        bindSelect('editor.rotation',[0,1,2,3].map(i=>[String(i),String(i*90)+'°']),String(rotation),v=>{rotation=Number(v) as Pose['r']}),
        flag('editor.optional',optional,v=>{optional=v}),button('editor.apply',()=>paintTile(selected)),
        ...level().tray.filter(i=>!i.start).map(i=>el('div','action-row',[t(furniture[i.furniture].name),
          button('editor.erase',()=>{level().tray=level().tray.filter(j=>j!==i);changed()})])))
    }else{
      const result=evaluate(index,rules)
      box.append(flag('editor.access',level().requireAccess,v=>{level().requireAccess=v;changed()}))
      for(const rule of Object.values(rules).sort((a,b)=>a.notebook.order-b.notebook.order)){
        const pass=result[rule.id]?.pass
        const check=input('','checkbox');check.checked=Boolean(result[rule.id])
        check.setAttribute('aria-label',t(rule.bad.name))
        check.onchange=()=>{
          if(check.checked){
            level().rules.push(rule.id)
            level().checkpoints.push({id:rule.id,label:rule.bad.name,rules:[rule.id]})
          }else{
            level().rules=level().rules.filter(id=>id!==rule.id)
            level().checkpoints=level().checkpoints.map(cp=>({...cp,rules:cp.rules.filter(id=>id!==rule.id)})).filter(cp=>cp.rules.length)
          }
          changed()
        }
        box.append(el('label','editor-field',[t(rule.bad.name)+(pass===undefined?'':' · '+t(pass?'status.good':'status.bad')),check]))
      }
    }
    const name=input(draft.title)
    name.oninput=()=>{draft.title=name.value.trim()||t('editor.untitled')}
    const info=(key:'author'|'description'|'goal')=>{
      const node=input(draft[key]);node.oninput=()=>{draft[key]=node.value};return field('community.'+key,node)
    }
    box.append(field('editor.levelName',name),info('author'),info('description'),info('goal'))
    return box
  }
  function editorPoint(event:PointerEvent):Point|undefined {
    const cell=document.elementFromPoint(event.clientX,event.clientY)?.closest<HTMLElement>('.editor-grid [data-tile]')
    const xy=cell?.dataset.tile?.split(',').map(Number)
    return xy?.length===2?[xy[0],xy[1]]:undefined
  }
  function render() {
    active=draft
    root.classList.remove('editor-playing')
    const index=board(),{cols,rows}=level().grid
    const grid=el('div','editor-grid')
    grid.style.gridTemplateColumns='repeat('+cols+',50px)'
    for(const [x,y] of rect(0,0,cols,rows)){
      const key=pointKey([x,y]),a=index.apertures.find(a=>a.x===x&&a.y===y)
      const item=index.occupancy.get(key)?.[0]
      const wealth=Array.isArray(level().wealthSpot)&&pointKey(level().wealthSpot as Point)===key
      const cell=buttonText(a?({entry:'▼',door:'↷',window:'═'})[a.kind]:item?t(item.def.name).slice(0,2):wealth?'♧':'·',()=>paintTile([x,y]),[
        index.room([x,y])??'outside',index.beams.has(key)?'beam':'',item?'occupied':'',key===pointKey(selected)?'picked':'',
      ].join(' '))
      cell.dataset.tile=pointKey([x,y])
      cell.title=t('level.placeAt',{x:x+1,y:y+1})+(item?'　'+t(item.def.name):'')
      cell.setAttribute('aria-label',cell.title)
      grid.append(cell)
    }
    if(phase==='grid'){
      const painted=new Map<string,Point>()
      let last:Point|undefined
      const record=(event:PointerEvent)=>{
        const next=editorPoint(event)
        if(!next)return
        const from=last??next,steps=Math.max(1,Math.abs(next[0]-from[0]),Math.abs(next[1]-from[1]))
        for(let i=0;i<=steps;i++){
          const point:Point=[Math.round(from[0]+(next[0]-from[0])*i/steps),Math.round(from[1]+(next[1]-from[1])*i/steps)]
          painted.set(pointKey(point),point)
          grid.querySelector<HTMLElement>('[data-tile="'+pointKey(point)+'"]')?.classList.add('picked')
        }
        last=next
      }
      pointerDrag(grid,{start:event=>{painted.clear();last=undefined;record(event)},move:record,end:event=>{record(event);if(painted.size)paintRooms([...painted.values()])},cancel:()=>render()},true)
    }
    const template=select([['',t('editor.template')],...Object.values(levels).map(l=>[l.id,t(l.title)] as [string,string])],'')
    template.onchange=()=>{const base=levels[template.value];if(base){draft={...blank(),title:t(base.title),level:structuredClone(base)};render()}}
    const file=input('','file')
    file.accept='.json,application/json';file.hidden=true
    file.onchange=async()=>{
      if(!file.files?.[0])return
      try{
        if(file.files[0].size>250000)throw Error()
        const data=migrateLevel(JSON.parse(await file.files[0].text()))
        if(verifyLevel(data,furniture,rules,false).length)throw Error()
        draft={...blank(),title:t(data.title),level:data};message=''
      }catch{message=t('editor.invalid')}
      render()
    }
    marked.textContent=message
    root.replaceChildren(el('header','page-bar',[button('ui.back',()=>nav.go('workshop')),el('h1','',[t('editor.title')])]),
      el('div','action-row',[
        template,button('editor.blank',()=>{draft=blank();render()}),button('editor.import',()=>file.click()),file,
        button('editor.batch',()=>editorBatch(nav.stage)),
      ]),el('div','editor-layout',[tools(index),el('section','editor-preview paper',[
        el('div','action-row',[button('editor.test',testLevel,'primary'),button('editor.save',save),button('editor.export',()=>{
          const parsed=levelSchema.safeParse(level());if(parsed.success)download(parsed.data);else{message=t('editor.invalid');render()}
        }),t(level().solution?'editor.solved':'editor.unsolved')]),
        marked,grid,
      ])]))
    layoutItem('S14.header',root.children[0] as HTMLElement)
    layoutItem('S14.commands',root.children[1] as HTMLElement)
    layoutItem('S14.workspace',root.children[2] as HTMLElement)
    layoutItem('S14.tools',root.querySelector<HTMLElement>('.editor-panel')!)
    layoutItem('S14.preview',root.querySelector<HTMLElement>('.editor-preview')!)
    return root
  }
  return {render,dispose:()=>play?.dispose()}
}
