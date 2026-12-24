import { BoardPainter, cellSize, edgeLine } from '../../board/paint'
import { furnitureNode } from '../../board/sprites'
import { flyOff, slide, toss, visible, type Box, type Velocity } from '../../board/toss'
import { pointerDrag } from '../../board/pointer'
import { toLogical } from '../../board/stage'
import { furniture, levels, rules } from '../../data/loader'
import type { Furniture, Level, Point, Pose, Rule } from '../../data/schemas'
import { instanceId, type Aperture } from '../../engine/board'
import { checkpoints } from '../../engine/checks'
import { footprint, openingEdges, opposite, rect, regionCells, step, turn } from '../../engine/geometry'
import { t } from '../../i18n'
import { playEffect } from '../../effects/audio'
import { platform } from '../../platform'
import effects from '../../../data/effects.json'
import { preferences, progress, saveLevel } from '../../state/progress'
import { rewardsOf, Session, type LevelSave } from '../../state/session'
import { button, buttonText, el, glyph, icon, position } from '../dom'
import { displayOptions } from '../menu'
import { noteCard, notebook, type PinPlace } from '../notebook'
import { confirmation, modal, type Screen } from '../router'
import { layoutItem, layoutSurface } from '../../layout/runtime'

const rotated=(r:Pose['r'])=>((r+1)%4) as Pose['r']
const numerals='〇一二三四五六七八九'
/** Level numbers are written out in Chinese, as on the drawing. */
function levelNumber(n:number) {
  if(preferences.language==='en'||n<1||n>100)return String(n)
  if(n===100)return '一百'
  const [tens,ones]=[Math.floor(n/10),n%10]
  return (tens>1?numerals[tens]:'')+(tens?'十':'')+(ones?numerals[ones]:'')
}
/** Over the closed notebook in the corner of the desk. */
const overCover=([x,y]:Point)=>x<262&&y>748
type Held={ id:string; r:Pose['r']; grab:Point; at:Point; node:HTMLElement }
/** One of these, picked at random, looks in on each finished commission. */
export const pets=['catTop','dog','catRight'] as const
export type Pet=typeof pets[number]
export type LevelActions = { list():void; next?:()=>void; title():void; quit():void; howto():void; settings():void; solution?:(session:Session)=>void; name?:string; preview?:boolean; completePreview?:{ pet:Pet; again:boolean } }

const completeArt=(name:string)=>import.meta.env.BASE_URL+'layout-art/complete-'+name+'.png'
export const completeImages=['paper','confetti','cat-top','dog','cat-right','stamp','label','charm','coins','button','button-primary'].map(completeArt)

export class LevelScreen implements Screen {
  private root=layoutSurface('S04',el('main','level-screen'))
  private surface=el('div','board-surface')
  private boardLabels=el('div','board-labels')
  private controls=el('div','board-controls')
  private tray=layoutItem('S04.tray',el('aside','tray'))
  private tips=layoutItem('S04.tips',el('div','tips'))
  private tools=layoutItem('S04.tools',el('div','top-tools'))
  private properties=layoutItem('S04.properties',el('aside','properties'))
  private status=el('div','level-status')
  private memoHost=el('div','memos')
  private sheet=el('div','sheet-grid')
  private loose=el('div','loose-items')
  private hand=el('div','hand')
  private cover=el('button')
  private cell:number
  private origin:Point
  private painter:BoardPainter
  private unsubscribe:()=>void
  private keyboard:(event:KeyboardEvent)=>void
  private selected?:string
  /** Furniture in hand. It follows the pointer freely; only the preview snaps to tiles. */
  private held?:Held
  private toolsOpen=false
  private card={gone:false,x:0,y:0}
  private preview?:{def:Furniture;pose:Pose;valid:boolean}
  private highlights:Point[]=[]
  private apertureMode=false
  private apertureId?:string
  private openingPreview?:Aperture
  private fortune=preferences.drawing.fortune
  private lastWheel=0
  private toast?:number
  private markedRule?:string
  /** The rule whose mistakes are circled right now. */
  private pointed?:string
  private pointing?:number
  private redraw=()=>{this.fortune=preferences.drawing.fortune;this.refresh()}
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
    this.painter=new BoardPainter(this.surface,this.cell,()=>{})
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
        else if(this.apertureMode)this.toggleOpenings()
        else if(this.session.save.memos.length){for(const memo of this.session.save.memos)this.session.setMemo(memo.id);this.drawMemos()}
        else this.pause()
      }
      else if(event.key==='Delete'||event.key==='Backspace'){event.preventDefault();this.returnItem()}
      else if(event.key.toLowerCase()==='h')this.openNotes()
      else if(event.key.toLowerCase()==='m')this.pause()
      else if(event.key==='?')this.actions.howto()
      else if(/^[1-9]$/.test(event.key)){
        const cp=checkpoints(this.level,this.session.index,this.session.results)[Number(event.key)-1]
        if(cp){this.mark(cp.rule);this.pin(cp.rule);this.point(cp.rule,2600)}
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
    const c=this.cell
    position(this.sheet,302,134,1298,868)
    this.sheet.style.backgroundSize=c+'px '+c+'px'
    this.sheet.style.backgroundPosition=(this.origin[0]-302)%c+'px '+(this.origin[1]-134)%c+'px'
    const name=this.actions.name??t(this.level.title)
    const scale=el('div','scale-bar',Array.from({length:6},(_,i)=>el('span','',[String(i)])))
    scale.style.width=c*5+'px'
    const frame=position(el('footer','drawing-title',[
      el('span','number',[t('level.number',{n:levelNumber(Number(this.level.id.slice(-3)))||name})]),
      el('span','name',[t('level.drawing',{name})]),
      el('span','sheet-label',[t('level.drawingNo')]),
      el('span','floor',[this.level.floor]),
      el('span','scale',[t('level.scale'),scale,t('level.unit')]),
      el('span','sheet-no',[this.level.drawingNo]),
      el('span','compass',[el('small','',[t('level.north')]),el('i')]),
    ]),425,908,1068,90)
    this.status.setAttribute('role','status')
    const cover=this.cover=layoutItem('S04.notebook',button('notebook.title',()=>this.openNotes(),'notebook-cover'))
    cover.setAttribute('aria-label',t('notebook.title'))
    cover.replaceChildren(el('span','',[t('notebook.cover')]))
    const send=layoutItem('S04.submit',button('level.submit',()=>this.review(),'send'))
    send.setAttribute('aria-label',t('level.submit'))
    send.replaceChildren(el('span','',[t('level.submit')]),el('small','',[t('level.submitCaption')]))
    this.root.append(this.sheet,this.surface,this.boardLabels,this.controls,frame,this.tips,this.tools,
      this.properties,cover,send,this.tray,this.loose,this.memoHost,this.hand,this.status)
    this.root.addEventListener('pointermove',event=>{if(this.held&&event.isPrimary)this.carry(toLogical(this.stage,event))})
    // With something in hand, a click on the desk or the plan puts it down there. Key presses keep their own meaning.
    this.root.addEventListener('click',event=>{
      if(!this.held||!event.detail||!(event.target instanceof Element))return
      if(event.target!==this.root&&!event.target.closest('.sheet-grid,.board-controls,.board-surface,.drawing-title,.loose-item'))return
      event.stopPropagation()
      this.carry(toLogical(this.stage,event))
      this.drop()
    },true)
    this.stage.addEventListener('drawing-changed',this.redraw)
    this.cardDrag()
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
    this.refresh()
    this.ready=Promise.resolve().then(()=>this.root.isConnected?this.painter.start():undefined).catch(()=>this.say('level.renderer'))
    return this.root
  }
  dispose() {
    this.unsubscribe()
    document.removeEventListener('keydown',this.keyboard)
    this.stage.removeEventListener('drawing-changed',this.redraw)
    window.clearTimeout(this.pointing)
    this.painter.dispose()
    window.clearTimeout(this.toast)
  }
  private say(key:string,params?:Record<string,string|number>) {
    window.clearTimeout(this.toast)
    this.status.textContent=t(key,params)
    this.toast=window.setTimeout(()=>{this.status.textContent=''},2600)
  }
  private size(def:Furniture,r:Pose['r']):Point {
    const w=def.cells[0].length*this.cell,h=def.cells.length*this.cell
    return r%2?[h,w]:[w,h]
  }
  private heldBox():Box|undefined {
    const def=this.held&&this.session.definition(this.held.id)
    if(!this.held||!def)return
    const {at,grab,r}=this.held,[w,h]=this.size(def,r)
    return {x:at[0]-grab[0],y:at[1]-grab[1],w,h}
  }
  private poseOf({x,y}:Box,r:Pose['r']):Pose {
    return {x:Math.round((x-this.origin[0])/this.cell),y:Math.round((y-this.origin[1])/this.cell),r}
  }
  private inHouse({x,y,w,h}:Box) {
    return Boolean(this.session.index.room([Math.floor((x+w/2-this.origin[0])/this.cell),Math.floor((y+h/2-this.origin[1])/this.cell)]))
  }
  /** Moves the furniture in hand and shows which tiles it would land on. */
  private carry(at:Point) {
    if(!this.held)return
    this.held.at=at
    const box=this.heldBox(),def=this.session.definition(this.held.id)
    if(!box||!def)return
    position(this.held.node,box.x,box.y)
    const pose=this.poseOf(box,this.held.r),valid=!this.session.index.placement(this.held.id,def,pose)
    const next=valid||this.inHouse(box)?{def,pose,valid}:undefined
    if(next?.valid===this.preview?.valid&&next?.pose.x===this.preview?.pose.x&&next?.pose.y===this.preview?.pose.y&&next?.pose.r===this.preview?.pose.r)return
    this.preview=next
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
      preview:this.preview,opening:this.openingPreview,openings:a&&(this.apertureMode||this.openingPreview)?this.candidates(a):[],fortune:this.fortune,
      grid:preferences.drawing.grid,access:preferences.drawing.access,dragging:Boolean(this.held),
      faultIds:preferences.drawing.faults&&this.pointed?this.session.results[this.pointed]?.culprits:[]})
  }
  private refresh() {
    this.drawLabels()
    this.drawControls()
    this.drawTray()
    this.drawTips()
    this.drawProperties()
    this.drawMemos()
    this.drawLoose()
    this.drawHand()
    const undo=icon('','level.undo',()=>this.rewind(false)),redo=icon('','level.redo',()=>this.rewind(true))
    undo.classList.add('undo-art')
    redo.classList.add('undo-art','redo-art')
    undo.disabled=!this.session.canUndo
    this.tools.replaceChildren(...(this.session.canRedo?[redo]:[]),undo)
    const settings=icon('','pause.title',()=>this.pause())
    settings.classList.add('settings-art')
    this.tools.append(settings)
    this.paint()
  }
  private drawLabels() {
    const {cols,rows}=this.level.grid,c=this.cell,index=this.session.index
    const open=([x,y]:Point)=>!index.occupancy.has(x+','+y)&&!index.clearance.has(x+','+y)&&!index.beams.has(x+','+y)
    const at=(node:HTMLElement,x:number,y:number)=>position(node,x*c,y*c)
    const roomNames=this.level.rooms.map(room=>{
      const cells=regionCells(room.cells).filter(cell=>index.room(cell)===room.id)
      const mid=(axis:0|1)=>cells.reduce((sum,cell)=>sum+cell[axis]+.5,0)/Math.max(1,cells.length)
      // The name needs two free tiles side by side.
      const spots=cells.filter(cell=>open(cell)&&open([cell[0]+1,cell[1]])&&index.room([cell[0]+1,cell[1]])===room.id).map(([x,y]):[number,number]=>[x+1,y+.5])
      const goal=room.labelAt??[mid(0),mid(1)]
      const clear=room.labelAt&&open([Math.floor(goal[0]-.5),Math.floor(goal[1])])&&open([Math.floor(goal[0]+.4),Math.floor(goal[1])])
      const spot=clear?goal:spots.sort((a,b)=>Math.hypot(a[0]-goal[0],a[1]-goal[1])-Math.hypot(b[0]-goal[0],b[1]-goal[1]))[0]??goal
      return at(el('div','room-label',[t(room.label)]),spot[0],spot[1])
    })
    const outside=regionCells(this.level.blocked)
    const span=(axis:0|1)=>(Math.min(...outside.map(cell=>cell[axis]))+Math.max(...outside.map(cell=>cell[axis]))+1)/2
    const label=outside.length>5?at(el('div','room-label outside-label',[t('level.outside')]),span(0),span(1)):null
    const beams=this.level.beams.map(beam=>at(el('div','room-label beam-label',[t('level.beam')]),beam.x+beam.w/2,beam.y+.5))
    const doors=index.apertures.filter(a=>a.kind!=='window').flatMap(a=>{
      const edges=openingEdges(a),[x,y]=edgeLine(edges[0],1),[,,x2,y2]=edgeLine(edges[edges.length-1],1)
      const away=a.kind==='entry'||a.swing!=='out'?a.side:opposite(a.side)
      const [dx,dy]=step([0,0],away),entry=a.kind==='entry'
      const spot:[number,number]=[(x+x2)/2+dx*(entry?.75:.55),(y+y2)/2+dy*(entry?.33:.36)]
      if(!entry&&index.occupancy.has(Math.floor(spot[0])+','+Math.floor(spot[1])))return []
      return [at(el('div','room-label '+(entry?'entry-label '+a.side:'door-label'),[t('opening.'+a.kind)]),spot[0],spot[1])]
    })
    const wealth=index.wealth
    const furnitureLabels=this.apertureMode?[]:index.items.flatMap(item=>{
      if(item.id===this.held?.id)return []
      const [x,y]=[item.pose.x*c,item.pose.y*c]
      const side=item.def.edges.front?.[0]?.[2]
      const mark=side?({N:'↑',E:'→',S:'↓',W:'←'})[turn(side,item.pose.r)]:''
      const faulty=this.pointed&&preferences.drawing.faults&&this.session.results[this.pointed]?.culprits.includes(item.id)&&!this.session.results[this.pointed].pass
      return [
        ...(preferences.drawing.names?[position(el('span','room-label furniture-name',[t(item.def.name)]),x+6,y+3)]:[]),
        ...(side&&preferences.drawing.facing?[position(el('b','room-label facing-mark',[mark]),x+c*.73,y+4)]:[]),
        ...(faulty&&this.pointed?[position(el('small','room-label fault-label',[t(rules[this.pointed].bad.name)]),x+5,y-27)]:[]),
      ]
    })
    // Axis marks sit on the outer walls and on every long inner wall.
    const axes=(across:boolean)=>{
      const length=across?cols:rows,other=across?rows:cols
      const inner=Array.from({length:length-1},(_,i)=>i+1).filter(i=>rect(0,0,across?1:other,across?other:1).filter(([x,y])=>
        index.boundary(across?[i,y,'W']:[x,i,'N'])).length>=other*.4)
      return [0,...inner,length]
    }
    this.boardLabels.replaceChildren(...roomNames,...furnitureLabels,...beams,...doors,
      position(el('span','dimension horizontal',[el('b','',[t('level.cells',{n:cols})])]),0,-84,cols*c,34),
      position(el('span','dimension vertical',[el('b','',[t('level.cells',{n:rows})])]),-97,0,76,rows*c),
      ...axes(true).map((x,i)=>position(el('span','axis top',[String(i+1)]),x*c,-28)),
      ...axes(false).map((y,i)=>position(el('span','axis side',[String.fromCharCode(65+i)]),-27,y*c)),
      ...(label?[label]:[]),
      ...(wealth&&this.fortune?[at(el('span','room-label fortune-label',[t('checkpoint.wealth')]),wealth[0]+.5,wealth[1]+.5)]:[]))
  }
  private drawControls() {
    const c=this.cell,{cols,rows}=this.level.grid
    this.controls.replaceChildren()
    for(const [x,y] of rect(0,0,cols,rows)){
      const cell=button('level.placeAt',()=>{if(this.held)this.placeAt([x,y]);else if(this.apertureMode)this.finishOpening([x,y]);else if(this.selected){this.selected=undefined;this.refresh()}},'grid-target',{x:x+1,y:y+1})
      cell.title=cell.textContent??''
      cell.setAttribute('aria-label',cell.title)
      cell.textContent=''
      cell.tabIndex=-1
      this.controls.append(position(cell,x*c,y*c,c,c))
    }
    if(!this.apertureMode)for(const item of this.session.index.items) {
      item.cells.forEach(([x,y],i)=>{
        const btn=buttonText('',()=>this.select(item.id),'furniture-target')
        btn.setAttribute('aria-label',t(item.def.name))
        btn.title=t(item.def.name)
        btn.tabIndex=i===0?0:-1
        if(this.session.definition(item.id))this.furnitureDrag(btn,item.id)
        this.controls.append(position(btn,x*c,y*c,c,c))
      })
    }
    // Doors and windows can be dragged at any time; a click opens their details.
    for(const a of this.session.index.apertures){
      if(!this.apertureMode&&!a.movable)continue
      const edges=openingEdges(a)
      const [x,y]=edgeLine(edges[0],c),[,,x2,y2]=edgeLine(edges[edges.length-1],c)
      const btn=button('opening.'+a.kind,()=>{this.apertureId=a.id;if(!this.apertureMode)this.toggleOpenings(a.id);else this.refresh()},'opening-target'+(!a.movable?' fixed':'')+(a.id===this.apertureId?' chosen':''))
      btn.setAttribute('aria-label',t('opening.'+a.kind));btn.title=btn.textContent??'';btn.textContent=''
      if(a.movable)pointerDrag(btn,{
        start:()=>{this.apertureId=a.id;if(this.apertureMode)this.paint()},
        move:event=>{const p=this.snapOpening(a,event);this.openingPreview=this.session.openingCandidate(a,p)?{...a,x:p[0],y:p[1]}:undefined;this.paint()},
        end:(event,moved)=>{if(moved)this.finishOpening(this.snapOpening(a,event));else if(this.apertureMode)this.refresh()},
        cancel:()=>{this.openingPreview=undefined;this.refresh()},
      })
      const pad=16
      this.controls.append(position(btn,x-(x===x2?pad:0),y-(y===y2?pad:0),Math.max(pad*2,x2-x),Math.max(pad*2,y2-y)))
    }
    const item=this.session.index.items.find(i=>i.id===this.selected)
    if(item&&this.toolsOpen&&!this.held&&!this.apertureMode&&this.session.definition(item.id)){
      const [w,h]=this.size(item.def,item.pose.r)
      this.controls.append(this.floatingTools({x:this.origin[0]+item.pose.x*c,y:this.origin[1]+item.pose.y*c,w,h},this.origin))
    }
  }
  /** Rotate and return buttons beside a selected piece. */
  private floatingTools({x,y,w,h}:Box,[left,top]:Point=[0,0]) {
    const below=y+h+58<1030
    const node=position(el('div','floating-tools',[button('level.rotate',()=>this.rotate()),button('level.return',()=>this.returnItem())]),
      Math.max(120,Math.min(1800,x+w/2))-left,(below?y+h+8:Math.max(8,y-54))-top)
    return node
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
    if(!this.apertureMode)this.apertureId=undefined
    this.highlights=[]
    this.refresh()
  }
  private toggleOpenings(id?:string) {
    this.letGo()
    this.selected=undefined;this.apertureId=id
    this.apertureMode=!this.apertureMode
    if(this.apertureMode){this.showCard();this.say('opening.help')}
    else {this.apertureId=undefined;this.status.textContent=''}
    this.refresh()
  }
  private drawTray() {
    const {items,loose={}}=this.session.save.board
    const cards=this.level.tray.filter(item=>!items[instanceId(item)]&&!loose[instanceId(item)]&&instanceId(item)!==this.held?.id)
    // Up to three cards hang in one column as on the mockup; more of them use two, so none is buried.
    const columns=cards.length>3?2:1,perColumn=Math.ceil(cards.length/columns)
    const fit=perColumn>4?.6:perColumn>2?.74:1
    const sizes=cards.map(({furniture:id})=>{
      const def=furniture[id],w=def.cells[0].length,h=def.cells.length,r:Pose['r']=w>h?1:0
      return {def,r,unit:Math.min(84/Math.min(w,h),146/Math.max(w,h),72)*fit,tall:Math.max(w,h)}
    })
    this.tray.replaceChildren(el('h3','',[t('level.tray')]))
    this.tray.classList.toggle('waiting',this.apertureMode)
    this.tray.classList.toggle('two-columns',columns===2)
    for(let column=0;column<columns;column++){
      const members=cards.map((_,i)=>i).filter(i=>i%columns===column)
      const heights=members.map(i=>sizes[i].unit*sizes[i].tall+16)
      const room=338,total=heights.reduce((sum,h)=>sum+h,0),gap=members.length>1?Math.min(16,(room-total)/(members.length-1)):0
      let y=Math.max(0,(room-total-gap*(members.length-1))/2)
      members.forEach((i,n)=>{
        const id=instanceId(cards[i]),{def,r,unit}=sizes[i]
        const control=buttonText('',()=>this.pick(id),'tray-card'+(id===this.selected?' selected':''))
        control.setAttribute('aria-label',t(def.name))
        control.disabled=this.apertureMode
        control.append(el('span','tray-label',[t(def.name)]),el('span','photo',[furnitureNode(def,r,unit)]))
        const [left,width,centre]=columns===1?[0,268,204]:column?[126,142,72]:[0,142,72]
        control.style.setProperty('--column',centre+'px')
        this.furnitureDrag(control,id)
        this.tray.append(position(control,left,y,width,heights[n]))
        y+=heights[n]+gap
      })
    }
    if(this.apertureMode)this.tray.title=t('opening.tray')
    else this.tray.removeAttribute('title')
  }
  private drawLoose() {
    const c=this.cell
    this.loose.replaceChildren(...Object.entries(this.session.save.board.loose??{}).flatMap(([id,{x,y,r}])=>{
      const def=this.session.definition(id)
      if(!def||id===this.held?.id)return []
      const [w,h]=this.size(def,r),chosen=id===this.selected
      const control=buttonText('',()=>this.select(id),'loose-item'+(chosen?' selected':''))
      control.dataset.furniture=id
      control.setAttribute('aria-label',t(def.name));control.title=t(def.name)
      control.disabled=this.apertureMode
      control.append(furnitureNode(def,r,c))
      this.furnitureDrag(control,id)
      return [position(control,x,y,w,h),...(chosen&&this.toolsOpen&&!this.held&&!this.apertureMode?[this.floatingTools({x,y,w,h})]:[])]
    }))
  }
  private drawHand() {
    this.root.classList.toggle('holding',Boolean(this.held))
    this.hand.replaceChildren(...(this.held?[this.held.node,el('div','hand-tools',[
      button('level.rotate',()=>this.rotate()),button('level.return',()=>this.returnItem()),button('ui.cancel',()=>this.cancel()),
    ])]:[]))
  }
  /** Takes a piece in hand. Without a pointer position it waits where it was. */
  private pick(id:string,at?:Point,grab?:Point) {
    const def=this.session.definition(id)
    if(!def)return
    const {items,loose={}}=this.session.save.board,c=this.cell
    const placed=items[id],lying=loose[id],r=placed?.r??lying?.r??0,[w,h]=this.size(def,r)
    const from:Point=placed?[this.origin[0]+placed.x*c,this.origin[1]+placed.y*c]:lying?[lying.x,lying.y]:[204-w/2,570-h/2]
    const node=el('div','held-item',[furnitureNode(def,r,c)])
    this.letGo()
    this.selected=id
    this.showCard()
    this.held={id,r,grab:grab??[w/2,h/2],at:at??[from[0]+w/2,from[1]+h/2],node}
    this.hand.replaceChildren(node)
    this.session.emit({type:'pickedUp',id})
    this.carry(this.held.at)
    if(!at){this.say('level.held',{name:t(def.name)});this.refresh()}
    else {this.drawProperties();this.paint()}
  }
  private furnitureDrag(btn:HTMLElement,id:string) {
    let from:Point=[0,0]
    pointerDrag(btn,{
      start:event=>{from=toLogical(this.stage,event)},
      move:event=>{
        const at=toLogical(this.stage,event)
        if(this.held?.id!==id){
          const {items,loose={}}=this.session.save.board,placed=items[id],lying=loose[id]
          const corner:Point|undefined=placed?[this.origin[0]+placed.x*this.cell,this.origin[1]+placed.y*this.cell]:lying?[lying.x,lying.y]:undefined
          this.pick(id,at,corner&&[from[0]-corner[0],from[1]-corner[1]])
          btn.classList.add('lifted-away')
        }
        this.carry(at)
      },
      end:(event,moved,[vx,vy])=>{
        if(!moved||!this.held)return
        this.carry(toLogical(this.stage,event))
        const scale=this.stage.getBoundingClientRect().width/1920
        this.drop([vx/scale,vy/scale])
      },
      cancel:()=>this.cancel(),
    })
  }
  /** Puts down or throws what is in hand: onto the plan, onto the desk, or off the screen. */
  private drop(velocity:Velocity=[0,0]) {
    const box=this.heldBox(),def=this.held&&this.session.definition(this.held.id)
    if(!this.held||!box||!def)return
    const {id,r,node}=this.held,end=toss(box,velocity),name=t(def.name)
    if(end.gone){
      this.letGo()
      this.root.append(node)
      flyOff(node,box,end)
      this.session.returnToTray(id)
      this.toolsOpen=false
      this.say('level.thrown',{name})
      this.refresh()
      return
    }
    const rest={...box,x:end.x,y:end.y},pose=this.poseOf(rest,r),issue=this.session.index.placement(id,def,pose)
    if(!issue){this.settle(()=>this.session.place(id,pose),'level.placed');return}
    if(this.inHouse(rest)&&!end.thrown){
      // Not a legal spot: the piece stays in hand, over the tiles it cannot use.
      this.highlights=footprint(def,pose)
      this.say('placement.'+issue)
      this.refresh()
      return
    }
    const spot=this.beside(rest)
    this.settle(()=>this.session.putAside(id,{x:Math.round(spot.x),y:Math.round(spot.y),r}),'level.loose')
    const lying=this.loose.querySelector<HTMLElement>('[data-furniture="'+id+'"]')
    if(lying)slide(lying,spot.x-box.x,spot.y-box.y)
  }
  private settle(commit:()=>void,message:string) {
    this.letGo()
    this.toolsOpen=true
    commit()
    this.say(message)
    this.refresh()
  }
  /** The nearest place where a piece lies clear of the rooms. */
  private beside(box:Box):Box {
    const c=this.cell,rooms=this.level.rooms.flatMap(room=>regionCells(room.cells)).filter(cell=>this.session.index.room(cell))
      .map(([x,y])=>[this.origin[0]+x*c,this.origin[1]+y*c])
    const clear=({x,y,w,h}:Box)=>rooms.every(([left,top])=>x+w<=left+7||y+h<=top+7||x>=left+c-7||y>=top+c-7)
    for(let d=0;d<1000;d+=6)for(const [dx,dy] of [[0,1],[1,0],[-1,0],[0,-1]]){
      const next={...box,x:box.x+dx*d,y:box.y+dy*d}
      if(clear(next)&&visible(next)>.5)return next
    }
    return box
  }
  private placeAt([x,y]:Point) {
    const def=this.held&&this.session.definition(this.held.id)
    if(!this.held||!def)return
    const {id,r}=this.held,pose:Pose={x,y,r},issue=this.session.index.placement(id,def,pose)
    if(issue){this.highlights=footprint(def,pose);this.say('placement.'+issue);this.paint();return}
    this.settle(()=>this.session.place(id,pose),'level.placed')
  }
  private select(id:string) {
    if(this.selected===id&&this.toolsOpen&&this.session.definition(id)){this.pick(id);return}
    this.letGo()
    this.selected=id;this.toolsOpen=true
    this.showCard()
    this.refresh()
  }
  private rotate() {
    if(!this.selected||this.apertureMode)return
    const def=this.session.definition(this.selected)
    if(!def)return
    if(this.held){
      const {grab:[gx,gy],r}=this.held,[,h]=this.size(def,r)
      this.held.r=rotated(r)
      this.held.grab=[h-gy,gx]
      this.held.node.replaceChildren(furnitureNode(def,this.held.r,this.cell))
      this.preview=undefined
      this.highlights=[]
      this.carry(this.held.at)
      this.drawProperties();this.paint()
      return
    }
    const lying=this.session.save.board.loose?.[this.selected]
    if(lying){
      const [w,h]=this.size(def,lying.r)
      this.session.putAside(this.selected,{x:Math.round(lying.x+(w-h)/2),y:Math.round(lying.y+(h-w)/2),r:rotated(lying.r)})
      this.toolsOpen=true;this.say('level.rotated');this.refresh()
      return
    }
    const pose=this.session.save.board.items[this.selected]
    if(!pose)return
    const w=def.cells[0].length,h=def.cells.length
    const dx=((pose.r%2?h:w)-(pose.r%2?w:h))/2
    const dy=-dx
    const r=rotated(pose.r)
    const options:Pose[]=[{x:Math.round(pose.x+dx),y:Math.round(pose.y+dy),r},{...pose,r},
      {x:Math.floor(pose.x+dx),y:Math.floor(pose.y+dy),r},{x:Math.ceil(pose.x+dx),y:Math.ceil(pose.y+dy),r}]
    const candidate=options.find(next=>!this.session.index.placement(this.selected!,def,next))
    if(candidate){this.session.place(this.selected,candidate,true);this.say('level.rotated')}
    else this.say('level.rotateBlocked')
    this.toolsOpen=true
    this.refresh()
  }
  /** Empties the hand without changing the board. */
  private letGo() {
    this.held?.node.remove()
    this.held=undefined
    this.preview=undefined
    this.highlights=[]
  }
  private cancel() {
    this.letGo()
    this.say('level.cancelled')
    this.refresh()
  }
  private returnItem() {
    if(!this.selected)return
    const def=this.session.definition(this.selected)
    this.letGo()
    this.session.returnToTray(this.selected)
    this.toolsOpen=false
    if(def)this.say('level.thrown',{name:t(def.name)})
    this.refresh()
  }
  private rewind(redo:boolean) {
    this.letGo()
    this.toolsOpen=false
    if(redo)this.session.redo()
    else this.session.undo()
    this.refresh()
  }
  private drawTips() {
    const checks=checkpoints(this.level,this.session.index,this.session.results)
    const count=el('small','',[el('b','',[String(checks.filter(c=>c.status==='good').length)]),' / '+checks.length])
    this.tips.replaceChildren(el('h3','tip-count',[t('level.tips'),count]))
    for(const cp of checks){
      const status=t('status.'+cp.status)
      const control=buttonText('',()=>this.openNotes(cp.rule),'tip '+cp.status+(cp.rule===this.markedRule?' marked':''))
      control.setAttribute('aria-label',t(cp.label)+' '+status)
      control.append(el('span','tip-label pen',[t(cp.label)]),el('strong','stamp '+cp.status,[status]))
      control.onpointerenter=()=>this.point(cp.rule)
      control.onpointerleave=()=>this.point()
      this.tips.append(control)
    }
  }
  private showCard() {
    if(!this.card.gone)return
    this.card={gone:false,x:0,y:0}
    this.properties.style.transform=''
    this.properties.animate([{translate:'0px -40px',opacity:0},{translate:'0px 0px',opacity:1}],{duration:220,easing:'ease-out'})
  }
  /** The details card can be pushed around the desk or thrown away; choosing furniture clips in a new one. */
  private cardDrag() {
    let from:Point=[0,0],start:Point=[0,0]
    const shift=(x:number,y:number)=>{this.card.x=x;this.card.y=y;this.properties.style.transform='translate('+x+'px,'+y+'px)'}
    const move=(event:PointerEvent)=>{const [x,y]=toLogical(this.stage,event);shift(start[0]+x-from[0],start[1]+y-from[1])}
    pointerDrag(this.properties,{
      start:event=>{from=toLogical(this.stage,event);start=[this.card.x,this.card.y]},
      move:event=>{this.properties.classList.add('lifted');move(event)},
      end:(event,moved,[vx,vy])=>{
        this.properties.classList.remove('lifted')
        if(!moved)return
        move(event)
        const scale=this.stage.getBoundingClientRect().width/1920
        const node=this.properties,box={x:node.offsetLeft+this.card.x,y:node.offsetTop+this.card.y,w:node.offsetWidth,h:node.offsetHeight}
        const end=toss(box,[vx/scale,vy/scale])
        if(end.gone){this.discardCard(end);return}
        shift(this.card.x+end.x-box.x,this.card.y+end.y-box.y)
        slide(node,end.x-box.x,end.y-box.y)
      },
      cancel:()=>{this.properties.classList.remove('lifted');shift(...start)},
    })
  }
  private discardCard(to?:{x:number;y:number}) {
    const node=this.properties,box={x:node.offsetLeft+this.card.x,y:node.offsetTop+this.card.y,w:node.offsetWidth,h:node.offsetHeight}
    if(this.apertureMode)this.toggleOpenings()
    const copy=node.cloneNode(true)
    if(copy instanceof HTMLElement){delete copy.dataset.layoutId;copy.inert=true;this.root.append(copy);flyOff(copy,box,to??{x:box.x,y:box.y})}
    this.card.gone=true
    this.say('property.discarded')
    this.drawProperties()
  }
  private drawProperties() {
    const def=this.selected?this.session.definition(this.selected)??this.session.index.items.find(i=>i.id===this.selected)?.def:undefined
    const item=this.session.index.items.find(i=>i.id===this.selected)
    const a=this.selectedOpening()
    const content:HTMLElement[]=[]
    if(this.apertureMode){
      if(a)content.push(el('h3','marker pen opening-name',[t('opening.'+a.kind)]))
      content.push(el('p','',[t('opening.help')]))
      if(a){
        content.push(el('p','',[t('direction.'+a.side),' · ',t('level.cells',{n:a.len})]))
        if(a.movable){
          const list=this.candidates(a)
          content.push(el('div','property-actions',[-1,1].map(delta=>{
            const axis='NS'.includes(a.side)?'x':'y'
            const dest=list.find(p=>p[axis]===a[axis]+delta)
            const control=button(delta<0?'opening.prev':'opening.next',()=>{if(dest)this.finishOpening([dest.x,dest.y])})
            control.disabled=!dest
            return control
          })))
        }else content.push(el('p','',[t('opening.fixed')]))
      }
      content.push(button('opening.done',()=>this.toggleOpenings(),'primary'))
    }else if(def){
      const r=this.held?.r??item?.pose.r??this.session.save.board.loose?.[this.selected??'']?.r??0
      const w=def.cells[0].length,h=def.cells.length,[across,down]=r%2?[h,w]:[w,h]
      const edge=def.edges.head?.[0]??def.edges.front?.[0]
      content.push(el('div','property-figure',[furnitureNode(def,r,Math.min(47,230/across,190/down))]),el('h3','marker pen',[t(def.name)]),
        el('dl','property-grid',[
          el('div','',[el('dt','',[t('property.element')]),el('dd','element pen '+def.element,[t('element.'+def.element)])]),
          el('div','',[el('dt','',[t('property.size')]),el('dd','',[t('property.dimensions',{w:across,h:down})])]),
          el('div','',[el('dt','',[t(def.edges.head?'property.head':'property.facing')]),el('dd','',[edge?t('property.toward',{side:t('direction.'+turn(edge[2],r))}):t('ui.none')])]),
        ]),el('p','item-hint',[t(def.hint)]))
    }else content.push(el('p','property-empty',[t('property.select')]))
    const away=icon('','property.discard',()=>this.discardCard())
    away.classList.add('card-toss')
    away.append(glyph('close'))
    this.properties.classList.toggle('gone',this.card.gone)
    this.properties.replaceChildren(el('h2','',[t(this.apertureMode?'opening.mode':'property.title')]),...content,away)
  }
  private openNotes(id?:string, tab?:string) {
    if(id)this.mark(id)
    const tips=checkpoints(this.level,this.session.index,this.session.results).map(cp=>cp.rule)
    const dialog=notebook(this.stage,Object.values(rules),this.level.rules,id,(rule,place)=>this.pin(rule,place),rule=>this.mark(rule),tips,tab)
    dialog.addEventListener('close',()=>{if(this.markedRule&&!this.session.results[this.markedRule]?.pass)this.point(this.markedRule,2600)},{once:true})
  }
  private mark(id?:string) {
    this.markedRule=id
    this.fortune=preferences.drawing.fortune||id==='wealth'
    this.drawTips();this.drawLabels();this.paint()
  }
  /** Circles the pieces breaking a rule, for as long as it is pointed at or for `time` ms. */
  private point(id?:string,time?:number) {
    window.clearTimeout(this.pointing)
    this.pointed=id
    if(!this.held)this.highlights=id?this.session.results[id]?.cells??[]:[]
    if(id&&time)this.pointing=window.setTimeout(()=>this.point(),time)
    this.drawLabels();this.paint()
  }
  private pin(id:string,place?:PinPlace) {
    if(!place){
      const n=this.session.save.memos.filter(note=>note.id!==id).length
      this.session.setMemo(id,[17+n*26,55+n*40]);this.say('notebook.pinned');this.drawMemos()
      return
    }
    const {x,y,velocity}=place,end=toss({x,y,w:372,h:334},velocity)
    if(end.gone){this.returnMemo(id);return}
    this.session.setMemo(id,[Math.round(end.x),Math.round(end.y)])
    this.say('notebook.pinned')
    this.drawMemos()
    const card=this.memoHost.lastElementChild
    if(card instanceof HTMLElement)slide(card,end.x-x,end.y-y)
  }
  /** Puts a note back in the notebook; its cover nods as it goes in. */
  private returnMemo(id:string) {
    this.session.setMemo(id)
    this.drawMemos()
    this.say('notebook.returned')
    this.cover.animate([{rotate:'0deg',scale:'1'},{rotate:'-3deg',scale:'1.05',offset:.4},{rotate:'0deg',scale:'1'}],{duration:320,easing:'ease-out'})
  }
  private drawMemos() {
    const cards=this.session.save.memos.flatMap(note=>{
      const rule=rules[note.id]
      if(!rule)return []
      const card=position(el('div','memo',[noteCard(rule)]),note.x,note.y)
      card.dataset.memo=note.id
      const close=icon('','ui.close',()=>this.returnMemo(note.id))
      close.classList.add('memo-close')
      close.append(glyph('close'))
      card.append(close,button('notebook.move',()=>this.moveMemo(note.id,note.x,note.y),'memo-move'))
      card.onpointerenter=()=>this.point(note.id)
      card.onpointerleave=()=>this.point()
      let offset:Point=[0,0],here:Point=[note.x,note.y]
      const move=(event:PointerEvent)=>{const p=toLogical(this.stage,event);here=[p[0]-offset[0],p[1]-offset[1]];position(card,...here);this.cover.classList.toggle('ready',overCover(p))}
      pointerDrag(card,{
        start:event=>{const p=toLogical(this.stage,event);offset=[p[0]-note.x,p[1]-note.y];card.style.zIndex='5'},
        move:event=>{card.classList.add('lifted');move(event)},
        end:(event,moved,[vx,vy])=>{
          if(!moved){
            const top=this.session.save.memos.at(-1)
            if(top?.id!==note.id){this.session.setMemo(note.id,here);this.drawMemos()}
            return
          }
          move(event)
          card.classList.remove('lifted')
          this.cover.classList.remove('ready')
          const [x,y]=toLogical(this.stage,event),scale=this.stage.getBoundingClientRect().width/1920
          const box={x:here[0],y:here[1],w:card.offsetWidth,h:card.offsetHeight},end=toss(box,[vx/scale,vy/scale])
          if(end.gone||(!end.thrown&&overCover([x,y]))){
            this.returnMemo(note.id)
            this.root.append(card)
            flyOff(card,box,end.gone?end:{x:40,y:900})
            return
          }
          this.session.setMemo(note.id,[Math.round(end.x),Math.round(end.y)])
          this.drawMemos()
          const settled=this.memoHost.lastElementChild
          if(settled instanceof HTMLElement)slide(settled,end.x-box.x,end.y-box.y)
        },
        cancel:()=>{this.cover.classList.remove('ready');this.drawMemos()},
      })
      card.ondblclick=()=>this.returnMemo(note.id)
      return [card]
    })
    this.memoHost.replaceChildren(...cards)
  }
  private moveMemo(id:string,x:number,y:number) {
    const directions:[[number,number],string][]=[[[0,-35],'N'],[[35,0],'E'],[[0,35],'S'],[[-35,0],'W']]
    let point:Point=[x,y]
    const d=modal(this.stage,'notebook.move',el('div','dialog-actions',directions.map(([[dx,dy],side])=>button('direction.'+side,()=>{
      point=[Math.max(-60,Math.min(1600,point[0]+dx)),Math.max(-60,Math.min(800,point[1]+dy))]
      this.session.setMemo(id,point);this.drawMemos()
    }))))
    if(import.meta.env.DEV)d.dataset.layoutMemo=id
    d.append(button('ui.done',()=>d.close(),'primary'))
  }
  private review() {
    if(this.held){this.say('level.dropBeforeReview');return}
    const before=this.session.save
    const result=this.session.submit()
    if(result.pass)this.actions.solution?.(this.session)
    if(result.pass&&!this.actions.solution){this.complete(before);return}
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
    else if(state==='display') displayOptions(this.stage)
    else {
      const memo=this.session.save.memos.find(memo=>memo.id===detail)
      if(memo)this.moveMemo(memo.id,memo.x,memo.y)
    }
  }
  private complete(saved:LevelSave) {
    const { next, completePreview } = this.actions
    const again=completePreview?.again??saved.cleared
    const pet=completePreview?.pet??pets[Math.floor(Math.random()*pets.length)]
    const petArt:Record<Pet,string>={catTop:'cat-top',dog:'dog',catRight:'cat-right'}
    const art=(id:string,name:string)=>{
      const node=layoutItem('result.'+id,el('div','complete-art complete-'+id))
      node.style.backgroundImage='url("'+completeArt(name)+'")'
      return node
    }
    const control=(id:string,key:string,action:()=>void,primary=false)=>{
      const node=layoutItem('result.'+id,button(key,action,'complete-button'+(primary?' complete-next':'')))
      node.autofocus=primary
      return node
    }
    const levelName=this.actions.name??t(this.level.title)
    const number=this.level.id.match(/-(\d+)$/)?.[1]
    const caption=number?t('result.levelCaption',{category:t('category.'+this.level.id.split('-')[0]),n:String(Number(number)).padStart(2,'0'),name:levelName}):levelName
    const earned=rewardsOf(levels,progress.levels,this.level,again)
    const reward=(id:'charm'|'coins')=>{
      const change=earned[id]
      if(!change)return []
      const {from,to}=change
      const picture=art(id,id)
      picture.setAttribute('role','img')
      picture.setAttribute('aria-label',t('result.'+id))
      return [picture,
        layoutItem('result.'+id+'Gain',el('p','complete-gain complete-'+id+'Gain',[t('result.gain',{n:to-from})])),
        layoutItem('result.'+id+'Held',el('p','complete-held complete-'+id+'Held',[t('result.held',{from,to})]))]
    }
    const content=el('div','complete-content'+(earned.coins?'':' charm-only'),[
      art('paper','paper'),art('confetti','confetti'),art(pet,petArt[pet]),
      layoutItem('result.level',el('p','complete-level',[caption])),
      layoutItem('result.title',el('h2','complete-title',[t('result.complete')])),
      art('stamp','stamp'),
      layoutItem('result.reward',el('p','complete-reward',[t(again?'result.rewardAgain':'result.rewardFirst')])),
      ...reward('charm'),
      ...(earned.coins?[layoutItem('result.divider',el('i','complete-divider')),...reward('coins')]:[]),
      layoutItem('result.actions',el('footer','complete-actions',[
        control('mainMenu','pause.titleReturn',()=>confirmation(this.stage,'title',()=>{dialog.close();this.actions.title()})),
        control('restart','pause.reset',()=>confirmation(this.stage,'reset',()=>{dialog.close();this.session.reset();this.toolsOpen=false;this.cancel()})),
        ...(next?[control('next','result.next',()=>{dialog.close();next()},true)]:[]),
      ])),
    ])
    const dialog=modal(this.stage,'result.complete',content,'commission-complete')
  }
  private pause() {
    const entry=(id:string,art:string,key:string,action:()=>void,className='')=>{
      const control=button(key,action,className)
      control.prepend(el('i','menu-art '+art))
      return layoutItem('S06.'+id,control)
    }
    const menu=el('div','pause-list',[
      entry('resume','resume','pause.resume',()=>dialog.close()),
      entry('howto','howto','pause.howto',()=>this.actions.howto()),
      entry('settings','settings','pause.settings',()=>this.actions.settings()),
      entry('restart','restart','pause.reset',()=>confirmation(this.stage,'reset',()=>{dialog.close();this.session.reset();this.toolsOpen=false;this.cancel()})),
      entry('mainMenu','home','pause.titleReturn',()=>confirmation(this.stage,'title',()=>this.actions.title())),
      entry('quit','quit','pause.quit',()=>confirmation(this.stage,'quit',()=>this.actions.quit()),'danger'),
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
