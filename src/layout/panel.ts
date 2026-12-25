import { button, el, icon } from '../screens/dom'
import { t } from '../i18n'
import { languages, preferences } from '../state/progress'
import { layoutSchema, type Layout, type Placement } from './schema'
import {
  anchors, clampOffset, distribute, encloses, extent, fromCorners, isFitted, layoutEntries, normalizeAngle,
  snapAxis, union, zoomAround, zoomLimits, type Axis, type Bounds, type View,
} from './editing'
import { svgIcon, tool } from './icons'
import { findPlace } from './place'
import { readScenario, scenarios } from './scenarios'
import defaults from './layout.json'
import './panel.css'

const properties = ['x','y','width','height','rotation','scale','opacity','order'] as const
type NumberKey = typeof properties[number]
const ranges:Record<NumberKey,[number,number]> = {
  x:[-3840,3840],y:[-3840,3840],width:[1,3840],height:[1,3840],
  rotation:[-360,360],scale:[1,1000],opacity:[0,100],order:[0,999],
}
const placeholders:Partial<Record<NumberKey,string>> = {rotation:'0',scale:'100',opacity:'100'}
const diffProperties = [...properties,'flipX','flipY','image'] as const
const canvasBox:Bounds = {x:0,y:0,width:1920,height:1080}
const samePlacement = (left?:Placement,right?:Placement) =>
  Boolean(left)===Boolean(right)&&diffProperties.every(key=>left?.[key]===right?.[key])
function changesBetween(before:Layout,after:Layout) {
  const old=layoutEntries(before),next=layoutEntries(after)
  return [...new Set([...old.keys(),...next.keys()])].flatMap(id=>{
    const previous=old.get(id),current=next.get(id)
    return samePlacement(previous,current)?[]:[{id,previous,current}]
  })
}
type AlignTarget = 'selection'|'key'|'canvas'
type Order = 'front'|'forward'|'backward'|'back'

export function mountLayoutPanel(app: HTMLElement, params: URLSearchParams) {
  let layout=layoutSchema.parse(defaults)
  let revision=''
  let assets: Record<string,string> = {}
  let selection=''
  let editing=true
  let baseline=structuredClone(layout)
  let loading=true
  let saving=false
  let alignTarget:AlignTarget='selection'
  let aspectLocked=false
  let view:View={zoom:1,x:0,y:0}
  let spaceHeld=false
  let solo=''
  const selected=new Set<string>()
  const locked=new Set<string>()
  const hidden=new Set<string>()
  const collapsed=new Set<string>()
  type Snapshot={layout:Layout; assets:Record<string,string>}
  const snapshot=():Snapshot=>({layout:structuredClone(layout),assets:{...assets}})
  const undoStack:Snapshot[]=[]
  const redoStack:Snapshot[]=[]
  let finishDrag=()=>{}
  const pending=()=>changesBetween(baseline,layout).length>0
  function commit(before:Snapshot) {
    if(!changesBetween(before.layout,layout).length)return
    undoStack.push(before)
    if(undoStack.length>80)undoStack.shift()
    redoStack.length=0
    sync()
  }
  function restore(from:Snapshot[],to:Snapshot[]) {
    if(!editing)return
    finishDrag()
    const state=from.pop()
    if(!state)return
    to.push(snapshot())
    layout=state.layout
    assets=state.assets
    send();list()
  }
  let frameObserver:MutationObserver|undefined
  window.addEventListener('beforeunload',event=>{if(pending())event.preventDefault()})

  const option=(value:string,label:string)=>{
    const node=el('option','',[label]);node.value=value;return node
  }
  const checkbox=()=>{const node=el('input');node.type='checkbox';return node}
  const scene=el('select','',scenarios.map(id=>option(id,t('layout.scenario.'+id))))
  scene.value=readScenario(params.get('layout-scene'))
  const context=new URLSearchParams(params)
  context.delete('layout')
  context.delete('layout-scene')
  const size=el('select','',[option('wide','1920 × 1080'),option('deck','1280 × 800'),option('phone',t('layout.sizePhone'))])
  const automaticLanguage=option('','')
  const language=el('select','',[automaticLanguage,...languages.map(id=>option(id,t('language.'+id)))])
  const search=el('input');search.type='search'
  const tree=el('div','layout-tree')
  const multi=checkbox()
  const undo=button('layout.undo',()=>restore(undoStack,redoStack))
  const redo=button('layout.redo',()=>restore(redoStack,undoStack))
  undo.title=t('layout.undo')+' (Ctrl+Z)'
  redo.title=t('layout.redo')+' (Ctrl+Shift+Z)'
  const showGrid=checkbox()
  const snapGrid=checkbox()
  const snapObjects=checkbox();snapObjects.checked=true
  const spacing=el('select','',[8,16,32].map(value=>option(String(value),String(value)+' px')))
  const rotateHandle=el('div','layout-rotate')
  rotateHandle.title=t('layout.rotateHandle')
  rotateHandle.hidden=true
  const marqueeBox=el('div','layout-marquee')
  marqueeBox.hidden=true
  const canvas=el('div','layout-guides',[el('div','layout-grid'),marqueeBox,rotateHandle])
  const reference=el('img','layout-reference')
  reference.alt=''
  reference.hidden=true
  const diffList=el('ul','layout-diff')
  const diffCount=el('summary')
  const differences=el('details','layout-review',[diffCount,diffList])
  const frame=el('iframe')
  frame.title=t('layout.preview')
  // Phone preview: what a landscape phone covers, in units of the screen height (iPhone insets on a
  // 393 pt tall screen: 59 pt each side, 21 pt for the Home indicator, and the camera island on one side).
  const device=el('div','layout-device',[
    el('div','layout-device-inset layout-device-left'),el('div','layout-device-inset layout-device-right'),
    el('div','layout-device-inset layout-device-bottom'),el('div','layout-device-island'),el('div','layout-device-home'),
  ])
  const viewport=el('div','layout-viewport',[frame,reference,canvas,device])
  const stageHint=el('p','layout-stage-hint',[t('layout.stageHint')])
  const stage=el('div','layout-stage',[viewport,stageHint,el('p','layout-device-legend',[t('layout.phoneInsets')])])
  const coordinates=el('p','layout-coordinates')
  const selectionHint=el('p','layout-hint')
  const status=el('p','layout-status')
  status.setAttribute('role','status')
  const say=(key:string)=>{status.textContent=t(key)}
  const label=(key:string,node:HTMLElement)=>{
    const caption=t(key)
    node.setAttribute('aria-label',caption)
    return el('label','',[el('span','',[caption]),node])
  }
  /** Compact input with a short prefix and unit; the full name is the accessible label and tooltip. */
  const field=(key:string,prefix:string,node:HTMLInputElement,unit='')=>{
    const caption=t(key)
    node.setAttribute('aria-label',caption)
    const wrapper=el('label','layout-field',[
      el('span','layout-field-prefix',[prefix]),node,
      unit?el('span','layout-field-unit',[unit]):null,
    ])
    wrapper.title=caption
    return wrapper
  }
  const doc=()=>frame.contentDocument
  const activeSurface=()=>{
    const surfaces=Array.from(doc()?.querySelectorAll<HTMLElement>('[data-layout-surface]')??[])
    return surfaces.filter(node=>node.tagName!=='DIALOG'||node.hasAttribute('open')).at(-1)
  }
  const current=(create=false,id=selection):Placement|undefined=>{
    if(!id)return
    if(id.startsWith('@'))return layout.decorations[activeSurface()?.dataset.layoutSurface??'']?.find(item=>item.id===id.slice(1))
    if(create)return layout.elements[id]??={x:0,y:0}
    return layout.elements[id]
  }
  /** Drops an element entry that a gesture created but left at its defaults. */
  function prune(id:string,before:Snapshot) {
    const value=layout.elements[id]
    if(!id.startsWith('@')&&!before.layout.elements[id]&&value&&Object.keys(value).every(key=>key==='x'||key==='y')&&!value.x&&!value.y)
      delete layout.elements[id]
  }
  function send() {
    frame.contentWindow?.dispatchEvent(new CustomEvent('layout-preview',{detail:{layout,assets}}))
    highlight()
  }
  const gameBounds=()=>doc()?.querySelector('.stage')?.getBoundingClientRect()
  function bounds(node:HTMLElement):Bounds|undefined {
    const game=gameBounds()
    if(!game?.width||!node.getClientRects().length)return
    const rect=node.getBoundingClientRect(), scale=1920/game.width
    return {x:(rect.x-game.x)*scale,y:(rect.y-game.y)*scale,width:rect.width*scale,height:rect.height*scale}
  }
  function layers() {
    const nodes=new Map<string,HTMLElement>()
    const surface=activeSurface()
    if(!surface)return nodes
    for(const node of [surface,...surface.querySelectorAll<HTMLElement>('[data-layout-id], [data-layout-decoration]')]) {
      const id=node.dataset.layoutId??(node.dataset.layoutDecoration?'@'+node.dataset.layoutDecoration:undefined)
      if(id&&node.getClientRects().length)nodes.set(id,node)
    }
    return nodes
  }
  const lockKey=(id:string)=>id.startsWith('@')?(activeSurface()?.dataset.layoutSurface??'')+id:id
  const isLocked=(id:string)=>locked.has(lockKey(id))
  const isHidden=(id:string)=>hidden.has(lockKey(id))
  function canMove(id:string, nodes=layers()) {
    const node=nodes.get(id)
    return !!node&&!isLocked(id)&&![...nodes].some(([other,child])=>other!==id&&isLocked(other)&&node.contains(child))
  }
  function targets(nodes=layers()) {
    const active=[...selected].filter(id=>canMove(id,nodes))
    return active.filter(id=>!active.some(other=>other!==id&&nodes.get(other)!.contains(nodes.get(id)!)))
  }
  /** The last picked layer, used as the reference for key-object alignment and size matching. */
  const keyLayer=(nodes=layers())=>selected.size>1&&selected.has(selection)?nodes.get(selection):undefined
  function highlight() {
    for(const name of ['data-layout-highlight','data-layout-key','data-layout-hidden','data-layout-shown'])
      for(const node of doc()?.querySelectorAll<HTMLElement>('['+name+']')??[])node.removeAttribute(name)
    const nodes=layers()
    doc()?.documentElement.toggleAttribute('data-layout-editing',editing)
    if(editing){
      for(const id of selected)nodes.get(id)?.setAttribute('data-layout-highlight','')
      keyLayer(nodes)?.setAttribute('data-layout-key','')
      for(const [id,node] of nodes){
        if(isHidden(id))node.setAttribute('data-layout-hidden','')
        if(solo&&lockKey(id)===solo)node.setAttribute('data-layout-shown','')
      }
    }
    const node=nodes.get(selection)
    const box=node&&bounds(node)
    coordinates.textContent=box?t('layout.position',{
      x:Math.round(box.x),y:Math.round(box.y),w:Math.round(box.width),h:Math.round(box.height),
    }):''
  }
  function list() {
    const nodes=layers()
    for(const id of selected)if(!nodes.has(id))selected.delete(id)
    if(!selected.has(selection))selection=[...selected].at(-1)??''
    renderTree(nodes)
    sync()
    drawGuides()
  }
  function toggleHidden(id:string) {
    const key=lockKey(id)
    solo=''
    if(hidden.has(key))hidden.delete(key)
    else hidden.add(key)
    list()
  }
  function toggleSolo(id:string, nodes=layers()) {
    const key=lockKey(id)
    hidden.clear()
    if(solo===key)solo=''
    else {
      solo=key
      const node=nodes.get(id)!
      for(const [other,child] of nodes)if(!node.contains(child))hidden.add(lockKey(other))
    }
    list()
  }
  function renderTree(nodes=layers()) {
    const focused=(document.activeElement as HTMLElement)?.dataset.layoutTreeFocus
    const term=search.value.trim().toLowerCase()
    const children=new Map<string,string[]>()
    const names=new Map<HTMLElement,string>([...nodes].map(([id,node])=>[node,id]))
    for(const [id,node] of nodes) {
      let parent=node.parentElement
      while(parent&&!names.has(parent))parent=parent.parentElement
      const key=parent?names.get(parent)!:''
      if(!children.has(key))children.set(key,[])
      children.get(key)!.push(id)
    }
    function branch(parent:string):HTMLUListElement {
      const rows=el('ul')
      for(const id of children.get(parent)??[]) {
        const child=branch(id)
        const name=id.startsWith('@')?t('layout.decoration',{id:id.slice(1,9)}):id
        if(term&&!name.toLowerCase().includes(term)&&!id.toLowerCase().includes(term)&&!child.childElementCount)continue
        const select=button('layout.layerName',()=>pick(id,multi.checked), 'layout-layer-name',{name})
        select.setAttribute('aria-pressed',String(selected.has(id)))
        select.title=id
        select.dataset.layoutTreeFocus=id
        const layerLocked=isLocked(id)
        const lock=icon('',layerLocked?'layout.unlock':'layout.lock',()=>{
          const key=lockKey(id)
          if(locked.has(key))locked.delete(key)
          else locked.add(key)
          list()
        })
        lock.className='layout-layer-icon layout-lock'
        lock.dataset.locked=String(layerLocked)
        lock.append(el('span','layout-lock-symbol'))
        lock.dataset.layoutTreeFocus='lock:'+id
        lock.disabled=!editing
        const layerHidden=isHidden(id)
        const eye=tool(layerHidden?'layout.show':'layout.hide',layerHidden?'eyeOff':'eye',()=>toggleHidden(id))
        eye.classList.add('layout-layer-icon','layout-eye')
        eye.dataset.hidden=String(layerHidden)
        eye.dataset.layoutTreeFocus='eye:'+id
        eye.disabled=!editing
        const soloed=solo===lockKey(id)
        const only=tool(soloed?'layout.unsolo':'layout.solo','solo',()=>toggleSolo(id))
        only.classList.add('layout-layer-icon','layout-solo')
        only.setAttribute('aria-pressed',String(soloed))
        only.dataset.layoutTreeFocus='solo:'+id
        only.disabled=!editing
        const isClosed=!term&&collapsed.has(id)
        const toggle=child.childElementCount?icon(isClosed?'▸':'▾',isClosed?'layout.expand':'layout.collapse',()=>{
          if(collapsed.has(id))collapsed.delete(id)
          else collapsed.add(id)
          renderTree()
        }):el('span')
        toggle.dataset.layoutTreeFocus='toggle:'+id
        if(toggle.tagName==='BUTTON'){
          toggle.className='layout-layer-icon'
          toggle.setAttribute('aria-expanded',String(!isClosed))
        }
        const row=el('div','layout-layer',[toggle,select,only,eye,lock])
        row.dataset.hidden=String(layerHidden)
        rows.append(el('li','',[row,isClosed?null:child]))
      }
      return rows
    }
    const rows=branch('')
    tree.replaceChildren(term&&!rows.childElementCount
      ?el('p','layout-hint',[t('layout.noLayerMatches')])
      :rows)
    if(focused)Array.from(tree.querySelectorAll<HTMLElement>('button')).find(node=>node.dataset.layoutTreeFocus===focused)?.focus({preventScroll:true})
  }
  function clearSelection(id='') { selected.clear(); if(id)selected.add(id); selection=id }
  function pick(id:string, additive=false) {
    if(!additive)selected.clear()
    if(additive&&selected.has(id))selected.delete(id)
    else selected.add(id)
    selection=selected.has(id)?id:[...selected].at(-1)??''
    list()
  }
  function updatePosition(id:string, axis:Axis, value:number) {
    const item=current(false,id)
    if(clampOffset(value)===(item?.[axis]??0))return
    current(true,id)![axis]=clampOffset(value)
  }
  const absolute=Object.fromEntries((['x','y'] as const).map(axis=>{
    const input=el('input');input.type='number';input.step='1'
    input.onchange=()=>{
      const node=layers().get(selection)
      const box=node&&bounds(node)
      if(!editableSelection()||!box)return
      if(!Number.isFinite(input.valueAsNumber)){input.value=String(Math.round(box[axis]));return}
      const before=snapshot()
      updatePosition(selection,axis,(current()?.[axis]??0)+input.valueAsNumber-Math.round(box[axis]))
      send();commit(before)
      const moved=layers().get(selection)
      if(moved)input.value=String(Math.round(bounds(moved)?.[axis]??input.valueAsNumber))
    }
    return [axis,input]
  })) as Record<Axis,HTMLInputElement>
  const editableSelection=()=>editing&&selected.size===1&&canMove(selection)
  /** CSS size that gives the node the requested outer size, keeping its padding and border. */
  function cssSize(node:HTMLElement,key:'width'|'height',outer:number) {
    const style=node.ownerDocument.defaultView!.getComputedStyle(node)
    const own=key==='width'?node.offsetWidth:node.offsetHeight
    const inner=Number.parseFloat(style[key])
    return Math.max(1,Math.min(3840,Math.round(outer-(own-(Number.isFinite(inner)?inner:own)))))
  }
  const fields=Object.fromEntries(properties.map(key=>{
    const input=el('input');input.type='number';input.step='1'
    input.min=String(ranges[key][0])
    input.max=String(ranges[key][1])
    if(placeholders[key])input.placeholder=placeholders[key]!
    input.onchange=()=>{
      if(!editableSelection())return
      const node=layers().get(selection)
      const ratio=node&&node.offsetWidth&&node.offsetHeight?node.offsetHeight/node.offsetWidth:0
      const before=snapshot()
      const item=current(true)
      if(!item)return
      if(input.value===''&&key!=='x'&&key!=='y'&&!(selection.startsWith('@')&&(key==='width'||key==='height')))delete item[key]
      else item[key]=Math.max(ranges[key][0],Math.min(ranges[key][1],Math.round(input.valueAsNumber||0)))
      if(aspectLocked&&ratio&&node&&(key==='width'||key==='height')&&item[key]!=null){
        send()
        if(key==='width')item.height=cssSize(node,'height',node.offsetWidth*ratio)
        else item.width=cssSize(node,'width',node.offsetHeight/ratio)
      }
      send();commit(before);sync()
      input.value=item[key]?.toString()??''
    }
    return [key,input]
  })) as Record<NumberKey,HTMLInputElement>
  const aspect=tool('layout.aspectLock','unlink',()=>{
    aspectLocked=!aspectLocked
    aspect.setAttribute('aria-pressed',String(aspectLocked))
    aspect.replaceChildren(svgIcon(aspectLocked?'link':'unlink'))
  })
  aspect.setAttribute('aria-pressed','false')
  aspect.classList.add('layout-aspect')
  const flips=(['flipX','flipY'] as const).map(key=>{
    const control=tool('layout.'+key,key,()=>{
      if(!editableSelection())return
      const before=snapshot()
      const item=current(true)!
      if(item[key])delete item[key]
      else item[key]=true
      prune(selection,before)
      send();commit(before);sync()
    })
    control.dataset.flip=key
    return control
  })
  const file=el('input');file.type='file';file.accept='image/png,image/webp,image/jpeg'
  file.hidden=true
  let useAsDecoration=false
  const replace=button('layout.replace',()=>{useAsDecoration=false;file.click()})
  const add=button('layout.add',()=>{useAsDecoration=true;file.click()})
  const remove=button('layout.remove',()=>{
    const surface=activeSurface()?.dataset.layoutSurface
    if(!surface||!selection.startsWith('@'))return
    const before=snapshot()
    layout.decorations[surface]=layout.decorations[surface].filter(item=>item.id!==selection.slice(1))
    if(!layout.decorations[surface].length)delete layout.decorations[surface]
    clearSelection();send();list();commit(before)
  })
  const reset=button('layout.reset',()=>{
    if(selection.startsWith('@')||!selection)return
    const before=snapshot()
    delete layout.elements[selection];send();commit(before)
  })
  function sync(moving=false) {
    const item=current()
    const nodes=layers()
    const canEdit=editing&&selected.size===1&&canMove(selection,nodes)
    const node=nodes.get(selection)
    const box=node&&bounds(node)
    for(const axis of ['x','y'] as const) {
      if(document.activeElement!==absolute[axis])absolute[axis].value=box?String(Math.round(box[axis])):''
      absolute[axis].disabled=!canEdit||!box
    }
    for(const key of properties){
      if(document.activeElement!==fields[key])fields[key].value=item?.[key]?.toString()??(selection&&(key==='x'||key==='y')?'0':'')
      fields[key].disabled=!canEdit
    }
    const style=node?.ownerDocument.defaultView?.getComputedStyle(node)
    fields.width.placeholder=node?String(node.offsetWidth):''
    fields.height.placeholder=node?String(node.offsetHeight):''
    fields.order.placeholder=style&&/^\d+$/.test(style.zIndex)?style.zIndex:''
    for(const control of flips){
      control.setAttribute('aria-pressed',String(Boolean(item?.[control.dataset.flip as 'flipX'|'flipY'])))
      control.disabled=!canEdit
    }
    aspect.disabled=!canEdit
    if(moving){drawRotateHandle(nodes);return}
    positionFields.hidden=selected.size!==1
    selectionHint.hidden=selected.size===1
    selectionHint.textContent=selected.size>1
      ?t('layout.layersSelected',{count:selected.size})+' '+t('layout.keyHint')
      :t('layout.selectLayer')
    replace.disabled=!canEdit
    reset.disabled=!canEdit||selection.startsWith('@')||!item
    remove.disabled=!canEdit||!selection.startsWith('@')
    add.disabled=!editing||!activeSurface()
    undo.disabled=!editing||!undoStack.length
    redo.disabled=!editing||!redoStack.length
    for(const [control,ready] of commands)control.disabled=!editing||!ready(nodes)
    for(const control of alignTargets)control.setAttribute('aria-pressed',String(control.dataset.target===alignTarget))
    const changes=changesBetween(baseline,layout)
    save.disabled=loading||saving||!changes.length
    updateDiff(changes)
    highlight()
  }
  file.onchange=async()=>{
    const chosen=file.files?.[0]
    file.value=''
    if(!chosen)return
    const surface=activeSurface()?.dataset.layoutSurface
    const selected=selection
    const decorate=useAsDecoration
    const extension:Record<string,string>={'image/png':'png','image/webp':'webp','image/jpeg':'jpg'}
    if(!extension[chosen.type]||chosen.size>8*1024*1024){say('layout.assetError');return}
    try {
      const image=await createImageBitmap(chosen)
      const scale=Math.min(1,300/Math.max(image.width,image.height))
      const width=Math.max(1,Math.round(image.width*scale)),height=Math.max(1,Math.round(image.height*scale))
      image.close()
      const data=await new Promise<string>((resolve,reject)=>{
        const reader=new FileReader()
        reader.onload=()=>resolve(String(reader.result));reader.onerror=reject;reader.readAsDataURL(chosen)
      })
      if(!editing||activeSurface()?.dataset.layoutSurface!==surface||selection!==selected||(!decorate&&!editableSelection()))return
      const before=snapshot()
      const id=crypto.randomUUID()
      const name=id+'.'+extension[chosen.type]
      if(decorate&&surface){
        (layout.decorations[surface]??=[]).push({id,image:name,x:790,y:420,width,height,order:1})
        selection='@'+id
        clearSelection(selection)
      }else{
        const item=current(true)
        if(!item)return
        item.image=name
      }
      assets[name]=data
      send();list();commit(before);say('layout.changed')
    } catch {say('layout.assetError')}
  }

  const save=button('layout.save',async()=>{
    finishDrag()
    saving=true
    sync()
    try {
      const checked=layoutSchema.parse(layout)
      const used=new Set([...Object.values(checked.elements),...Object.values(checked.decorations).flat()].map(item=>item.image))
      const files=Object.fromEntries(Object.entries(assets).filter(([name])=>used.has(name)))
      const result=await fetch('/__layout',{
        method:'PUT',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({layout:checked,assets:files,revision}),
      })
      if(result.status===409){say('layout.conflict');return}
      if(!result.ok)throw new Error(String(result.status))
      revision=(await result.json()).revision
      baseline=checked
      say('layout.saved')
    } catch {say('layout.saveError')}
    finally {saving=false;sync()}
  })
  const switchMode=button('layout.play',()=>{
    finishDrag()
    editing=!editing
    switchMode.textContent=t(editing?'layout.play':'layout.edit')
    switchMode.classList.toggle('is-playing',!editing)
    stageHint.hidden=!editing
    drawGuides()
    list()
  })
  search.oninput=()=>renderTree()
  function loadPreview() {
    const defaultLanguage=scene.value==='english'||scene.value==='completeEnglish'?'en':preferences.language
    automaticLanguage.textContent=t('layout.languageAuto',{language:t('language.'+defaultLanguage)})
    frameObserver?.disconnect()
    const preview=new URLSearchParams(context)
    preview.set('layout-preview',scene.value)
    preview.set('layout-language',language.value||defaultLanguage)
    frame.src='?'+preview
  }
  const leaving=el('dialog','layout-leaving')
  /** Back to the game, to the place on show. Where the player cannot be there, it says so first. */
  async function leave() {
    const shown=(frame.contentWindow as Window&{layoutPlace?():string}|null)?.layoutPlace?.()
    const place=new URLSearchParams(shown??context)
    if(!shown)place.set('layout-scene',scene.value)
    place.delete('layout')
    place.set('layout-resume','')
    if(await findPlace(place).catch(()=>undefined)){location.assign('?'+place);return}
    const stay=button('layout.leaveStay',()=>leaving.close(),'primary')
    stay.autofocus=true
    leaving.setAttribute('aria-label',t('layout.leaveTitle'))
    leaving.replaceChildren(el('h2','',[t('layout.leaveTitle')]),
      el('p','',[t('layout.leaveBody',{scene:t('layout.scenario.'+readScenario(place.get('layout-scene')))})]),
      el('footer','',[button('layout.leaveGo',()=>location.assign(location.pathname)),stay]))
    leaving.showModal()
  }
  scene.onchange=()=>{
    finishDrag()
    clearSelection()
    tree.replaceChildren()
    for (const key of [...context.keys()]) context.delete(key)
    loadPreview()
  }
  language.onchange=()=>{
    finishDrag()
    loadPreview()
  }
  size.onchange=()=>{stage.dataset.size=size.value;setView({zoom:1,x:0,y:0})}

  // Zoom and pan of the preview, in the style of a scene view: the wheel zooms around the pointer,
  // and the middle or right button, Space with the left button, or a drag on the empty backdrop pans.
  const zoomLabel=el('span','layout-zoom-level')
  const resetView=button('layout.resetView',()=>setView({zoom:1,x:0,y:0}),'layout-reset-view')
  resetView.title=t('layout.resetView')+' (Shift+1)'
  function setView(next:View) {
    view=next
    viewport.style.transform=isFitted(view)?'':`translate(${view.x}px,${view.y}px) scale(${view.zoom})`
    viewport.style.setProperty('--layout-zoom',String(view.zoom))
    zoomLabel.textContent=t('layout.zoomLevel',{percent:Math.round(view.zoom*100)})
    resetView.hidden=isFitted(view)
    zoomOut.disabled=view.zoom<=zoomLimits[0]
    zoomIn.disabled=view.zoom>=zoomLimits[1]
  }
  function zoomAt(factor:number,clientX:number,clientY:number) {
    const outer=stage.getBoundingClientRect()
    setView(zoomAround(view,factor,clientX-outer.left-viewport.offsetLeft,clientY-outer.top-viewport.offsetTop))
  }
  function zoomCenter(factor:number) {
    const outer=stage.getBoundingClientRect()
    zoomAt(factor,outer.left+outer.width/2,outer.top+outer.height/2)
  }
  const zoomOut=tool('layout.zoomOut','zoomOut',()=>zoomCenter(1/1.25))
  const zoomIn=tool('layout.zoomIn','zoomIn',()=>zoomCenter(1.25))
  const frameSelected=tool('layout.frameSelection','frame',()=>frameSelection(),'F')
  function frameSelection() {
    const nodes=layers()
    const boxes=[...selected].map(id=>nodes.get(id)).flatMap(node=>{const box=node&&bounds(node);return box?[box]:[]})
    const game=gameBounds()
    if(!boxes.length||!game?.width){setView({zoom:1,x:0,y:0});return}
    const box=union(boxes),scale=game.width/1920,outer=stage.getBoundingClientRect()
    const width=Math.max(box.width*scale,1),height=Math.max(box.height*scale,1)
    const zoom=Math.max(zoomLimits[0],Math.min(zoomLimits[1],Math.min(outer.width*.6/width,outer.height*.6/height)))
    setView({
      zoom,
      x:outer.width/2-viewport.offsetLeft-zoom*(game.x+(box.x+box.width/2)*scale),
      y:outer.height/2-viewport.offsetTop-zoom*(game.y+(box.y+box.height/2)*scale),
    })
  }
  const wheelFactor=(event:WheelEvent)=>{
    const delta=event.deltaY*(event.deltaMode===1?16:event.deltaMode===2?400:1)
    return Math.exp(-Math.max(-200,Math.min(200,delta))*.0015)
  }
  /** Converts a point in the preview document to the editor window. */
  const fromFrame=(x:number,y:number)=>{
    const rect=frame.getBoundingClientRect()
    return {x:rect.left+x*view.zoom,y:rect.top+y*view.zoom}
  }
  function startPan(event:PointerEvent,owner:Element,inFrame:boolean) {
    const point=(source:PointerEvent)=>inFrame?fromFrame(source.clientX,source.clientY):{x:source.clientX,y:source.clientY}
    let last=point(event)
    owner.setPointerCapture(event.pointerId)
    stage.classList.add('is-panning')
    const move=(next:Event)=>{
      const pointer=next as PointerEvent
      if(pointer.pointerId!==event.pointerId)return
      const position=point(pointer)
      setView({...view,x:view.x+position.x-last.x,y:view.y+position.y-last.y})
      last=position
    }
    const end=(next:Event)=>{
      if((next as PointerEvent).pointerId!==event.pointerId)return
      owner.removeEventListener('pointermove',move)
      owner.removeEventListener('lostpointercapture',end)
      stage.classList.remove('is-panning')
    }
    owner.addEventListener('pointermove',move)
    owner.addEventListener('lostpointercapture',end)
  }
  stage.addEventListener('wheel',event=>{event.preventDefault();zoomAt(wheelFactor(event),event.clientX,event.clientY)},{passive:false})
  stage.addEventListener('pointerdown',event=>{
    if(event.target!==stage&&event.target!==viewport)return
    if(event.button>2)return
    event.preventDefault()
    if(event.button===0&&editing&&!spaceHeld&&!event.shiftKey&&!event.ctrlKey&&!event.metaKey&&selected.size){clearSelection();list()}
    startPan(event,stage,false)
  })
  stage.addEventListener('contextmenu',event=>event.preventDefault())
  function holdSpace(down:boolean) {
    if(spaceHeld===down)return
    spaceHeld=down
    stage.classList.toggle('is-pan-ready',down)
    doc()?.documentElement.toggleAttribute('data-layout-pan',down)
  }
  window.addEventListener('keyup',event=>{if(event.code==='Space')holdSpace(false)})
  window.addEventListener('blur',()=>holdSpace(false))

  frame.onload=()=>{
    const document=doc()
    if(!document)return
    frameObserver?.disconnect()
    frameObserver=new MutationObserver(records=>{
      if(records.some(record=>!(record.target instanceof document.defaultView!.Element && (record.target as Element).closest('.layout-decorations'))))list()
    })
    frameObserver.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['open']})
    const shell=document.createElement('style')
    shell.textContent=[
      '[data-layout-highlight]{outline:4px dashed #09a69f!important;outline-offset:3px!important}',
      '[data-layout-key]{outline-style:solid!important;outline-width:5px!important}',
      '[data-layout-hidden]{visibility:hidden!important}',
      // Its artwork and text let clicks through in play, but must be selectable here.
      'html[data-layout-editing] .complete-content>*{pointer-events:auto!important}',
      '[data-layout-shown]{visibility:visible!important}',
      'html[data-layout-pan],html[data-layout-pan] *{cursor:grab!important}',
    ].join('\n')
    document.head.append(shell)
    let drag:{start:Snapshot;x:number;y:number;box:Bounds;scale:number;id:number;
      items:{id:string;x:number;y:number}[]; peers:Bounds[]; moved:boolean; fixed?:Axis}|undefined
    let marquee:{x:number;y:number;id:number;additive:boolean;hit?:string;moved:boolean}|undefined
    const block=(event:Event)=>{event.preventDefault();event.stopImmediatePropagation()}
    finishDrag=()=>{
      if(!drag)return
      const before=drag.start
      drag=undefined
      drawGuides()
      commit(before)
    }
    const logical=(x:number,y:number)=>{
      const game=gameBounds()!
      const scale=1920/game.width
      return {x:(x-game.x)*scale,y:(y-game.y)*scale}
    }
    function finishMarquee(event:PointerEvent) {
      const box=marquee
      if(!box||box.id!==event.pointerId)return
      marquee=undefined
      marqueeBox.hidden=true
      if(!box.moved){
        if(box.hit)pick(box.hit,box.additive)
        else if(!box.additive){clearSelection();list()}
        return
      }
      const start=logical(box.x,box.y),end=logical(event.clientX,event.clientY)
      const area=fromCorners(start.x,start.y,end.x,end.y)
      const nodes=layers()
      const found=[...nodes].filter(([id,node])=>{
        const rect=bounds(node)
        return !isLocked(id)&&!isHidden(id)&&rect&&encloses(area,rect)
      })
      const outermost=found.filter(([,node])=>!found.some(([,other])=>other!==node&&other.contains(node))).map(([id])=>id)
      if(!box.additive)selected.clear()
      for(const id of outermost)selected.add(id)
      selection=outermost.at(-1)??[...selected].at(-1)??''
      list()
    }
    document.addEventListener('pointerdown',event=>{
      if(!editing)return
      if(event.button===1||event.button===2||(event.button===0&&spaceHeld)){
        block(event);finishDrag()
        startPan(event,document.documentElement,true)
        return
      }
      if(event.button!==0)return
      block(event)
      finishDrag()
      const nodes=layers()
      const scale=(gameBounds()?.width??0)/1920
      if(!scale)return
      const target=event.target as HTMLElement
      const hit=[...nodes].reverse().find(([id,node])=>{
        if(!id.startsWith('@')||isHidden(id))return false
        const box=node.getBoundingClientRect()
        return event.clientX>=box.left&&event.clientX<=box.right&&event.clientY>=box.top&&event.clientY<=box.bottom
      })?.[0]
      const element=target.closest<HTMLElement>('[data-layout-id]')?.dataset.layoutId
      const id=hit??(element&&nodes.has(element)?element:undefined)
      const additive=event.ctrlKey||event.metaKey||multi.checked
      document.defaultView?.focus()
      // Pressing on empty space, a locked layer or an unselected group starts a marquee; a click without dragging still picks it.
      const group=id?[...nodes.values()].some(node=>node!==nodes.get(id)&&nodes.get(id)!.contains(node)):false
      if(!id||isLocked(id)||(group&&!selected.has(id))){
        marquee={x:event.clientX,y:event.clientY,id:event.pointerId,additive,hit:id,moved:false}
        document.documentElement.setPointerCapture(event.pointerId)
        return
      }
      if(additive||!selected.has(id))pick(id,additive)
      if(!selected.has(id))return
      const items=targets(nodes).map(id=>({id,x:current(false,id)?.x??0,y:current(false,id)?.y??0}))
      const boxes=items.map(({id})=>bounds(nodes.get(id)!)!)
      if(!boxes.length)return
      const box=union(boxes)
      const peers=[...nodes].filter(([other,node])=>!isHidden(other)&&items.every(({id})=>{
        const moving=nodes.get(id)!
        return !node.contains(moving)&&!moving.contains(node)
      })).map(([,node])=>bounds(node)!).filter(Boolean)
      drag={start:snapshot(),x:event.clientX,y:event.clientY,box,scale,id:event.pointerId,items,peers,moved:false}
      target.setPointerCapture(event.pointerId)
    },true)
    document.addEventListener('pointermove',event=>{
      if(!editing)return
      if(marquee&&marquee.id===event.pointerId){
        if(!marquee.moved&&Math.hypot(event.clientX-marquee.x,event.clientY-marquee.y)<4)return
        marquee.moved=true
        const game=gameBounds()
        if(!game)return
        const area=fromCorners(marquee.x-game.x,marquee.y-game.y,event.clientX-game.x,event.clientY-game.y)
        Object.assign(marqueeBox.style,{left:area.x+'px',top:area.y+'px',width:area.width+'px',height:area.height+'px'})
        marqueeBox.hidden=false
        return
      }
      if(!drag||drag.id!==event.pointerId)return
      const dx=(event.clientX-drag.x)/drag.scale,dy=(event.clientY-drag.y)/drag.scale
      if(!drag.moved&&Math.hypot(dx,dy)*drag.scale<2)return
      drag.moved=true
      const raw={x:dx,y:dy}
      drag.fixed=event.shiftKey?(drag.fixed??(Math.abs(dx)>=Math.abs(dy)?'y':'x')):undefined
      const fixed=drag.fixed
      const guides:Partial<Record<Axis,number>>={}
      for(const axis of ['x','y'] as const) {
        const peerAnchors=snapObjects.checked?[axis==='x'?960:540,...drag.peers.flatMap(box=>anchors(box,axis))]:[]
        const adjustment=fixed===axis||event.altKey?{delta:fixed===axis?0:raw[axis],guide:undefined}:
          snapAxis(raw[axis],anchors(drag.box,axis),peerAnchors,snapGrid.checked?Number(spacing.value):0,5/drag.scale)
        const delta=limitDelta(adjustment.delta,drag.items,axis)
        if(delta===Math.round(adjustment.delta)&&adjustment.guide!==undefined)guides[axis]=adjustment.guide
        for(const item of drag.items) {
          updatePosition(item.id,axis,item[axis]+delta)
          prune(item.id,drag.start)
        }
      }
      send();sync(true);drawGuides(guides)
    },true)
    for(const type of ['pointerup','pointercancel','lostpointercapture'])document.addEventListener(type,event=>{
      const pointer=event as PointerEvent
      if(marquee?.id===pointer.pointerId){
        if(type==='pointercancel'){marquee=undefined;marqueeBox.hidden=true}
        else finishMarquee(pointer)
      }
      if(drag?.id===pointer.pointerId)finishDrag()
    },true)
    document.addEventListener('wheel',event=>{
      if(!editing)return
      block(event)
      const point=fromFrame(event.clientX,event.clientY)
      zoomAt(wheelFactor(event),point.x,point.y)
    },{capture:true,passive:false})
    for(const type of ['click','contextmenu','auxclick'])document.addEventListener(type,event=>{if(editing)block(event)},{capture:true,passive:false})
    document.addEventListener('keydown',event=>{if(editing){shortcut(event);block(event)}},true)
    document.addEventListener('keyup',event=>{if(event.code==='Space')holdSpace(false)},true)
    document.defaultView?.addEventListener('blur',()=>holdSpace(false))
    document.defaultView?.addEventListener('resize',()=>{drawGuides();sync()})
    send();list()
  }

  function limitDelta(delta:number,items:Pick<Placement,'x'|'y'>[],axis:Axis) {
    return Math.max(-3840-Math.min(...items.map(item=>item[axis])),
      Math.min(3840-Math.max(...items.map(item=>item[axis])),Math.round(delta)))
  }
  function nudge(axis:Axis,delta:number) {
    finishDrag()
    const items=targets().map(id=>({id,x:current(false,id)?.x??0,y:current(false,id)?.y??0}))
    if(!editing||!items.length)return
    const before=snapshot()
    const distance=limitDelta(delta,items,axis)
    for(const item of items)updatePosition(item.id,axis,item[axis]+distance)
    send();commit(before);drawGuides()
  }
  /** Moves each layer so that its box starts at the given logical coordinate. */
  function place(values:{id:string;box:Bounds;start:number}[],axis:Axis) {
    const offsets=values.map(({id,box,start})=>({id,value:(current(false,id)?.[axis]??0)+start-box[axis]}))
    if(offsets.some(({value})=>Math.abs(Math.round(value))>3840)){say('layout.boundsError');return false}
    for(const {id,value} of offsets)updatePosition(id,axis,value)
    return true
  }
  function align(axis:Axis,edge:0|1|2) {
    finishDrag()
    const nodes=layers()
    const key=alignTarget==='key'?keyLayer(nodes):undefined
    const reference=alignTarget==='canvas'?canvasBox:key?bounds(key):undefined
    const entries=targets(nodes).filter(id=>!key||nodes.get(id)!==key).map(id=>({id,box:bounds(nodes.get(id)!)!}))
    if(!editing||entries.length<(reference?1:2))return
    const box=reference??union(entries.map(entry=>entry.box))
    const before=snapshot()
    const anchor=anchors(box,axis)[edge]
    if(place(entries.map(({id,box})=>({id,box,start:box[axis]+anchor-anchors(box,axis)[edge]})),axis))send()
    commit(before);drawGuides()
  }
  const fixedGap=()=>gapInput.value===''||!Number.isFinite(gapInput.valueAsNumber)?undefined:Math.max(0,Math.round(gapInput.valueAsNumber))
  function spread(axis:Axis) {
    finishDrag()
    const nodes=layers()
    const entries=targets(nodes).map(id=>({id,box:bounds(nodes.get(id)!)!})).sort((a,b)=>a.box[axis]-b.box[axis])
    const gap=fixedGap()
    if(!editing||entries.length<(gap===undefined?3:2))return
    const span=union(entries.map(entry=>entry.box))
    if(gap===undefined&&extent(span,axis)<entries.reduce((sum,item)=>sum+extent(item.box,axis),0)){say('layout.spacingError');return}
    const starts=distribute(entries.map(entry=>entry.box),axis,gap)
    const before=snapshot()
    if(place(entries.map((entry,index)=>({...entry,start:starts[index]})),axis))send()
    commit(before);drawGuides()
  }
  function matchSize(keys:('width'|'height')[]) {
    finishDrag()
    const nodes=layers()
    const key=keyLayer(nodes)
    const others=targets(nodes).filter(id=>nodes.get(id)!==key)
    if(!editing||!key||!others.length)return
    const before=snapshot()
    for(const id of others){
      const node=nodes.get(id)!,item=current(true,id)!
      for(const name of keys)item[name]=cssSize(node,name,name==='width'?key.offsetWidth:key.offsetHeight)
    }
    send();commit(before);drawGuides()
  }
  const imageUrl=(name:string)=>assets[name]??new URL(import.meta.env.BASE_URL+'layout-art/'+name,location.href).href
  async function fitImageRatio() {
    finishDrag()
    const nodes=layers()
    const items=targets(nodes).flatMap(id=>{const image=current(false,id)?.image;return image?[{id,image}]:[]})
    if(!editing||!items.length)return
    const ratios=await Promise.all(items.map(async({image})=>{
      const picture=new Image()
      picture.src=imageUrl(image)
      try {await picture.decode();return picture.naturalHeight/picture.naturalWidth}
      catch {return 0}
    }))
    const before=snapshot()
    items.forEach(({id},index)=>{
      const node=layers().get(id)
      if(!node||!ratios[index])return
      current(true,id)!.height=cssSize(node,'height',node.offsetWidth*ratios[index])
    })
    send();commit(before);drawGuides()
  }
  function arrange(kind:Order) {
    finishDrag()
    const nodes=layers()
    const ids=targets(nodes)
    if(!editing||!ids.length)return
    const level=(id:string)=>{
      const node=nodes.get(id)!
      return current(false,id)?.order??(Number.parseInt(node.ownerDocument.defaultView!.getComputedStyle(node).zIndex)||0)
    }
    const top=Math.max(0,...[...nodes.keys()].map(level))
    const before=snapshot()
    for(const id of ids){
      const value=kind==='front'?top+1:kind==='back'?0:level(id)+(kind==='forward'?1:-1)
      current(true,id)!.order=Math.max(0,Math.min(999,value))
    }
    send();commit(before)
  }
  function shortcut(event:KeyboardEvent) {
    if(!editing||event.defaultPrevented||leaving.open)return
    const target=event.target as HTMLElement|null
    const tag=target?.tagName
    if(['INPUT','SELECT','TEXTAREA'].includes(tag??''))return
    const command=event.ctrlKey||event.metaKey
    if(command&&!event.altKey&&event.key.toLowerCase()==='z') {
      event.preventDefault()
      if(event.shiftKey)restore(redoStack,undoStack)
      else restore(undoStack,redoStack)
      return
    }
    if(command&&!event.altKey&&(event.code==='BracketRight'||event.code==='BracketLeft')) {
      event.preventDefault()
      const up=event.code==='BracketRight'
      arrange(event.shiftKey?(up?'front':'back'):(up?'forward':'backward'))
      return
    }
    if(event.altKey&&!command) {
      const action:Record<string,()=>void>={
        KeyA:()=>align('x',0),KeyD:()=>align('x',2),KeyW:()=>align('y',0),KeyS:()=>align('y',2),
        KeyH:()=>event.shiftKey?spread('x'):align('x',1),KeyV:()=>event.shiftKey?spread('y'):align('y',1),
      }
      if(action[event.code]){event.preventDefault();action[event.code]();return}
    }
    if(command||event.altKey)return
    if(event.code==='Space'&&!['BUTTON','SUMMARY','A'].includes(tag??'')){event.preventDefault();holdSpace(true);return}
    if(event.code==='KeyF'&&!event.shiftKey){event.preventDefault();frameSelection();return}
    if(event.code==='Digit1'&&event.shiftKey){event.preventDefault();setView({zoom:1,x:0,y:0});return}
    const direction=directions.find(([name])=>event.key==='Arrow'+name[0].toUpperCase()+name.slice(1))
    if(!direction)return
    event.preventDefault()
    nudge(direction[1],direction[2]*(event.shiftKey?10:1))
  }
  window.addEventListener('keydown',shortcut)

  // Commands with the condition that enables them.
  type Ready=(nodes:Map<string,HTMLElement>)=>boolean
  const commands:[HTMLButtonElement,Ready][]=[]
  const command=(control:HTMLButtonElement,ready:Ready)=>{commands.push([control,ready]);return control}
  const count=(nodes:Map<string,HTMLElement>)=>targets(nodes).length
  const othersThanKey=(nodes:Map<string,HTMLElement>)=>{
    const key=keyLayer(nodes)
    return key?targets(nodes).filter(id=>nodes.get(id)!==key).length:0
  }
  const alignReady:Ready=nodes=>alignTarget==='canvas'?count(nodes)>=1:alignTarget==='key'?othersThanKey(nodes)>=1:count(nodes)>=2
  const directions=[['left','x',-1],['right','x',1],['up','y',-1],['down','y',1]] as const
  const nudges=directions.map(([name,axis,sign])=>command(tool('layout.'+name,name,()=>nudge(axis,sign)),nodes=>count(nodes)>=1))
  const alignTools=([
    ['alignLeft','x',0,'Alt+A'],['alignCenterX','x',1,'Alt+H'],['alignRight','x',2,'Alt+D'],
    ['alignTop','y',0,'Alt+W'],['alignCenterY','y',1,'Alt+V'],['alignBottom','y',2,'Alt+S'],
  ] as const).map(([name,axis,edge,keys])=>command(tool('layout.'+name,name,()=>align(axis,edge),keys),alignReady))
  const spreadTools=([['spaceX','x','Alt+Shift+H'],['spaceY','y','Alt+Shift+V']] as const)
    .map(([name,axis,keys])=>command(tool('layout.'+name,name,()=>spread(axis),keys),nodes=>count(nodes)>=(fixedGap()===undefined?3:2)))
  const gapInput=el('input');gapInput.type='number';gapInput.min='0';gapInput.max='3840';gapInput.step='1'
  gapInput.placeholder=t('layout.auto')
  gapInput.oninput=()=>sync()
  const matchTools=([['matchWidth',['width']],['matchHeight',['height']],['matchSize',['width','height']]] as const)
    .map(([name,keys])=>command(tool('layout.'+name,name,()=>matchSize([...keys])),nodes=>othersThanKey(nodes)>=1))
  const ratioTool=command(tool('layout.imageRatio','imageRatio',()=>void fitImageRatio()),
    nodes=>targets(nodes).some(id=>Boolean(current(false,id)?.image)))
  const orderTools=([
    ['bringFront','front','Ctrl+Shift+]'],['bringForward','forward','Ctrl+]'],
    ['sendBackward','backward','Ctrl+['],['sendBack','back','Ctrl+Shift+['],
  ] as const).map(([name,kind,keys])=>command(tool('layout.'+name,name,()=>arrange(kind),keys),nodes=>count(nodes)>=1))
  const alignTargets=(['selection','key','canvas'] as const).map(target=>{
    const control=button('layout.alignTo.'+target,()=>{alignTarget=target;sync()},'layout-segment')
    control.dataset.target=target
    return control
  })

  // Rotation handle above a single selected layer. Shift snaps to 15°.
  let rotating=false
  function drawRotateHandle(nodes=layers()) {
    const ids=targets(nodes)
    const node=ids.length===1&&selected.size===1?nodes.get(ids[0]):undefined
    const box=node&&bounds(node)
    const game=gameBounds()
    rotateHandle.hidden=!editing||!box||!game
    if(!box||!game)return
    const scale=game.width/1920
    rotateHandle.style.left=(box.x+box.width/2)*scale+'px'
    rotateHandle.style.top=box.y*scale+'px'
    rotateHandle.dataset.id=ids[0]
  }
  rotateHandle.addEventListener('pointerdown',event=>{
    if(event.button!==0||!editing)return
    event.preventDefault();event.stopPropagation()
    finishDrag()
    const id=rotateHandle.dataset.id
    const node=id?layers().get(id):undefined
    const box=node&&bounds(node)
    if(!id||!box)return
    const rect=canvas.getBoundingClientRect()
    const center={x:rect.left+(box.x+box.width/2)/1920*rect.width,y:rect.top+(box.y+box.height/2)/1080*rect.height}
    const angle=(pointer:PointerEvent)=>Math.atan2(pointer.clientY-center.y,pointer.clientX-center.x)*180/Math.PI
    const start=angle(event),initial=current(false,id)?.rotation??0,before=snapshot()
    rotating=true
    rotateHandle.setPointerCapture(event.pointerId)
    const move=(pointer:PointerEvent)=>{
      const value=normalizeAngle(initial+angle(pointer)-start,pointer.shiftKey?15:0)
      const item=current(true,id)!
      if(value)item.rotation=value
      else delete item.rotation
      prune(id,before)
      send();sync(true)
    }
    const end=()=>{
      rotateHandle.removeEventListener('pointermove',move)
      rotateHandle.removeEventListener('lostpointercapture',end)
      rotating=false
      commit(before);drawGuides()
    }
    rotateHandle.addEventListener('pointermove',move)
    rotateHandle.addEventListener('lostpointercapture',end)
  })

  // Design overlay: a local image laid over the preview for checking against the mock-up. It is never saved.
  let referenceUrl=''
  const referenceFile=el('input');referenceFile.type='file';referenceFile.accept='image/*';referenceFile.hidden=true
  const chooseReference=button('layout.referenceChoose',()=>referenceFile.click())
  const showReference=checkbox()
  const referenceOpacity=el('input');referenceOpacity.type='range';referenceOpacity.min='0';referenceOpacity.max='100';referenceOpacity.value='50'
  const referenceBlend=el('select','',[option('normal',t('layout.referenceBlend.normal')),option('difference',t('layout.referenceBlend.difference'))])
  const removeReference=button('layout.referenceRemove',()=>{
    if(referenceUrl)URL.revokeObjectURL(referenceUrl)
    referenceUrl=''
    reference.removeAttribute('src')
    updateReference()
  })
  referenceFile.onchange=()=>{
    const chosen=referenceFile.files?.[0]
    referenceFile.value=''
    if(!chosen)return
    if(referenceUrl)URL.revokeObjectURL(referenceUrl)
    referenceUrl=URL.createObjectURL(chosen)
    reference.src=referenceUrl
    showReference.checked=true
    updateReference()
  }
  function updateReference() {
    reference.hidden=!referenceUrl||!showReference.checked
    reference.style.opacity=String(Number(referenceOpacity.value)/100)
    reference.style.mixBlendMode=referenceBlend.value
    for(const control of [showReference,referenceOpacity,referenceBlend,removeReference])control.disabled=!referenceUrl
    chooseReference.textContent=t(referenceUrl?'layout.referenceReplace':'layout.referenceChoose')
  }
  showReference.onchange=referenceOpacity.oninput=referenceBlend.onchange=updateReference

  function drawGuides(guides:Partial<Record<Axis,number>>={}) {
    const game=gameBounds()
    for(const layer of [canvas,reference])Object.assign(layer.style,game?.width?{
      left:game.x+'px',top:game.y+'px',width:game.width+'px',height:game.height+'px',
    }:{})
    canvas.hidden=!editing||!game?.width
    if(!editing||!game?.width)return
    const scale=game.width/1920
    canvas.style.setProperty('--layout-grid-size',Number(spacing.value)*scale+'px')
    canvas.firstElementChild?.toggleAttribute('hidden',!showGrid.checked)
    canvas.querySelectorAll('.layout-guide,.layout-gap').forEach(node=>node.remove())
    for(const axis of ['x','y'] as const) {
      const coordinate=guides[axis]
      if(coordinate===undefined)continue
      const line=el('div','layout-guide layout-guide-'+axis)
      line.style[axis==='x'?'left':'top']=coordinate*scale+'px'
      canvas.append(line)
    }
    const nodes=layers()
    if(!rotating)drawRotateHandle(nodes)
    const boxes=targets(nodes).map(id=>bounds(nodes.get(id)!)!).filter(Boolean)
    if(boxes.length!==2)return
    for(const axis of ['x','y'] as const) {
      const [first,second]=[...boxes].sort((a,b)=>a[axis]-b[axis])
      const start=first[axis]+extent(first,axis),distance=second[axis]-start
      if(distance<=0)continue
      const cross=axis==='x'?'y':'x'
      const overlapStart=Math.max(first[cross],second[cross])
      const overlapEnd=Math.min(first[cross]+extent(first,cross),second[cross]+extent(second,cross))
      const gap=el('div','layout-gap layout-gap-'+axis,[t('layout.gap',{distance:Math.round(distance)})])
      gap.style[axis==='x'?'left':'top']=start*scale+'px'
      gap.style[axis==='x'?'width':'height']=distance*scale+'px'
      gap.style[axis==='x'?'top':'left']=((overlapStart+overlapEnd)/2)*scale+'px'
      canvas.append(gap)
    }
  }
  showGrid.onchange=spacing.onchange=()=>drawGuides()
  new ResizeObserver(()=>drawGuides()).observe(stage)
  function updateDiff(entries:ReturnType<typeof changesBetween>) {
    const changes=entries.map(({id,previous,current})=>{
      const lines=diffProperties.flatMap(key=>previous?.[key]===current?.[key]?[]:[
        t('layout.diffValue',{field:t('layout.'+key),before:String(previous?.[key]??'—'),after:String(current?.[key]??'—')}),
      ])
      const statusKey=previous?(current?'layout.diffUpdated':'layout.diffRemoved'):'layout.diffAdded'
      return el('li','',[el('strong','',[t(statusKey,{id})]),el('ul','',lines.map(line=>el('li','',[line])))])
    })
    diffCount.textContent=t('layout.diffCount',{count:changes.length})
    diffList.replaceChildren(...changes)
  }

  // Panel layout.
  search.placeholder=t('layout.search')
  switchMode.classList.add('layout-mode')
  save.classList.add('layout-save')
  const heading=(key:string)=>el('h2','layout-section-title',[t(key)])
  const caption=(key:string)=>el('h3','layout-group-title',[t(key)])
  const disclosure=(key:string,content:HTMLElement)=>el('details','layout-disclosure',[
    el('summary','',[t(key)]),content,
  ])
  const toolbar=(controls:HTMLElement[],key?:string)=>{
    const node=el('div','layout-toolbar',controls)
    node.setAttribute('role','group')
    if(key)node.setAttribute('aria-label',t(key))
    return node
  }
  const row=(key:string,content:HTMLElement[])=>el('div','layout-row',[el('span','layout-row-label',[t(key)]),...content])
  const segmented=toolbar(alignTargets,'layout.alignTo')
  segmented.classList.add('layout-segmented')
  const positionFields=el('div','layout-position',[
    coordinates,
    el('div','layout-group',[caption('layout.groupPosition'),el('div','layout-fields',[
      field('layout.absoluteX','X',absolute.x),field('layout.absoluteY','Y',absolute.y),
      field('layout.x','ΔX',fields.x),field('layout.y','ΔY',fields.y),
    ])]),
    el('div','layout-group',[caption('layout.groupSize'),el('div','layout-fields layout-fields-linked',[
      field('layout.width','W',fields.width),aspect,field('layout.height','H',fields.height),
    ])]),
    el('div','layout-group',[caption('layout.groupTransform'),el('div','layout-fields',[
      field('layout.rotation','↻',fields.rotation,'°'),field('layout.scale','⤢',fields.scale,'%'),
      field('layout.opacity','◐',fields.opacity,'%'),field('layout.order','Z',fields.order),
    ]),row('layout.groupFlip',[toolbar(flips,'layout.groupFlip')])]),
  ])
  const gapField=field('layout.fixedGap','↔',gapInput,'px')
  gapField.classList.add('layout-gap-field')
  const referenceControls=el('div','layout-reference-controls',[
    el('div','layout-fields',[chooseReference,removeReference]),
    el('div','layout-switches',[
      label('layout.referenceShow',showReference),label('layout.referenceOpacity',referenceOpacity),
      label('layout.referenceBlend',referenceBlend),
    ]),
    el('p','layout-hint',[t('layout.referenceHint')]),
  ])
  const shortcutList=el('dl','layout-shortcuts',([
    ['F','layout.frameSelection'],['Shift+1','layout.resetView'],['layout.keysPan','layout.pan'],['layout.keysZoom','layout.zoom'],
    ['layout.keysMarquee','layout.marquee'],['Alt+A / D / W / S','layout.keysAlignEdges'],['Alt+H / V','layout.keysAlignCenters'],
    ['Alt+Shift+H / V','layout.keysSpread'],['Ctrl+] / [','layout.keysOrder'],['Shift','layout.keysRotate'],['↑ ↓ ← →','layout.keysNudge'],
  ] as const).flatMap(([keys,action])=>[el('dt','',[keys.startsWith('layout.')?t(keys):keys]),el('dd','',[t(action)])]))
  const viewControls=el('div','layout-view',[zoomOut,zoomLabel,zoomIn,frameSelected,resetView])
  viewControls.setAttribute('role','group')
  viewControls.setAttribute('aria-label',t('layout.view'))
  const bar=el('header','layout-bar',[
    el('h1','',[t('layout.open')]),
    el('div','layout-preview-options',[
      label('layout.scenario',scene),label('layout.resolution',size),label('layout.language',language),
    ]),
    viewControls,
    el('div','layout-bar-actions',[switchMode,button('layout.exit',()=>{void leave()})]),
  ])
  const inspector=el('aside','layout-inspector',[
    el('div','layout-inspector-header',[heading('layout.inspector'),el('div','layout-history',[undo,redo])]),
    el('div','layout-inspector-scroll',[
      el('section','layout-section layout-layers',[
        el('div','layout-section-header',[heading('layout.layers'),label('layout.multiSelect',multi)]),
        search,tree,
      ]),
      el('section','layout-section layout-arrange',[
        heading('layout.arrange'),
        row('layout.alignTo',[segmented]),
        row('layout.alignRow',[toolbar(alignTools.slice(0,3)),toolbar(alignTools.slice(3))]),
        row('layout.distribute',[toolbar(spreadTools),gapField]),
        row('layout.matchSizes',[toolbar([...matchTools,ratioTool])]),
        row('layout.stacking',[toolbar(orderTools)]),
        row('layout.nudge',[toolbar(nudges)]),
      ]),
      el('section','layout-section',[
        heading('layout.properties'),selectionHint,positionFields,
        disclosure('layout.art',el('div','layout-fields',[replace,add,remove,reset])),
      ]),
      el('section','layout-section',[
        heading('layout.canvas'),
        el('div','layout-switches',[label('layout.grid',showGrid),label('layout.snapGrid',snapGrid),
          label('layout.snapObjects',snapObjects),label('layout.gridSize',spacing)]),
        disclosure('layout.reference',referenceControls),
        disclosure('layout.shortcuts',shortcutList),
      ]),
    ]),
    el('div','layout-inspector-footer',[file,referenceFile,differences,save,status]),
  ])
  app.replaceChildren(el('main','layout-workspace',[bar,el('div','layout-body',[stage,inspector]),leaving]))
  setView(view)
  updateReference()
  loadPreview()
  fetch('/__layout').then(async response=>{
    if(!response.ok)throw new Error(String(response.status))
    const data=await response.json()
    revision=data.revision
    const changed=pending()
    baseline=layoutSchema.parse(data.layout)
    if(!changed){layout=structuredClone(baseline);send()}
    loading=false
    list()
  }).catch(()=>say('layout.saveError'))
  sync()
}
