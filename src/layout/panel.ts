import { button, el, icon } from '../screens/dom'
import { t } from '../i18n'
import { languages, preferences } from '../state/progress'
import { layoutSchema, type Layout, type Placement } from './schema'
import { anchors, clampOffset, extent, layoutEntries, snapAxis, type Axis, type Bounds } from './editing'
import { readScenario, scenarios } from './scenarios'
import defaults from './layout.json'
import './panel.css'

const properties = ['x','y','width','height','order'] as const
const diffProperties = [...properties,'image'] as const
const samePlacement = (left?:Placement,right?:Placement) =>
  Boolean(left)===Boolean(right)&&diffProperties.every(key=>left?.[key]===right?.[key])
function changesBetween(before:Layout,after:Layout) {
  const old=layoutEntries(before),next=layoutEntries(after)
  return [...new Set([...old.keys(),...next.keys()])].flatMap(id=>{
    const previous=old.get(id),current=next.get(id)
    return samePlacement(previous,current)?[]:[{id,previous,current}]
  })
}

export function mountLayoutPanel(app: HTMLElement, params: URLSearchParams) {
  let layout=layoutSchema.parse(defaults)
  let revision=''
  let assets: Record<string,string> = {}
  let selection=''
  let editing=true
  let baseline=structuredClone(layout)
  let loading=true
  let saving=false
  const selected=new Set<string>()
  const locked=new Set<string>()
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
  const scene=el('select','',scenarios.map(id=>option(id,t('layout.scenario.'+id))))
  scene.value=readScenario(params.get('layout-scene'))
  const context=new URLSearchParams(params)
  context.delete('layout')
  context.delete('layout-scene')
  const size=el('select','',[option('wide','1920 × 1080'),option('deck','1280 × 800')])
  const automaticLanguage=option('','')
  const language=el('select','',[automaticLanguage,...languages.map(id=>option(id,t('language.'+id)))])
  const search=el('input');search.type='search'
  const tree=el('div','layout-tree')
  const multi=el('input');multi.type='checkbox'
  const undo=button('layout.undo',()=>restore(undoStack,redoStack))
  const redo=button('layout.redo',()=>restore(redoStack,undoStack))
  const showGrid=el('input');showGrid.type='checkbox'
  const snapGrid=el('input');snapGrid.type='checkbox'
  const snapObjects=el('input');snapObjects.type='checkbox';snapObjects.checked=true
  const spacing=el('select','',[8,16,32].map(value=>option(String(value),String(value)+' px')))
  const canvas=el('div','layout-guides',[el('div','layout-grid')])
  const diffList=el('ul','layout-diff')
  const diffCount=el('summary')
  const differences=el('details','layout-review',[diffCount,diffList])
  const frame=el('iframe')
  frame.title=t('layout.preview')
  const stage=el('div','layout-stage',[frame,canvas])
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
  function canMove(id:string, nodes=layers()) {
    const node=nodes.get(id)
    return !!node&&!isLocked(id)&&![...nodes].some(([other,child])=>other!==id&&isLocked(other)&&node.contains(child))
  }
  function targets(nodes=layers()) {
    const active=[...selected].filter(id=>canMove(id,nodes))
    return active.filter(id=>!active.some(other=>other!==id&&nodes.get(other)!.contains(nodes.get(id)!)))
  }
  function highlight() {
    for(const node of doc()?.querySelectorAll<HTMLElement>('[data-layout-highlight]')??[])delete node.dataset.layoutHighlight
    const nodes=layers()
    if(editing)for(const id of selected)nodes.get(id)?.setAttribute('data-layout-highlight','')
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
        rows.append(el('li','',[el('div','layout-layer',[toggle,select,lock]),isClosed?null:child]))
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
  const fields=Object.fromEntries(properties.map(key=>{
    const input=el('input');input.type='number';input.step='1'
    input.min=key==='x'||key==='y'?'-3840':key==='order'?'0':'1'
    input.max=key==='order'?'999':'3840'
    input.onchange=()=>{
      if(!editableSelection())return
      const before=snapshot()
      const item=current(true)
      if(!item)return
      if(input.value===''&&key!=='x'&&key!=='y'&&!(selection.startsWith('@')&&(key==='width'||key==='height')))delete item[key]
      else item[key]=Math.max(Number(input.min),Math.min(Number(input.max),Math.round(input.valueAsNumber||0)))
      send();commit(before);sync()
      input.value=item[key]?.toString()??''
    }
    return [key,input]
  })) as Record<typeof properties[number],HTMLInputElement>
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
    if(moving)return
    positionFields.hidden=selected.size!==1
    selectionHint.hidden=selected.size===1
    selectionHint.textContent=selected.size>1
      ?t('layout.layersSelected',{count:selected.size})
      :t('layout.selectLayer')
    replace.disabled=!canEdit
    reset.disabled=!canEdit||selection.startsWith('@')||!item
    remove.disabled=!canEdit||!selection.startsWith('@')
    add.disabled=!editing||!activeSurface()
    undo.disabled=!editing||!undoStack.length
    redo.disabled=!editing||!redoStack.length
    const targetCount=targets(nodes).length
    for(const control of [...nudges,...alignControls])control.disabled=!editing||targetCount<Number(control.dataset.minimum)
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
  size.onchange=()=>{stage.dataset.size=size.value}
  frame.onload=()=>{
    const document=doc()
    if(!document)return
    frameObserver?.disconnect()
    frameObserver=new MutationObserver(records=>{
      if(records.some(record=>!(record.target instanceof document.defaultView!.Element && (record.target as Element).closest('.layout-decorations'))))list()
    })
    frameObserver.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['open']})
    const shell=document.createElement('style')
    shell.textContent='[data-layout-highlight]{outline:4px dashed #09a69f!important;outline-offset:3px!important}'
    document.head.append(shell)
    let drag:{start:Snapshot;x:number;y:number;box:Bounds;scale:number;id:number;
      items:{id:string;x:number;y:number}[]; peers:Bounds[]; moved:boolean; fixed?:Axis}|undefined
    const block=(event:Event)=>{event.preventDefault();event.stopImmediatePropagation()}
    finishDrag=()=>{
      if(!drag)return
      const before=drag.start
      drag=undefined
      drawGuides()
      commit(before)
    }
    document.addEventListener('pointerdown',event=>{
      if(!editing||event.button!==0)return
      block(event)
      finishDrag()
      const nodes=layers()
      const scale=(gameBounds()?.width??0)/1920
      if(!scale)return
      const target=event.target as HTMLElement
      const hit=[...nodes].reverse().find(([id,node])=>{
        if(!id.startsWith('@'))return false
        const box=node.getBoundingClientRect()
        return event.clientX>=box.left&&event.clientX<=box.right&&event.clientY>=box.top&&event.clientY<=box.bottom
      })?.[0]
      const element=target.closest<HTMLElement>('[data-layout-id]')?.dataset.layoutId
      const id=hit??(element&&nodes.has(element)?element:undefined)
      const additive=event.ctrlKey||event.metaKey||multi.checked
      document.defaultView?.focus()
      if(!id){if(!additive){clearSelection();list()}return}
      if(additive||!selected.has(id))pick(id,additive)
      if(!selected.has(id)||isLocked(id))return
      const items=targets(nodes).map(id=>({id,x:current(false,id)?.x??0,y:current(false,id)?.y??0}))
      const boxes=items.map(({id})=>bounds(nodes.get(id)!)!)
      if(!boxes.length)return
      const box=union(boxes)
      const peers=[...nodes.values()].filter(node=>items.every(({id})=>{
        const moving=nodes.get(id)!
        return !node.contains(moving)&&!moving.contains(node)
      })).map(node=>bounds(node)!).filter(Boolean)
      drag={start:snapshot(),x:event.clientX,y:event.clientY,box,scale,id:event.pointerId,items,peers,moved:false}
      target.setPointerCapture(event.pointerId)
    },true)
    document.addEventListener('pointermove',event=>{
      if(!editing||!drag||drag.id!==event.pointerId)return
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
          const original=drag.start.layout.elements[item.id]
          const value=layout.elements[item.id]
          if(!original&&value?.x===0&&value.y===0)delete layout.elements[item.id]
        }
      }
      send();sync(true);drawGuides(guides)
    },true)
    for(const type of ['pointerup','pointercancel','lostpointercapture'])document.addEventListener(type,event=>{
      if(drag?.id===(event as PointerEvent).pointerId)finishDrag()
    },true)
    for(const type of ['click','contextmenu','wheel'])document.addEventListener(type,event=>{if(editing)block(event)},{capture:true,passive:false})
    document.addEventListener('keydown',event=>{if(editing){shortcut(event);block(event)}},true)
    document.defaultView?.addEventListener('resize',()=>{drawGuides();sync()})
    send();list()
  }

  function union(boxes:Bounds[]):Bounds {
    const x=Math.min(...boxes.map(box=>box.x)),y=Math.min(...boxes.map(box=>box.y))
    return {x,y,width:Math.max(...boxes.map(box=>box.x+box.width))-x,height:Math.max(...boxes.map(box=>box.y+box.height))-y}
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
  const directions=[['left','x',-1],['right','x',1],['up','y',-1],['down','y',1]] as const
  const nudges=directions.map(([name,axis,sign])=>{
    const control=button('layout.'+name,()=>nudge(axis,sign))
    control.dataset.minimum='1'
    return control
  })
  function shortcut(event:KeyboardEvent) {
    if(!editing||event.defaultPrevented)return
    const tag=(event.target as HTMLElement|null)?.tagName
    if(['INPUT','SELECT','TEXTAREA'].includes(tag??''))return
    if((event.ctrlKey||event.metaKey)&&!event.altKey&&event.key.toLowerCase()==='z') {
      event.preventDefault()
      if(event.shiftKey)restore(redoStack,undoStack)
      else restore(undoStack,redoStack)
      return
    }
    const direction=directions.find(([name])=>event.key==='Arrow'+name[0].toUpperCase()+name.slice(1))
    if(!direction||event.ctrlKey||event.metaKey||event.altKey)return
    event.preventDefault()
    nudge(direction[1],direction[2]*(event.shiftKey?10:1))
  }
  window.addEventListener('keydown',shortcut)
  function align(axis:Axis,edge:0|1|2|'space') {
    finishDrag()
    const nodes=layers()
    const entries=targets(nodes).map(id=>({id,box:bounds(nodes.get(id)!)!}))
      .sort((a,b)=>a.box[axis]-b.box[axis])
    if(entries.length<(edge==='space'?3:2))return
    const before=snapshot()
    const box=union(entries.map(entry=>entry.box))
    if(edge==='space') {
      const gap=(extent(box,axis)-entries.reduce((sum,item)=>sum+extent(item.box,axis),0))/(entries.length-1)
      if(gap<0){say('layout.spacingError');return}
      let start=box[axis]
      const values=entries.map(({id,box})=>{
        const value=(current(false,id)?.[axis]??0)+start-box[axis]
        start+=extent(box,axis)+gap
        return {id,value}
      })
      if(values.some(({value})=>Math.abs(Math.round(value))>3840)){say('layout.boundsError');return}
      for(const {id,value} of values)updatePosition(id,axis,value)
    }else {
      const anchor=anchors(box,axis)[edge]
      const values=entries.map(({id,box})=>({id,value:(current(false,id)?.[axis]??0)+anchor-anchors(box,axis)[edge]}))
      if(values.some(({value})=>Math.abs(Math.round(value))>3840)){say('layout.boundsError');return}
      for(const {id,value} of values)updatePosition(id,axis,value)
    }
    send();commit(before);drawGuides()
  }
  const alignControls=([
    ['alignLeft','x',0],['alignCenterX','x',1],['alignRight','x',2],['spaceX','x','space'],
    ['alignTop','y',0],['alignCenterY','y',1],['alignBottom','y',2],['spaceY','y','space'],
  ] as const).map(([name,axis,edge])=>{
    const control=button('layout.'+name,()=>align(axis,edge))
    control.dataset.minimum=edge==='space'?'3':'2'
    return control
  })
  function drawGuides(guides:Partial<Record<Axis,number>>={}) {
    const game=gameBounds()
    canvas.hidden=!editing||!game?.width
    if(!editing||!game?.width)return
    const outer=stage.getBoundingClientRect(),preview=frame.getBoundingClientRect()
    Object.assign(canvas.style,{
      left:preview.left-outer.left+game.x+'px',top:preview.top-outer.top+game.y+'px',
      width:game.width+'px',height:game.height+'px',
    })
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
        t('layout.diffValue',{field:t('layout.'+key),before:previous?.[key]??'—',after:current?.[key]??'—'}),
      ])
      const statusKey=previous?(current?'layout.diffUpdated':'layout.diffRemoved'):'layout.diffAdded'
      return el('li','',[el('strong','',[t(statusKey,{id})]),el('ul','',lines.map(line=>el('li','',[line])))])
    })
    diffCount.textContent=t('layout.diffCount',{count:changes.length})
    diffList.replaceChildren(...changes)
  }
  search.placeholder=t('layout.search')
  switchMode.classList.add('layout-mode')
  save.classList.add('layout-save')
  const heading=(key:string)=>el('h2','layout-section-title',[t(key)])
  const disclosure=(key:string,content:HTMLElement)=>el('details','layout-disclosure',[
    el('summary','',[t(key)]),content,
  ])
  const positionFields=el('div','layout-position',[
    coordinates,
    el('div','layout-fields',[label('layout.absoluteX',absolute.x),label('layout.absoluteY',absolute.y)]),
    el('div','layout-fields',[...properties.map(key=>label('layout.'+key,fields[key]))]),
  ])
  const bar=el('header','layout-bar',[
    el('h1','',[t('layout.open')]),
    el('div','layout-preview-options',[
      label('layout.scenario',scene),label('layout.resolution',size),label('layout.language',language),
    ]),
    el('div','layout-bar-actions',[switchMode,button('layout.exit',()=>location.assign(location.pathname))]),
  ])
  const inspector=el('aside','layout-inspector',[
    el('div','layout-inspector-header',[heading('layout.inspector'),el('div','layout-history',[undo,redo])]),
    el('div','layout-inspector-scroll',[
      el('section','layout-section layout-layers',[
        el('div','layout-section-header',[heading('layout.layers'),label('layout.multiSelect',multi)]),
        search,tree,
      ]),
      el('section','layout-section',[
        heading('layout.properties'),selectionHint,positionFields,
        disclosure('layout.align',el('div','layout-fields',[...nudges,...alignControls])),
        disclosure('layout.art',el('div','layout-fields',[replace,add,remove,reset])),
      ]),
      el('section','layout-section',[
        heading('layout.canvas'),
        el('div','layout-switches',[label('layout.grid',showGrid),label('layout.snapGrid',snapGrid),
          label('layout.snapObjects',snapObjects),label('layout.gridSize',spacing)]),
      ]),
    ]),
    el('div','layout-inspector-footer',[file,differences,save,status]),
  ])
  app.replaceChildren(el('main','layout-workspace',[bar,el('div','layout-body',[stage,inspector])]))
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
