import { button, el } from '../screens/dom'
import { t } from '../i18n'
import { layoutSchema, type Layout, type Placement } from './schema'
import defaults from './layout.json'
import './panel.css'

const scenarios = ['title','category','list','level','openings','failed','complete','completeLast','english','completeEnglish',
  'notes','notePage','pause','howto','settings','credits','community','browse','detail','workshop','editor']
const properties = ['x','y','width','height','order'] as const

export function mountLayoutPanel(app: HTMLElement) {
  let layout=layoutSchema.parse(defaults)
  let revision=''
  let assets: Record<string,string> = {}
  let selection=''
  let editing=true
  let pending=false
  let frameObserver:MutationObserver|undefined
  const dirty = () => { pending=true }
  window.addEventListener('beforeunload',event=>{if(pending)event.preventDefault()})

  const option=(value:string,label:string)=>{
    const node=el('option','',[label]);node.value=value;return node
  }
  const scene=el('select','',scenarios.map(id=>option(id,t('layout.scenario.'+id))))
  const size=el('select','',[option('wide','1920 × 1080'),option('deck','1280 × 800')])
  const objects=el('select')
  const frame=el('iframe')
  frame.title=t('layout.preview')
  const stage=el('div','layout-stage',[frame])
  const coordinates=el('p','layout-coordinates')
  const status=el('p','layout-status')
  status.setAttribute('role','status')
  const say=(key:string)=>{status.textContent=t(key)}
  const label=(key:string,node:HTMLElement)=>{node.setAttribute('aria-label',t(key));return el('label','',[t(key),node])}
  const doc=()=>frame.contentDocument
  const activeSurface=()=>{
    const surfaces=Array.from(doc()?.querySelectorAll<HTMLElement>('[data-layout-surface]')??[])
    return surfaces.filter(node=>node.tagName!=='DIALOG'||node.hasAttribute('open')).at(-1)
  }
  const current=(create=false):Placement|undefined=>{
    if(!selection)return
    if(selection.startsWith('@'))return layout.decorations[activeSurface()?.dataset.layoutSurface??'']?.find(item=>item.id===selection.slice(1))
    if(create)return layout.elements[selection]??=( {x:0,y:0} )
    return layout.elements[selection]
  }
  function send() {
    frame.contentWindow?.dispatchEvent(new CustomEvent('layout-preview',{detail:{layout,assets}}))
    highlight()
  }
  function highlight() {
    for(const node of doc()?.querySelectorAll<HTMLElement>('[data-layout-highlight]')??[])delete node.dataset.layoutHighlight
    coordinates.textContent=''
    if(!selection)return
    const surface=activeSurface()
    const node=selection.startsWith('@')?surface?.querySelector<HTMLElement>('[data-layout-decoration="'+selection.slice(1)+'"]'):
      elements().find(node=>node.dataset.layoutId===selection)
    const game=doc()?.querySelector('.stage')?.getBoundingClientRect()
    if(!node||!game?.width)return
    const bounds=node.getBoundingClientRect()
    const factor=1920/game.width
    coordinates.textContent=t('layout.position',{
      x:Math.round((bounds.x-game.x)*factor),y:Math.round((bounds.y-game.y)*factor),
      w:Math.round(bounds.width*factor),h:Math.round(bounds.height*factor),
    })
    if(editing)node.dataset.layoutHighlight=''
  }
  function elements() {
    const surface=activeSurface()
    if(!surface)return []
    return [surface,...surface.querySelectorAll<HTMLElement>('[data-layout-id]')].filter(node=>node.dataset.layoutId)
  }
  function list() {
    const available=elements().map(node=>node.dataset.layoutId!)
    const surface=activeSurface()?.dataset.layoutSurface
    const decos=surface?(layout.decorations[surface]??[]):[]
    const ids=[...available,...decos.map(item=>'@'+item.id)]
    if(!ids.includes(selection))selection=''
    if(Array.from(objects.options).map(item=>item.value).join('|')!==['',...ids].join('|')){
      objects.replaceChildren(option('',t('layout.select')), ...ids.map(id=>option(id,id.startsWith('@')?t('layout.decoration',{id:id.slice(1)}):id)))
    }
    objects.value=selection
    sync()
  }
  function pick(id:string) {selection=id;objects.value=id;sync()}
  const fields=Object.fromEntries(properties.map(key=>{
    const input=el('input');input.type='number';input.step='1'
    input.min=key==='x'||key==='y'?'-3840':key==='order'?'0':'1'
    input.max=key==='order'?'999':'3840'
    input.onchange=()=>{
      const item=current(true)
      if(!item)return
      if(input.value===''&&key!=='x'&&key!=='y'&&!(selection.startsWith('@')&&(key==='width'||key==='height')))delete item[key]
      else item[key]=Math.max(Number(input.min),Math.min(Number(input.max),Math.round(input.valueAsNumber||0)))
      dirty();send();sync()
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
    layout.decorations[surface]=layout.decorations[surface].filter(item=>item.id!==selection.slice(1))
    selection='';dirty();send();list()
  })
  const reset=button('layout.reset',()=>{
    if(selection.startsWith('@')||!selection)return
    delete layout.elements[selection];dirty();send();sync()
  })
  function sync() {
    const item=current()
    for(const key of properties){
      if(document.activeElement!==fields[key])fields[key].value=item?.[key]?.toString()??(selection&&(key==='x'||key==='y')?'0':'')
      fields[key].disabled=!selection
    }
    replace.disabled=!selection
    reset.disabled=!selection||selection.startsWith('@')||!item
    remove.disabled=!selection.startsWith('@')
    add.disabled=!activeSurface()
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
      if(activeSurface()?.dataset.layoutSurface!==surface||selection!==selected)return
      const id=crypto.randomUUID()
      const name=id+'.'+extension[chosen.type]
      if(decorate&&surface){
        (layout.decorations[surface]??=[]).push({id,image:name,x:790,y:420,width,height,order:1})
        selection='@'+id
      }else{
        const item=current(true)
        if(!item)return
        item.image=name
      }
      assets[name]=data
      dirty();send();list();say('layout.changed')
    } catch {say('layout.assetError')}
  }

  const save=button('layout.save',async()=>{
    save.disabled=true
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
      if(JSON.stringify(checked)===JSON.stringify(layout))pending=false
      say('layout.saved')
    } catch {say('layout.saveError')}
    finally {save.disabled=false}
  })
  const switchMode=button('layout.play',()=>{
    editing=!editing
    switchMode.textContent=t(editing?'layout.play':'layout.edit')
    highlight()
  })
  objects.onchange=()=>pick(objects.value)
  scene.onchange=()=>{
    selection=''
    frame.src='?layout-preview='+scene.value
  }
  size.onchange=()=>{stage.dataset.size=size.value}
  frame.onload=()=>{
    const document=doc()
    if(!document)return
    frameObserver?.disconnect()
    frameObserver=new MutationObserver(records=>{
      if(records.some(record=>!(record.target instanceof document.defaultView!.Element && (record.target as Element).closest('.layout-decorations'))))list()
    })
    frameObserver.observe(document.body,{childList:true,subtree:true})
    const shell=document.createElement('style')
    shell.textContent='[data-layout-highlight]{outline:4px dashed #09a69f!important;outline-offset:3px!important}'
    document.head.append(shell)
    let drag:{x:number;y:number;dx:number;dy:number;scale:number;id:number}|undefined
    const block=(event:Event)=>{event.preventDefault();event.stopImmediatePropagation()}
    document.addEventListener('pointerdown',event=>{
      if(!editing||event.button!==0)return
      const target=(event.target as HTMLElement).closest<HTMLElement>('[data-layout-id]')
      block(event)
      const surface=activeSurface()
      const decoration=selection.startsWith('@')?surface?.querySelector('[data-layout-highlight]')?.getBoundingClientRect():undefined
      const onDecoration=decoration&&event.clientX>=decoration.left&&event.clientX<=decoration.right&&
        event.clientY>=decoration.top&&event.clientY<=decoration.bottom
      if(!onDecoration&&target?.dataset.layoutId&&target.dataset.layoutId!==surface?.dataset.layoutId)pick(target.dataset.layoutId)
      const item=current()
      if(!selection)return
      const game=document.querySelector<HTMLElement>('.stage')
      if(!game)return
      drag={x:event.clientX,y:event.clientY,dx:item?.x??0,dy:item?.y??0,scale:game.getBoundingClientRect().width/1920,id:event.pointerId}
      ;(event.target as HTMLElement).setPointerCapture(event.pointerId)
    },true)
    document.addEventListener('pointermove',event=>{
      if(!editing||!drag||drag.id!==event.pointerId)return
      const dx=event.clientX-drag.x,dy=event.clientY-drag.y
      if(!dx&&!dy)return
      const item=current(true)
      if(!item)return
      item.x=Math.max(-3840,Math.min(3840,Math.round(drag.dx+dx/drag.scale)))
      item.y=Math.max(-3840,Math.min(3840,Math.round(drag.dy+dy/drag.scale)))
      dirty();send();sync()
    },true)
    for(const type of ['pointerup','pointercancel','lostpointercapture'])document.addEventListener(type,()=>{drag=undefined},true)
    for(const type of ['click','contextmenu','wheel','keydown'])document.addEventListener(type,event=>{if(editing)block(event)},{capture:true,passive:false})
    send();list()
  }

  const bar=el('header','layout-bar',[el('h1','',[t('layout.open')]),label('layout.scenario',scene),label('layout.resolution',size),
    switchMode,button('layout.exit',()=>location.assign(location.pathname))])
  const inspector=el('aside','layout-inspector',[label('layout.object',objects),coordinates,el('div','layout-fields',properties.map(key=>label('layout.'+key,fields[key]))),
    replace,add,remove,reset,file,save,status])
  app.replaceChildren(el('main','layout-workspace',[bar,el('div','layout-body',[stage,inspector])]))
  frame.src='?layout-preview=title'
  fetch('/__layout').then(async response=>{
    if(!response.ok)throw new Error(String(response.status))
    const data=await response.json()
    revision=data.revision
    if(!pending){layout=layoutSchema.parse(data.layout);send();list()}
  }).catch(()=>say('layout.saveError'))
}
