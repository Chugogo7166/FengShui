import { BoardPainter, cellSize, edgeLine } from '../../board/paint'
import { pointerDrag } from '../../board/pointer'
import { toLogical } from '../../board/stage'
import { furniture, rules } from '../../data/loader'
import type { Furniture, Level, Point, Pose, Rule } from '../../data/schemas'
import { instanceId, type Aperture } from '../../engine/board'
import { checkpoints } from '../../engine/checks'
import { footprint, openingEdges, rect, regionCells, turn } from '../../engine/geometry'
import { t } from '../../i18n'
import { playEffect } from '../../effects/audio'
import { platform } from '../../platform'
import effects from '../../../data/effects.json'
import { preferences, progress, saveLevel, savePreferences } from '../../state/progress'
import { Session } from '../../state/session'
import { button, buttonText, el, icon, position } from '../dom'
import { diagram, notebook } from '../notebook'
import { confirmation, modal, type Screen } from '../router'
import { layoutItem, layoutSurface } from '../../layout/runtime'

const rotated=(r:Pose['r'])=>((r+1)%4) as Pose['r']
const symbols:Record<string,string>={bed_double:'▰',sofa:'▤',tv_stand:'▣',dresser:'◒',plant:'♧',stove:'♨',sink:'◉',fridge:'▥',aquarium:'◈',prep:'▧',wardrobe:'▥'}
export type LevelActions = { list():void; next?:()=>void; title():void; quit():void; howto():void; settings():void; solution?:(session:Session)=>void; name?:string; preview?:boolean }

const completeArt=(name:string)=>import.meta.env.BASE_URL+'layout-art/complete-'+name+'.png'
export const completeImages=['paper','cat-top','dog','cat-right','stamp'].map(completeArt)

export class LevelScreen implements Screen {
  private root=layoutSurface('S04',el('main','level-screen'))
  private surface=el('div','board-surface')
  private boardLabels=el('div','board-labels')
  private controls=el('div','board-controls')
  private tray=layoutItem('S04.tray',el('aside','tray'))
  private tips=layoutItem('S04.tips',el('div','tips paper'))
  private tools=layoutItem('S04.tools',el('div','top-tools'))
  private properties=layoutItem('S04.properties',el('aside','properties paper'))
  private status=el('div','level-status')
  private memoHost=el('div','memos')
  private cell:number
  private origin:Point
  private painter:BoardPainter
  private unsubscribe:()=>void
  private keyboard:(event:KeyboardEvent)=>void
  private selected?:string
  private held?:{id:string;r:Pose['r'];anchor:Point}
  private preview?:{def:Furniture;pose:Pose;valid:boolean}
  private highlights:Point[]=[]
  private apertureMode=false
  private apertureId?:string
  private openingPreview?:Aperture
  private fortune=preferences.drawing.fortune
  private viewAnchor?:Point
  private lastWheel=0
  private toast?:number
  private markedRule?:string
  readonly session:Session
  ready?:Promise<unknown>

  constructor(private stage:HTMLElement,readonly level:Level,private actions:LevelActions, session?:Session) {
    this.session=session??new Session(level,furniture,rules,actions.solution?undefined:progress.levels[level.id])
    this.selected=this.session.index.items.find(item=>item.def.id==='bed_double')?.id
    this.cell=cellSize(level.grid.cols,level.grid.rows)
    const w=level.grid.cols*this.cell,h=level.grid.rows*this.cell
    this.origin=[Math.round(960-w/2),Math.round(558-h/2)]
    position(this.surface,...this.origin,w,h)
    position(this.boardLabels,...this.origin,w,h)
    position(this.controls,...this.origin,w,h)
    this.painter=new BoardPainter(this.surface,this.cell,()=>{this.drawProperties();this.drawTray()})
    this.unsubscribe=this.session.subscribe(event=>{
      if(event.type==='changed'&&!actions.preview&&!actions.solution&&!saveLevel(level.id,this.session.save))this.say('level.saveError')
      if(event.type==='ruleChanged'&&event.pass && event.id in effects.ruleChanged) {
        const effect=effects.ruleChanged[event.id as keyof typeof effects.ruleChanged]
        this.celebrate(effect.pass)
        playEffect(effect.pass)
      }
      if(event.type==='levelCleared'){
        playEffect(effects.levelCleared)
        if(!actions.preview&&!actions.solution)platform.achievement?.('FIRST_COMMISSION')
      }
    })
    this.keyboard=event=>{
      if(this.stage.querySelector('dialog[open]'))return
      if(event.key==='Escape'){
        if(this.held)this.cancel()
        else if(this.session.save.memos.length){for(const memo of this.session.save.memos)this.session.setMemo(memo.id);this.drawMemos()}
        else this.pause()
      }
      else if(event.key==='Delete'||event.key==='Backspace'){event.preventDefault();this.returnItem()}
      else if(event.key.toLowerCase()==='h')this.openNotes()
      else if(event.key.toLowerCase()==='m')this.pause()
      else if(event.key==='?')this.actions.howto()
      else if(/^[1-9]$/.test(event.key)){
        const cp=checkpoints(this.level,this.session.index,this.session.results)[Number(event.key)-1]
        if(cp){this.mark(cp.rule);this.pin(cp.rule)}
      }
      else if(event.key.toLowerCase()==='y'&&(event.ctrlKey||event.metaKey)){event.preventDefault();this.rewind(true)}
      else if(event.key.toLowerCase()==='r')this.rotate()
      else if(event.key.toLowerCase()==='d')this.toggleOpenings()
      else if(event.key.toLowerCase()==='z'&&(event.ctrlKey||event.metaKey)){event.preventDefault();this.rewind(event.shiftKey)}
      else if(event.key==='Enter'&&document.activeElement===document.body)this.review()
    }
  }
  render() {
    if(import.meta.env.DEV){
      this.root.dataset.layoutLevel=this.level.id
      if(this.actions.solution)this.root.dataset.layoutPractice='1'
    }
    const paper=position(el('div','draft-paper'),272,118,1354,898)
    const frame=position(el('footer','drawing-title paper',[
      el('span','',[t('level.number',{n:Number(this.level.id.slice(-3))}),el('small','',[this.level.floor])]),
      el('span','',[t('level.drawing',{name:this.actions.name??t(this.level.title)}),el('small','',[t('level.scale')])]),
      el('span','',[t('level.drawingNo'),el('small','',[this.level.drawingNo])]),
      el('span','compass',[t('direction.N'),' ▲']),
    ]),425,908,1068,90)
    this.status.setAttribute('role','status')
    const cover=layoutItem('S04.notebook',button('notebook.title',()=>this.openNotes(),'notebook-cover'))
    cover.setAttribute('aria-label',t('notebook.title'))
    cover.replaceChildren(el('span','',[t('notebook.cover')]))
    const send=layoutItem('S04.submit',button('level.submit',()=>this.review(),'send'))
    send.setAttribute('aria-label',t('level.submit'))
    send.append(el('small','',[t('level.submitCaption')]))
    this.root.append(paper,this.surface,this.boardLabels,this.controls,frame,this.tips,this.tools,this.tray,
      this.properties,cover,send,this.status,this.memoHost)
    document.addEventListener('keydown',this.keyboard)
    this.root.addEventListener('contextmenu',event=>{
      if(this.apertureMode){event.preventDefault();this.say('opening.help')}
      else if(this.selected){event.preventDefault();this.rotate()}
    })
    this.root.addEventListener('wheel',event=>{
      if(!this.selected||this.apertureMode||(event.target instanceof Element && event.target.closest('.tray')))return
      event.preventDefault()
      if(performance.now()-this.lastWheel<160)return
      this.lastWheel=performance.now();this.rotate()
    },{passive:false})
    this.controls.addEventListener('pointermove',event=>{
      if(this.held && event.pointerType==='mouse' && !event.buttons)this.previewAt(this.cellAt(event))
    })
    this.refresh()
    this.ready=Promise.resolve().then(()=>this.root.isConnected?this.painter.start():undefined).catch(()=>this.say('level.renderer'))
    return this.root
  }
  dispose() {
    this.unsubscribe()
    document.removeEventListener('keydown',this.keyboard)
    this.painter.dispose()
    window.clearTimeout(this.toast)
  }
  private say(key:string,params?:Record<string,string|number>) {
    window.clearTimeout(this.toast)
    this.status.textContent=t(key,params)
    this.toast=window.setTimeout(()=>{this.status.textContent=''},2600)
  }
  private previewAt(point:Point) {
    if(!this.held)return
    const def=this.session.definition(this.held.id)
    if(!def)return
    this.viewAnchor=point
    const pose=this.dropPose(point),issue=this.session.index.placement(this.held.id,def,pose)
    this.preview={def,pose,valid:!issue}
    this.say(issue?'placement.'+issue:'level.placeHere')
    this.paint()
  }
  private cellAt(event:MouseEvent):Point {
    const [x,y]=toLogical(this.stage,event)
    return [Math.floor((x-this.origin[0])/this.cell),Math.floor((y-this.origin[1])/this.cell)]
  }
  private selectedOpening(){return this.session.index.apertures.find(a=>a.id===this.apertureId)}
  private candidates(a:Aperture) {
    const {cols,rows}=this.level.grid
    const horizontal='NS'.includes(a.side)
    return Array.from({length:horizontal?cols:rows},(_,i):Point=>horizontal?[i,a.y]:[a.x,i])
      .filter(point=>this.session.openingCandidate(a,point)).map(([x,y])=>({...a,x,y}))
  }
  private paint() {
    const a=this.selectedOpening()
    this.painter.draw(this.session.index,{selected:this.selected,highlights:this.highlights,apertureMode:this.apertureMode,
      preview:this.preview,opening:this.openingPreview,openings:a&&this.apertureMode?this.candidates(a):[],fortune:this.fortune,
      grid:preferences.drawing.grid,access:preferences.drawing.access,dragging:Boolean(this.held),
      faultIds:preferences.drawing.faults&&this.markedRule?this.session.results[this.markedRule]?.culprits:[]})
  }
  private refresh() {
    this.drawLabels()
    this.drawControls()
    this.drawTray()
    this.drawTips()
    this.drawProperties()
    this.drawMemos()
    const undo=icon('↶','level.undo',()=>this.rewind(false))
    undo.classList.add('undo-art')
    this.tools.replaceChildren(undo)
    ;(this.tools.firstElementChild as HTMLButtonElement).disabled=!this.session.canUndo
    if(this.session.canRedo)this.tools.append(icon('↷','level.redo',()=>this.rewind(true)))
    const settings=icon('⚙','pause.title',()=>this.pause())
    settings.classList.add('settings-art')
    this.tools.append(settings)
    this.paint()
  }
  private drawLabels() {
    const {cols,rows}=this.level.grid,c=this.cell
    const roomNames=this.level.rooms.map(room=>{
      const cells=regionCells(room.cells).filter(cell=>this.session.index.room(cell)===room.id)
      const center=cells[Math.floor(cells.length*.58)]??[0,0]
      const free=cells.filter(cell=>!this.session.index.occupancy.has(cell.join(','))&&!this.session.index.clearance.has(cell.join(',')))
      const cell=free.sort((a,b)=>Math.hypot(a[0]-center[0],a[1]-center[1])-Math.hypot(b[0]-center[0],b[1]-center[1]))[0]??center
      return position(el('div','room-label',[t(room.label)]),cell[0]*c,cell[1]*c)
    })
    const outside=regionCells(this.level.blocked)
    const label=outside.length?position(el('div','room-label outside-label',[t('level.outside')]),
      outside[Math.floor(outside.length/2)][0]*c,outside[Math.floor(outside.length/2)][1]*c):null
    const a=this.session.index.apertures[0]
    const edge=edgeLine(openingEdges(a)[0],c)
    const entry=position(el('div','room-label entry-label',[t('level.entry')]),edge[0]+17,edge[1]+5)
    const wealth=this.session.index.wealth
    const furnitureLabels=this.apertureMode?[]:this.session.index.items.flatMap(item=>{
      const [x,y]=[item.pose.x*c,item.pose.y*c]
      const side=item.def.edges.front?.[0]?.[2]
      const symbol=side?({N:'↑',E:'→',S:'↓',W:'←'})[turn(side,item.pose.r)]:''
      const faulty=Object.entries(this.session.results).filter(([id,result])=>id===this.markedRule&&!result.pass&&result.culprits.includes(item.id))
      return [
        ...(preferences.drawing.names?[position(el('span','room-label furniture-name',[t(item.def.name)]),x+6,y+3)]:[]),
        ...(side&&preferences.drawing.facing?[position(el('b','room-label facing-mark',[symbol]),x+c*.73,y+4)]:[]),
        ...(preferences.drawing.faults&&faulty.length?[position(el('small','room-label fault-label '+(faulty.some(([id])=>id===this.markedRule)?'marked':''),[faulty.map(([id])=>t(rules[id].bad.name)).join('・')]),x+5,y-25)]:[]),
      ]
    })
    this.boardLabels.replaceChildren(...roomNames,...furnitureLabels,
      position(el('span','dimension horizontal',[t('level.cells',{n:cols})]),0,-81,cols*c),
      position(el('span','dimension vertical',[t('level.cells',{n:rows})]),-100,0,88,rows*c),
      ...[0,1,2].map((i)=>position(el('span','axis',[String(i+1)]),[0,this.level.rooms.length>1&&cols===13?6*c:cols*c/2,cols*c][i]-16,-51)),
      ...['A','B','C'].map((a,i)=>position(el('span','axis',[a]),-43,[0,this.level.rooms.length>1&&cols===13?6*c:rows*c/2,rows*c][i]-16)),
      ...(label?[label]:[]),entry,
      ...(wealth&&this.fortune?[position(el('span','room-label fortune-label',[t('checkpoint.wealth')]),wealth[0]*c,wealth[1]*c)]:[]))
  }
  private drawControls() {
    const c=this.cell,{cols,rows}=this.level.grid
    this.controls.replaceChildren()
    for(const [x,y] of rect(0,0,cols,rows)){
      const cell=button('level.placeAt',()=>{if(this.held)this.place([x,y]);else if(this.apertureMode)this.finishOpening([x,y]);else if(this.selected){this.selected=undefined;this.refresh()}},'grid-target',{x:x+1,y:y+1})
      cell.title=cell.textContent??''
      cell.setAttribute('aria-label',cell.title)
      cell.textContent=''
      cell.tabIndex=-1
      this.controls.append(position(cell,x*c,y*c,c,c))
    }
    if(this.apertureMode){
      for(const a of this.session.index.apertures){
        const edges=openingEdges(a)
        const [x,y]=edgeLine(edges[0],c),[,,x2,y2]=edgeLine(edges[edges.length-1],c)
        const btn=button('opening.'+a.kind,()=>{this.apertureId=a.id;this.refresh()},'opening-target'+(!a.movable?' fixed':''))
        if(!a.movable)btn.textContent='⚿ '+t('opening.fixed')
        if(a.movable)pointerDrag(btn,{
          start:()=>{this.apertureId=a.id;this.paint()},
          move:event=>{const p=this.snapOpening(a,event);this.openingPreview=this.session.openingCandidate(a,p)?{...a,x:p[0],y:p[1]}:undefined;this.paint()},
          end:(event,moved)=>{if(moved)this.finishOpening(this.snapOpening(a,event));else this.refresh()},
          cancel:()=>{this.openingPreview=undefined;this.refresh()},
        })
        this.controls.append(position(btn,x-23,y-23,Math.max(48,x2-x+46),Math.max(48,y2-y+46)))
      }
      return
    }
    for(const item of this.session.index.items) {
      item.cells.forEach(([x,y],i)=>{
        const btn=buttonText(t(item.def.name),()=>{
          if(this.held&&this.held.id!==item.id)this.place([x,y])
          else if(this.held)this.place([x,y])
          else this.select(item.id)
        },'furniture-target')
        btn.setAttribute('aria-label',t(item.def.name))
        btn.title=t(item.def.name)
        btn.tabIndex=i===0?0:-1
        btn.textContent=''
        if(this.session.definition(item.id))this.furnitureDrag(btn,item.id,[x-item.pose.x,y-item.pose.y])
        this.controls.append(position(btn,x*c,y*c,c,c))
      })
    }
    const item=this.session.index.items.find(i=>i.id===this.selected)
    if(item&&this.session.definition(item.id)){
      const x=Math.min((cols-2)*c,item.pose.x*c)
      const bottom=Math.max(...item.cells.map(p=>p[1]))+1
      const y=bottom*c+60>rows*c?Math.max(0,item.pose.y*c-55):bottom*c+3
      this.controls.append(position(el('div','floating-tools',[
        button('level.rotate',()=>this.rotate()),button('level.return',()=>this.returnItem()),
      ]),x,y))
    }
  }
  private snapOpening(a:Aperture,event:MouseEvent):Point {
    const [x,y]=this.cellAt(event)
    const along='NS'.includes(a.side)?x:y
    const axis='NS'.includes(a.side)?'x':'y'
    const snap=this.candidates(a).sort((p,q)=>Math.abs(p[axis]+(a.len-1)/2-along)-Math.abs(q[axis]+(a.len-1)/2-along))[0]
    return snap?[snap.x,snap.y]:[x,y]
  }
  private finishOpening(point:Point) {
    const a=this.selectedOpening()
    this.openingPreview=undefined
    if(a&&!this.session.moveOpening(a,point))this.say('opening.invalid')
    else this.say('opening.help')
    this.highlights=[]
    this.refresh()
  }
  private toggleOpenings() {
    this.held=undefined;this.preview=undefined;this.selected=undefined;this.apertureId=undefined
    this.apertureMode=!this.apertureMode
    if(this.apertureMode)this.say('opening.help')
    else this.status.textContent=''
    this.refresh()
  }
  private drawTray() {
    const cards=this.level.tray.filter(item=>!this.session.save.board.items[instanceId(item)])
    this.tray.replaceChildren(el('h3','',[t('level.tray')]))
    if(this.apertureMode){this.tray.append(el('p','',[t('opening.tray')]));return}
    for(const item of cards){
      const id=instanceId(item), def=furniture[item.furniture]
      const control=buttonText('',()=>this.pick(id,[0,0]),'tray-card '+(id===this.selected?'selected':''))
      control.append(el('span','tray-label',[t(def.name)]),el('span','furniture-glyph',[this.painter.thumbnail(def,0)??symbols[def.id]??'▥']))
      this.furnitureDrag(control,id,[0,0])
      this.tray.append(control)
    }
    if(!cards.length)this.tray.append(el('p','',[t('level.trayEmpty')]))
  }
  private pick(id:string,anchor:Point,refresh=true) {
    this.selected=id
    this.held={id,r:this.session.save.board.items[id]?.r??0,anchor}
    this.session.emit({type:'pickedUp',id})
    this.say('level.held',{name:t(this.session.definition(id)?.name??'ui.empty')})
    if(refresh)this.refresh()
  }
  private furnitureDrag(btn:HTMLElement,id:string,anchor:Point) {
    pointerDrag(btn,{
      start:()=>{},
      move:event=>{
        if(!this.held||this.held.id!==id)this.pick(id,anchor,false)
        this.previewAt(this.cellAt(event))
      },
      end:(event,moved)=>{
        if(!moved)return
        const [x,y]=toLogical(this.stage,event)
        const [left,top]=[this.tray.offsetLeft,this.tray.offsetTop]
        if(x>=left&&x<=left+this.tray.offsetWidth&&y>=top&&y<=top+this.tray.offsetHeight)this.returnItem()
        else this.place(this.cellAt(event))
      },
      cancel:()=>this.cancel(),
    })
  }
  private dropPose([x,y]:Point):Pose {
    const [dx,dy]=this.held?.anchor??[0,0]
    return {x:x-dx,y:y-dy,r:this.held?.r??0}
  }
  private place(point:Point) {
    if(!this.held)return
    const {id}=this.held,pose=this.dropPose(point),def=this.session.definition(id)
    const issue=this.session.place(id,pose)
    this.preview=undefined
    this.highlights=issue&&def?footprint(def,pose):[]
    if(!issue)this.held=undefined
    this.say(issue?'placement.'+issue:'level.placed')
    this.refresh()
  }
  private select(id:string) {
    if(this.selected===id&&this.session.definition(id))this.pick(id,[0,0])
    else {this.selected=id;this.held=undefined;this.highlights=[];this.refresh()}
  }
  private rotate() {
    if(!this.selected||this.apertureMode)return
    if(this.held){
      this.held.r=rotated(this.held.r)
      const def=this.session.definition(this.held.id)
      if(def){
        const w=def.cells[0].length,h=def.cells.length
        this.held.anchor=[Math.floor((this.held.r%2?h:w)/2),Math.floor((this.held.r%2?w:h)/2)]
      }
      this.refresh()
      if(this.viewAnchor)this.previewAt(this.viewAnchor)
      return
    }
    const pose=this.session.save.board.items[this.selected]
    if(!pose)return
    const def=this.session.definition(this.selected)
    if(!def)return
    const w=def.cells[0].length,h=def.cells.length
    const dx=((pose.r%2?h:w)-(pose.r%2?w:h))/2
    const dy=-dx
    const r=rotated(pose.r)
    const options:Pose[]=[{x:Math.round(pose.x+dx),y:Math.round(pose.y+dy),r},{...pose,r},
      {x:Math.floor(pose.x+dx),y:Math.floor(pose.y+dy),r},{x:Math.ceil(pose.x+dx),y:Math.ceil(pose.y+dy),r}]
    const candidate=options.find(next=>!this.session.index.placement(this.selected!,def,next))
    if(candidate){this.session.place(this.selected,candidate,true);this.say('level.rotated')}
    else this.say('level.rotateBlocked')
    this.refresh()
  }
  private cancel() {
    this.held=undefined
    this.preview=undefined
    this.highlights=[]
    this.say('level.cancelled')
    this.refresh()
  }
  private returnItem() {
    if(!this.selected)return
    this.session.returnToTray(this.selected)
    this.cancel()
  }
  private rewind(redo:boolean) {
    this.held=undefined;this.preview=undefined;this.highlights=[]
    if(redo)this.session.redo()
    else this.session.undo()
    this.refresh()
  }
  private drawTips() {
    const checks=checkpoints(this.level,this.session.index,this.session.results)
    this.tips.replaceChildren(el('h3','tip-count',[t('level.tips'),el('small','',[t('level.progress',{n:checks.filter(c=>c.status==='good').length,total:checks.length})])]))
    for(const cp of checks){
      const status=t('status.'+cp.status)
      const control=buttonText('',()=>this.openNotes(cp.rule),'tip '+cp.status)
      control.setAttribute('aria-label',t(cp.label)+' '+status)
      control.append(el('span','tip-label',[t(cp.label)]),el('strong','tip-seal',[status]))
      this.tips.append(control)
    }
  }
  private drawProperties() {
    const def=this.selected?this.session.definition(this.selected)??this.session.index.items.find(i=>i.id===this.selected)?.def:undefined
    const item=this.session.index.items.find(i=>i.id===this.selected)
    const a=this.selectedOpening()
    const toggle=button(this.apertureMode?'opening.done':'opening.mode',()=>this.toggleOpenings(),'opening-mode')
    toggle.setAttribute('aria-pressed',String(this.apertureMode))
    const content:HTMLElement[]=[]
    if(this.apertureMode){
      content.push(el('p','',[t('opening.help')]))
      if(a){
        content.push(el('h3','',[t('opening.'+a.kind)]),el('p','',[t('direction.'+a.side),' · ',t('level.cells',{n:a.len})]))
        if(a.movable){
          const list=this.candidates(a)
          for(const delta of [-1,1]){
            const axis='NS'.includes(a.side)?'x':'y'
            const dest=list.find(p=>p[axis]===a[axis]+delta)
            const control=button(delta<0?'opening.prev':'opening.next',()=>{if(dest)this.finishOpening([dest.x,dest.y])})
            control.disabled=!dest
            content.push(control)
          }
        }else content.push(el('p','',[t('opening.fixed')]))
      }
    }else if(def){
      const r=this.held?.r??item?.pose.r??0,w=def.cells[0].length,h=def.cells.length
      const edge=def.edges.head?.[0]??def.edges.front?.[0]
      content.push(el('div','property-figure',[this.painter.thumbnail(def,r)??symbols[def.id]??'▥']),el('h3','marker',[t(def.name)]),
        el('dl','property-grid',[
          el('div','',[el('dt','',[t('property.element')]),el('dd','',[t('element.'+def.element)])]),
          el('div','',[el('dt','',[t('property.size')]),el('dd','',[t('property.dimensions',{w:r%2?h:w,h:r%2?w:h})])]),
          el('div','',[el('dt','',[t('property.facing')]),el('dd','',[edge?t('direction.'+turn(edge[2],r)):t('ui.none')])]),
        ]),el('p','item-hint',[t(def.hint)]))
      if(this.selected&&this.session.definition(this.selected))content.push(el('div','property-actions',[
        button('level.pick',()=>this.pick(this.selected!,[0,0])),button('level.rotate',()=>this.rotate()),button('level.return',()=>this.returnItem()),
        ...(this.held?[button('ui.cancel',()=>this.cancel())]:[]),
      ]))
    }else content.push(el('p','',[t('property.select')]))
    this.properties.replaceChildren(el('h2','',[t(this.apertureMode?'opening.mode':'property.title')]),...content,
      el('footer','property-footer',[button('level.display',()=>this.viewSettings()),toggle]))
  }
  private viewSettings() {
    const list=el('div','settings-form')
    const update=()=>list.replaceChildren(...(Object.keys(preferences.drawing) as Array<keyof typeof preferences.drawing>).map(key=>{
      const control=button('display.'+key,()=>{
        preferences.drawing[key]=!preferences.drawing[key]
        if(key==='fortune')this.fortune=preferences.drawing.fortune
        savePreferences();this.refresh();update()
      },preferences.drawing[key]?'active':'')
      control.setAttribute('aria-pressed',String(preferences.drawing[key]))
      return control
    }))
    update()
    modal(this.stage,'level.display',list)
  }
  private openNotes(id?:string, tab?:string) {
    if(id)this.mark(id)
    notebook(this.stage,Object.values(rules),this.level.rules,id,(rule,event)=>this.pin(rule,event),rule=>this.mark(rule),tab)
  }
  private mark(id:string) {
    this.markedRule=id
    this.highlights=this.session.results[id]?.cells??[]
    if(id==='wealth')this.fortune=true
    this.drawLabels();this.paint()
  }
  private pin(id:string,event?:PointerEvent) {
    const [x,y]=event?toLogical(this.stage,event):[18+this.session.save.memos.length*27,50+this.session.save.memos.length*42]
    this.session.setMemo(id,[Math.max(0,Math.min(1540,x-20)),Math.max(0,Math.min(774,y-20))])
    this.drawMemos()
  }
  private drawMemos() {
    const cards=this.session.save.memos.flatMap(note=>{
      const rule=rules[note.id]
      if(!rule)return []
      const card=position(el('article','memo',[
        el('header','',[buttonText(t(rule.bad.name),()=>{this.session.setMemo(note.id,[note.x,note.y]);this.drawMemos()}),icon('×','ui.close',()=>{this.session.setMemo(note.id);this.drawMemos()})]),
        diagram(rule),el('p','',[t(rule.notebook.ok)]),
      ]),note.x,note.y,378)
      const move=button('notebook.move',()=>this.moveMemo(note.id,note.x,note.y),'memo-move')
      card.append(move)
      let offset:Point=[0,0]
      let here:Point=[note.x,note.y]
      pointerDrag(card,{
        start:event=>{const p=toLogical(this.stage,event);offset=[p[0]-note.x,p[1]-note.y];card.style.zIndex='5'},
        move:event=>{const p=toLogical(this.stage,event);here=[Math.max(0,Math.min(1540,p[0]-offset[0])),Math.max(0,Math.min(774,p[1]-offset[1]))];position(card,...here)},
        end:(event,moved)=>{
          const [x,y]=toLogical(this.stage,event)
          if(moved&&x<253&&y>855)this.session.setMemo(note.id)
          else this.session.setMemo(note.id,here)
          if(moved)this.drawMemos()
        },
        cancel:()=>this.drawMemos(),
      })
      card.ondblclick=()=>{this.session.setMemo(note.id);this.drawMemos()}
      return [card]
    })
    this.memoHost.replaceChildren(...cards)
  }
  private moveMemo(id:string,x:number,y:number) {
    const directions:[[number,number],string][]=[[[0,-35],'N'],[[35,0],'E'],[[0,35],'S'],[[-35,0],'W']]
    let point:Point=[x,y]
    const d=modal(this.stage,'notebook.move',el('div','dialog-actions',directions.map(([[dx,dy],side])=>button('direction.'+side,()=>{
      point=[Math.max(0,Math.min(1540,point[0]+dx)),Math.max(0,Math.min(774,point[1]+dy))]
      this.session.setMemo(id,point);this.drawMemos()
    }))))
    if(import.meta.env.DEV)d.dataset.layoutMemo=id
    d.append(button('ui.done',()=>d.close(),'primary'))
  }
  private review() {
    if(this.held){this.say('level.dropBeforeReview');return}
    const result=this.session.submit()
    if(result.pass)this.actions.solution?.(this.session)
    if(result.pass&&!this.actions.solution){this.complete();return}
    const groups=this.level.checkpoints.map(cp=>el('section','review-group',[el('h3','',[t(cp.label)]),...cp.rules.map(id=>{
      const rule:Rule=rules[id],pass=this.session.results[id].pass
      const text=t(pass?rule.good.name:rule.bad.name)+'　'+t(pass?'status.good':'status.bad')
      return pass?el('p','good',[text]):buttonText(text,()=>{dialog.close();this.openNotes(id)},'bad result-rule')
    })]))
    const access=result.connectsRooms&&!result.inaccessible.length
    const overall=el('section','review-group',[el('h3','',[t('result.overall')]),
      button(access?'result.accessYes':'result.accessNo',()=>{
        dialog.close();this.highlights=result.inaccessible.flatMap(item=>{const points=this.session.index.accessPoints(item);return points.length?points:item.cells});this.paint()
      },access?'good':'bad'),
      button(result.missing.length?'result.missing':'result.trayYes',()=>{dialog.close();this.tray.querySelector('button')?.focus()},result.missing.length?'bad':'good',{n:result.missing.length}),
      ...(!result.legal?[el('p','bad',[t('result.illegal')])]:[]),
    ])
    const leaves=result.pass?[button('result.stay',()=>dialog.close()),button('result.list',()=>{dialog.close();this.actions.list()})]:
      [layoutItem('S04.review.edit',button('result.edit',()=>dialog.close(),'primary'))]
    if(result.pass&&this.actions.next)leaves.push(button('result.next',()=>{dialog.close();this.actions.next?.()},'primary'))
    const failures=Object.values(this.session.results).filter(r=>!r.pass).length+Number(!access)+Number(Boolean(result.missing.length))+Number(!result.legal)
    const content=el('div','result-content',[
      el('h3','',[t(result.pass?'result.pass':'result.fail',{n:failures}),result.pass?el('span','approval',[t('result.approved')]):null]),
      layoutItem('S04.review.checks',el('div','review-scroll',[...groups,overall])),el('footer','dialog-actions',leaves),
    ])
    const dialog=modal(this.stage,'result.title',content,'result')
  }
  previewState(state: 'openings'|'review'|'notes'|'notePage'|'pause'|'display'|'moveMemo', detail?:string, tab?:string) {
    if (!this.actions.preview) return
    if (state==='openings') this.toggleOpenings()
    else if(state==='review') this.review()
    else if(state==='notes'||state==='notePage') this.openNotes(detail??(state==='notePage'?this.level.rules[0]:undefined),tab)
    else if(state==='pause') this.pause()
    else if(state==='display') this.viewSettings()
    else {
      const memo=this.session.save.memos.find(memo=>memo.id===detail)
      if(memo)this.moveMemo(memo.id,memo.x,memo.y)
    }
  }
  private complete() {
    const { next } = this.actions
    const art=(id:string,name:string)=>{
      const node=layoutItem('result.'+id,el('div','complete-art complete-'+id))
      node.style.backgroundImage='url("'+completeArt(name)+'")'
      return node
    }
    const control=(id:string,key:string,action:()=>void,primary=false)=>
      layoutItem('result.'+id,button(key,action,'complete-button'+(primary?' complete-next':'')))
    const levelName=this.actions.name??t(this.level.title)
    const number=this.level.id.match(/-(\d+)$/)?.[1]
    const caption=number?t('result.levelCaption',{n:String(Number(number)).padStart(2,'0'),name:levelName}):levelName
    const content=el('div','complete-content',[
      art('paper','paper'),art('catTop','cat-top'),art('dog','dog'),art('catRight','cat-right'),
      layoutItem('result.level',el('p','complete-level',[caption])),
      layoutItem('result.title',el('h2','complete-title',[t('result.complete')])),
      art('stamp','stamp'),
      layoutItem('result.summary',el('p','complete-summary',[t('result.pass')])),
      layoutItem('result.actions',el('footer','complete-actions',[
        control('mainMenu','pause.titleReturn',()=>confirmation(this.stage,'title',()=>{dialog.close();this.actions.title()})),
        control('restart','pause.reset',()=>confirmation(this.stage,'reset',()=>{dialog.close();this.session.reset();this.cancel()})),
        ...(next?[control('next','result.next',()=>{dialog.close();next()},true)]:[]),
      ])),
    ])
    const dialog=modal(this.stage,'result.complete',content,'commission-complete')
  }
  private pause() {
    const menu=el('div','pause-list',[
      layoutItem('S06.resume',button('pause.resume',()=>dialog.close(),'active')),
      layoutItem('S06.howto',button('pause.howto',()=>this.actions.howto())),
      layoutItem('S06.settings',button('pause.settings',()=>this.actions.settings())),
      layoutItem('S06.restart',button('pause.reset',()=>confirmation(this.stage,'reset',()=>{dialog.close();this.session.reset();this.cancel()}))),
      layoutItem('S06.mainMenu',button('pause.titleReturn',()=>confirmation(this.stage,'title',()=>this.actions.title()))),
      layoutItem('S06.quit',button('pause.quit',()=>confirmation(this.stage,'quit',()=>this.actions.quit()),'danger')),
    ])
    const dialog=modal(this.stage,'pause.title',menu,'pause')
  }
  private celebrate(effect:string) {
    const node=el('div','fortune-effect',Array.from({length:12},(_,i)=>{
      const chip=el('span','',[effect==='fortune'?'▧':'✧'])
      chip.style.setProperty('--i',String(i))
      return chip
    }))
    this.root.append(node)
    window.setTimeout(()=>node.remove(),1250)
  }
}
