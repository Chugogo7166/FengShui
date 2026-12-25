import { BoardPainter, cellSize } from '../../board/paint'
import { planLabels } from '../../board/labels'
import { furnitureNode } from '../../board/sprites'
import { calm, deskExit, edgeLabelBox, flyOff, slide, toss, visible, type Box, type Velocity } from '../../board/toss'
import { arrows, pointerDrag } from '../../board/pointer'
import { toLogical, WIDTH } from '../../board/stage'
import { furniture, levels, rules } from '../../data/loader'
import type { Furniture, Level, Point, Pose, Rule } from '../../data/schemas'
import { instanceId, type Aperture, type DeskExit } from '../../engine/board'
import { missingPieces, primitives, tips, type Tip } from '../../engine/checks'
import { facingRoom } from '../../engine/facing'
import { edgeLine, footprint, openingEdges, pointKey, rect, regionCells, turn } from '../../engine/geometry'
import { t } from '../../i18n'
import { playEffect, type Effect } from '../../effects/audio'
import { confetti, landing, windfall } from '../../effects/marks'
import { platform } from '../../platform'
import effects from '../../../data/effects.json'
import { earnCoins, preferences, progress, saveLevel } from '../../state/progress'
import { charmGain, Session, type Gain, type LevelSave } from '../../state/session'
import { button, buttonText, el, glyph, icon, keepFocus, letterText, position } from '../dom'
import { displayOptions } from '../menu'
import { pokeable } from '../toys'
import { badName, noteCard, notebook, type PinPlace } from '../notebook'
import { confirmation, modal, type Screen } from '../router'
import { layoutItem, layoutSurface } from '../../layout/runtime'
import { firstHome, nextLesson, pawHint } from './coach'

const rotated=(r:Pose['r'])=>((r+1)%4) as Pose['r']
const edgeLabelSize={width:168,height:72}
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
/** `r` is how the piece was taken in hand, `shown` how it stands now: along a wall it turns by itself until it is `turned` by hand. */
type Held={ id:string; r:Pose['r']; shown:Pose['r']; turned:boolean; grab:Point; at:Point; node:HTMLElement }
export type LevelActions = { list():void; next?:()=>void; title():void;
  /** Set on the last of the master's levels: after it, the commissions of other players are what is left. */
  graduate?:()=>void; quit():void; howto():void; settings():void; solution?:(session:Session)=>void; name?:string; preview?:boolean;
  /** Set on a level from the community board. Its coins are paid under `id`; `unpaid` says why there are none. */
  community?:{ id:string; author:string; unpaid?:'result.own'|'result.sample' }; completePreview?:{ again:boolean } }

const completeArt=(name:string)=>import.meta.env.BASE_URL+'layout-art/complete-'+name+'.png'
export const completeImages=['paper','confetti','cat-top','dog','cat-right','stamp','label','charm','coins','button','button-primary'].map(completeArt)

/** One line of the master's marking: a rule, the walkways, or the pieces still to place. */
type Mark={status:Tip['status'];text:string;open:()=>void}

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
  private edgeLabels=el('div','edge-labels')
  private edgeFurniture=el('div')
  private labelExits=new WeakMap<HTMLButtonElement,DeskExit>()
  private letter=layoutItem('S04.letter',el('aside','letter'))
  private envelope?:HTMLButtonElement
  private letterOffset={x:0,y:0}
  private letterName=layoutItem('S04.letterName',buttonText('',()=>this.openLetter(),'tray-card thrown letter-name'))
  private memoHost=el('div','memos')
  private sheet=el('div','sheet-grid')
  private loose=el('div','loose-items')
  private hand=el('div','hand')
  private coach=el('div','coaching')
  private cover=el('button')
  private cell:number
  private origin:Point
  private send!:HTMLElement
  private painter:BoardPainter
  private unsubscribe:()=>void
  private keyboard:(event:KeyboardEvent)=>void
  private selected?:string
  /** Furniture in hand. It follows the pointer freely; only the preview snaps to tiles. */
  private held?:Held
  private toolsOpen=false
  private card={gone:false,x:0,y:0}
  /** All that is left of the details card once it is thrown off the desk; it calls the card back. */
  private cardName=layoutItem('S04.propertiesName',buttonText('',()=>this.showCard(),'tray-card thrown card-name'))
  private preview?:{def:Furniture;pose:Pose;valid:boolean}
  private highlights:Point[]=[]
  private apertureMode=false
  private apertureId?:string
  private openingPreview?:Aperture
  private fortune=preferences.drawing.fortune
  private lastWheel=0
  /** Rules that changed sides since the tips were last drawn. */
  private turned=new Set<string>()
  private toast?:number
  private markedRule?:string
  /** The rule whose mistakes are circled right now. */
  private pointed?:string
  private pointing?:number
  /** The player has been in this home before, so the letter stays folded. */
  private returning:boolean
  /** Set while the first home is still being learned. */
  private learning:{read:boolean;shown?:string}|undefined
  private redraw=()=>{this.fortune=preferences.drawing.fortune;this.refresh()}
  readonly session:Session
  ready?:Promise<unknown>

  constructor(private stage:HTMLElement,readonly level:Level,private actions:LevelActions, session?:Session) {
    this.returning=Boolean(session??progress.levels[level.id])
    this.session=session??new Session(level,furniture,rules,actions.solution?undefined:progress.levels[level.id])
    this.selected=this.session.index.items.find(item=>item.def.id==='bed_double')?.id
    if(level.id===firstHome&&!actions.preview&&!actions.solution&&!actions.community&&!this.session.save.cleared)this.learning={read:false}
    this.cell=cellSize(level.grid.cols,level.grid.rows)
    const w=level.grid.cols*this.cell,h=level.grid.rows*this.cell
    this.origin=[Math.round(960-w/2),Math.round(558-h/2)]
    position(this.surface,...this.origin,w,h)
    position(this.boardLabels,...this.origin,w,h)
    position(this.controls,...this.origin,w,h)
    this.painter=new BoardPainter(this.surface,this.cell,()=>{})
    this.unsubscribe=this.session.subscribe(event=>{
      if(event.type==='changed'&&!actions.preview&&!actions.solution&&!saveLevel(level.id,this.session.save))this.say('level.saveError')
      if(event.type==='ruleChanged')this.turned.add(event.id)
      if(event.type==='changed')this.answer()
      if(event.type in effects.events)playEffect(effects.events[event.type as keyof typeof effects.events] as Effect)
      if(event.type==='levelCleared'&&!actions.preview&&!actions.solution)platform.achievement?.('FIRST_COMMISSION')
    })
    this.keyboard=event=>{
      if(this.stage.querySelector('dialog[open]'))return
      if(event.key==='Escape'){
        if(this.held)this.cancel()
        else if(this.apertureMode)this.toggleOpenings()
        else if(this.session.save.memos.length){for(const memo of this.session.save.memos)this.session.setMemo(memo.id);this.drawMemos()}
        else this.pause()
      }
      else if(this.held&&event.key in arrows){
        event.preventDefault()
        const [x,y]=arrows[event.key]
        this.carry([this.held.at[0]+x*this.cell,this.held.at[1]+y*this.cell])
      }
      else if(this.held&&event.key==='Enter'&&document.activeElement===document.body){
        event.preventDefault()
        const {id}=this.held
        this.drop()
        if(!this.held)this.root.querySelector<HTMLElement>('.board-controls [data-furniture="'+id+'"],.loose-item[data-furniture="'+id+'"]')?.focus()
      }
      else if(event.key==='Delete'||event.key==='Backspace'){event.preventDefault();this.returnItem()}
      else if(event.key.toLowerCase()==='h')this.openNotes()
      else if(event.key.toLowerCase()==='m')this.pause()
      else if(event.key==='?')this.actions.howto()
      else if(/^[1-9]$/.test(event.key)){
        const rule=this.level.rules[Number(event.key)-1]
        if(rule){this.mark(rule);this.pin(rule);this.point(rule,2600)}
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
      if(this.actions.community)this.root.dataset.layoutPost=this.actions.community.id
    }
    const c=this.cell
    position(this.sheet,302,134,1298,868)
    this.sheet.style.backgroundSize=c+'px '+c+'px'
    this.sheet.style.backgroundPosition=(this.origin[0]-302)%c+'px '+(this.origin[1]-134)%c+'px'
    const name=this.actions.name??t(this.level.title)
    const official=this.level.id.match(/-(\d{3})$/)?.[1]
    const number=official&&!this.actions.community&&!this.actions.solution?t('level.number',{n:levelNumber(Number(official))}):t('editor.badge')
    const scale=el('div','scale-bar',Array.from({length:6},(_,i)=>el('span','',[String(i)])))
    scale.style.width=c*5+'px'
    const frame=position(el('footer','drawing-title',[
      el('span','number',[this.level.brief?this.letterButton(number):number]),
      el('span','name',[t('level.drawing',{name})]),
      el('span','sheet-label',[t('level.drawingNo')]),
      el('span','floor',[this.level.floor]),
      el('span','scale',[t('level.scale'),scale,t('level.unit')]),
      el('span','sheet-no',[this.level.drawingNo]),
      el('span','compass',[el('small','',[t('level.north')]),pokeable(el('i'),'spin')]),
    ]),425,908,1068,90)
    this.status.setAttribute('role','status')
    const cover=this.cover=layoutItem('S04.notebook',button('notebook.title',()=>this.openNotes(),'notebook-cover'))
    cover.setAttribute('aria-label',t('notebook.title'))
    cover.replaceChildren(el('span','',[t('notebook.cover')]))
    const send=this.send=layoutItem('S04.submit',button('level.submit',()=>this.review(),'send'))
    send.setAttribute('aria-label',t('level.submit'))
    send.replaceChildren(el('span','',[t('level.submit')]),el('small','',[t('level.submitCaption')]))
    this.edgeLabels.append(this.edgeFurniture,this.cardName,this.letterName)
    this.root.append(this.sheet,this.surface,this.boardLabels,this.controls,frame,this.tips,this.tools,
      this.properties,cover,send,this.tray,this.loose,this.letter,this.memoHost,this.hand,this.coach,this.status,this.edgeLabels)
    this.letter.hidden=true
    this.letterName.hidden=true
    this.letterName.replaceChildren(this.nameTag(t('level.letter')))
    if(this.level.brief&&!this.returning&&!this.actions.preview)this.openLetter()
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
    this.dragPaper(this.properties,this.card,(box,to)=>this.discardCard(box,to))
    this.dragPaper(this.letter,this.letterOffset,(box,to)=>{
      const exit=deskExit(box,to)
      this.throwPaper(this.letter,box,to,exit.edge)
      this.hideLetter()
      this.markEdgeLabel(this.letterName,exit)
      this.letterName.hidden=false
      this.positionEdgeLabels()
    })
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
    this.ready=Promise.resolve().then(()=>{this.drawCoach();return this.root.isConnected?this.painter.start():undefined}).catch(()=>this.say('level.renderer'))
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
  private letterButton(number:string) {
    const control=this.envelope=buttonText(number,()=>{if(this.letter.hidden)this.openLetter();else this.foldLetter()},'letter-button')
    control.title=t('level.letter')
    control.setAttribute('aria-label',number+' '+t('level.letter'))
    control.setAttribute('aria-expanded','false')
    return control
  }
  /** The client's own words: what is wrong, said without naming a rule. */
  private openLetter() {
    const {brief}=this.level
    if(!brief||!this.letter.hidden)return
    this.letterOffset.x=this.letterOffset.y=0
    this.letter.style.transform=''
    this.letter.replaceChildren(el('h3','',[t('level.letter')]),el('p','',[letterText(brief.text)]),el('cite','',['— '+t(brief.client)]))
    this.letter.hidden=false
    if(document.activeElement===this.letterName)this.envelope?.focus({preventScroll:true})
    this.letterName.hidden=true
    this.positionEdgeLabels()
    this.envelope?.setAttribute('aria-expanded','true')
    if(!calm())this.letter.animate([{translate:'-430px 0',rotate:'-9deg'},{translate:'14px 0',rotate:'1deg',offset:.75},{translate:'0 0',rotate:'0deg'}],{duration:620,delay:260,fill:'backwards',easing:'cubic-bezier(.2,.7,.3,1)'})
  }
  private hideLetter() {
    this.letter.hidden=true
    this.envelope?.setAttribute('aria-expanded','false')
  }
  private foldLetter() {
    if(this.letter.hidden||!this.envelope)return
    for(const animation of this.letter.getAnimations())animation.cancel()
    if(calm()){this.hideLetter();return}
    const paper=this.letter.getBoundingClientRect(),envelope=this.envelope.getBoundingClientRect()
    const scale=this.stage.getBoundingClientRect().width/WIDTH
    const dx=(envelope.left+envelope.width/2-paper.left-paper.width/2)/scale
    const dy=(envelope.top+envelope.height/2-paper.top-paper.height/2)/scale
    this.letter.animate([{translate:'0 0',scale:'1',opacity:1},{translate:dx+'px '+dy+'px',scale:'.12',rotate:'14deg',opacity:.3}],{duration:380,easing:'ease-in'}).finished.then(()=>this.hideLetter(),()=>{})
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
  /** Where the piece in hand would stand if it were let go at `box`. */
  private standing({id,r,turned}:Held,def:Furniture,box:Box):Pose {
    const middle:Point=[(box.x+box.w/2-this.origin[0])/this.cell,(box.y+box.h/2-this.origin[1])/this.cell]
    return !turned&&preferences.faceRoom&&facingRoom(this.session.index,id,def,middle,r)||this.poseOf(box,r)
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
    const pose=this.standing(this.held,def,box),valid=!this.session.index.placement(this.held.id,def,pose)
    const next=valid||this.inHouse(box)?{def,pose,valid}:undefined
    this.show(this.held,def,box,next?pose.r:this.held.r)
    if(next?.valid===this.preview?.valid&&next?.pose.x===this.preview?.pose.x&&next?.pose.y===this.preview?.pose.y&&next?.pose.r===this.preview?.pose.r)return
    this.preview=next
    this.paint()
  }
  /** Draws the piece in hand around the middle of `box`, turned to `r`. */
  private show(held:Held,def:Furniture,box:Box,r:Pose['r']) {
    const [w,h]=this.size(def,r)
    position(held.node,box.x+(box.w-w)/2,box.y+(box.h-h)/2)
    if(held.shown===r)return
    const from=(held.shown-r+4)%4
    held.shown=r
    const art=furnitureNode(def,r,this.cell)
    held.node.replaceChildren(art)
    if(!calm())art.animate([{rotate:(from===3?-90:from*90)+'deg'},{rotate:'0deg'}],{duration:130,easing:'ease-out'})
    this.drawProperties()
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
    // With a piece in hand the keys move it, so no button may hold the focus.
    if(this.held)this.draw()
    else keepFocus(this.root,()=>this.draw())
  }
  private draw() {
    this.drawLabels()
    this.drawControls()
    this.drawTray()
    this.drawTips()
    this.drawProperties()
    this.positionEdgeLabels()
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
    this.drawCoach()
  }
  private drawCoach() {
    if(!this.learning||!this.root.isConnected)return
    const next=this.held?undefined:nextLesson(this.session,this.learning.read)
    // The paw would lie on the buttons of the piece it points at.
    const lesson=next==='move'&&this.toolsOpen?undefined:next
    const wrong=this.session.index.items.find(item=>Object.values(this.session.results).some(result=>result.culprits.includes(item.id)))
    const target=lesson&&{move:this.controls.querySelector('[data-furniture="'+wrong?.id+'"]'),note:this.tips.querySelector('.tip.bad'),card:this.tray.querySelector('.tray-card')??this.edgeFurniture.querySelector('.tray-card'),send:this.send}[lesson]
    const box=target?.getBoundingClientRect()
    const spot=box&&toLogical(this.stage,{clientX:box.x+box.width/2,clientY:box.y+box.height/2})
    const shown=spot?lesson+' '+spot.map(Math.round):''
    if(shown===this.learning.shown)return
    this.learning.shown=shown
    this.coach.replaceChildren(...(lesson&&spot?[pawHint(lesson,spot)]:[]))
  }
  private drawLabels() {
    const c=this.cell,index=this.session.index,wealth=index.wealth
    const furnitureLabels=this.apertureMode?[]:index.items.flatMap(item=>{
      if(item.id===this.held?.id)return []
      const [x,y]=[item.pose.x*c,item.pose.y*c]
      const side=item.def.edges.front?.[0]?.[2]
      const mark=side?({N:'↑',E:'→',S:'↓',W:'←'})[turn(side,item.pose.r)]:''
      const faulty=this.pointed&&preferences.drawing.faults&&this.session.results[this.pointed]?.culprits.includes(item.id)&&!this.session.results[this.pointed].pass
      return [
        ...(preferences.drawing.names?[position(el('span','room-label furniture-name',[t(item.def.name)]),x+6,y+3)]:[]),
        ...(side&&preferences.drawing.facing?[position(el('b','room-label facing-mark',[mark]),x+c*.73,y+4)]:[]),
        ...(faulty&&this.pointed?[position(el('small','room-label fault-label',[t('rule.'+this.pointed+'.bad')]),x+5,y-27)]:[]),
      ]
    })
    this.boardLabels.replaceChildren(...planLabels(index,c),...furnitureLabels,
      ...(wealth&&this.fortune?[position(el('span','room-label fortune-label',[t('rule.plt-01.label')]),(wealth[0]+.5)*c,(wealth[1]+.5)*c)]:[]))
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
        btn.dataset.furniture=item.id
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
    const {items,loose={},thrown=[],thrownAt={}}=this.session.save.board
    const waiting=this.level.tray.filter(item=>!items[instanceId(item)]&&!loose[instanceId(item)]&&instanceId(item)!==this.held?.id)
    const cards=waiting.filter(item=>!thrown.includes(instanceId(item)))
    const allNames=waiting.map(instanceId).filter(id=>thrown.includes(id)),names=allNames.filter(id=>!thrownAt[id])
    this.edgeFurniture.replaceChildren(...allNames.flatMap(id=>{
      const exit=thrownAt[id]
      return exit?[this.markEdgeLabel(this.furnitureName(id),exit)]:[]
    }))
    // Pieces put away with a button and old saves without an exit still use the tray.
    const lanes=cards.length>3||names.length>4?2:1,rows=Math.ceil(names.length/lanes),line=Math.min(72,(cards.length?186:338)/Math.max(1,rows)),room=338-rows*line
    // Up to three cards hang in one column as on the mockup; more of them use two, so none is buried.
    const columns=cards.length>3?2:1,perColumn=Math.ceil(cards.length/columns)
    const fit=perColumn>4?.6:perColumn>2?.65:1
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
      const total=heights.reduce((sum,h)=>sum+h,0),gap=members.length>1?Math.min(16,(room-total)/(members.length-1)):0
      let y=Math.max(0,(room-total-gap*(members.length-1))/2)
      members.forEach((i,n)=>{
        const id=instanceId(cards[i]),{def,r,unit}=sizes[i]
        const control=buttonText('',()=>this.pick(id),'tray-card'+(id===this.selected?' selected':''))
        control.dataset.furniture=id
        control.setAttribute('aria-label',t(def.name))
        control.disabled=this.apertureMode
        control.append(this.nameTag(t(def.name)),el('span','photo',[furnitureNode(def,r,unit)]))
        const [left,width,centre]=columns===1?[0,268,204]:column?[126,142,72]:[0,142,72]
        control.style.setProperty('--column',centre+'px')
        this.furnitureDrag(control,id)
        this.tray.append(position(control,left,y,width,heights[n]))
        y+=heights[n]+gap
      })
    }
    names.forEach((id,i)=>{
      const control=this.furnitureName(id),lane=i%lanes
      control.style.setProperty('--line',line+'px')
      this.tray.append(position(control,lane*134,(cards.length?room:room/2)+Math.floor(i/lanes)*line,lanes>1?134:148,line))
    })
    if(this.apertureMode)this.tray.title=t('opening.tray')
    else this.tray.removeAttribute('title')
  }
  private nameTag(name:string) { return el('span','tray-label'+(name.length>3?' long':''),[name]) }
  private furnitureName(id:string) {
    const name=t(this.session.definition(id)!.name),control=buttonText('',()=>this.pick(id),'tray-card thrown')
    control.dataset.furniture=id
    control.setAttribute('aria-label',name)
    control.disabled=this.apertureMode
    control.append(this.nameTag(name))
    this.furnitureDrag(control,id)
    return control
  }
  private markEdgeLabel(control:HTMLButtonElement,exit:DeskExit) {
    control.dataset.edge=exit.edge
    this.labelExits.set(control,exit)
    return control
  }
  private positionEdgeLabels() {
    const occupied:Box[]=[]
    for(const control of this.edgeLabels.querySelectorAll<HTMLButtonElement>('button[data-edge]:not([hidden])')){
      const exit=this.labelExits.get(control)
      if(!exit)continue
      const box=edgeLabelBox(exit,edgeLabelSize.width,edgeLabelSize.height,occupied)
      position(control,box.x,box.y,box.w,box.h)
      occupied.push(box)
    }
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
    const name=this.edgeFurniture.querySelector<HTMLElement>('[data-furniture="'+id+'"]')
    const from:Point=placed?[this.origin[0]+placed.x*c,this.origin[1]+placed.y*c]:lying?[lying.x,lying.y]
      :name?[name.offsetLeft+(name.offsetWidth-w)/2,name.offsetTop+(name.offsetHeight-h)/2]:[204-w/2,570-h/2]
    const node=el('div','held-item',[furnitureNode(def,r,c)])
    const keys=Boolean(document.activeElement?.matches(':focus-visible'))
    this.letGo()
    this.selected=id
    this.held={id,r,shown:r,turned:false,grab:grab??[w/2,h/2],at:at??[from[0]+w/2,from[1]+h/2],node}
    this.hand.replaceChildren(node)
    this.session.emit({type:'pickedUp',id})
    this.carry(this.held.at)
    if(!at){this.say(keys?'level.heldKeys':'level.held',{name:t(def.name)});this.refresh()}
    else {this.drawProperties();this.drawCoach();this.paint()}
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
    const {id,r,node}=this.held,end=toss(box,velocity)
    if(end.gone){
      const exit=deskExit(box,end)
      this.letGo()
      this.root.append(node)
      flyOff(node,box,end,exit.edge)
      this.throwOut(id,exit)
      return
    }
    const rest={...box,x:end.x,y:end.y},pose=this.standing(this.held,def,rest),issue=this.session.index.placement(id,def,pose)
    if(!issue){this.put(id,pose);return}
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
    const {id,r}=this.held,[w,h]=this.size(def,r)
    const pose=this.standing(this.held,def,{x:this.origin[0]+x*this.cell,y:this.origin[1]+y*this.cell,w,h}),issue=this.session.index.placement(id,def,pose)
    if(issue){this.highlights=footprint(def,pose);this.say('placement.'+issue);this.paint();return}
    this.put(id,pose)
  }
  private put(id:string,pose:Pose) {
    this.settle(()=>this.session.place(id,pose),'level.placed')
    const [w,h]=this.size(this.session.definition(id)!,pose.r),c=this.cell
    landing(this.root,{x:this.origin[0]+pose.x*c,y:this.origin[1]+pose.y*c,w,h})
  }
  private select(id:string) {
    if(this.selected===id&&this.toolsOpen&&this.session.definition(id)){this.pick(id);return}
    this.letGo()
    this.selected=id;this.toolsOpen=true
    this.refresh()
  }
  private rotate() {
    if(!this.selected||this.apertureMode)return
    const def=this.session.definition(this.selected)
    if(!def)return
    if(this.held){
      // It may have turned along a wall: go on from what is seen, around the same middle. From here on it stays as the player turns it.
      const {grab:[gx,gy],r,shown}=this.held,[w,h]=this.size(def,r),[across,down]=this.size(def,shown)
      this.held.r=this.held.shown=rotated(shown)
      this.held.turned=true
      this.held.grab=[(h+down)/2-gy,gx+(across-w)/2]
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
    this.letGo()
    this.throwOut(this.selected)
  }
  /** Takes a piece off the desk. Only its name stays, at the edge it went over. */
  private throwOut(id:string,exit?:DeskExit) {
    const def=this.session.definition(id)
    this.session.returnToTray(id,exit)
    this.toolsOpen=false
    if(def)this.say('level.thrown',{name:t(def.name)})
    this.refresh()
    if(!exit&&!calm())this.tray.querySelector('.thrown[data-furniture="'+id+'"]')?.animate([{translate:'-150px 0'},{translate:'8px 0',offset:.7},{translate:'0 0'}],{duration:340,easing:'ease-out'})
  }
  private rewind(redo:boolean) {
    this.letGo()
    this.toolsOpen=false
    if(redo)this.session.redo()
    else this.session.undo()
    this.refresh()
  }
  private drawTips() {
    const checks=tips(this.session.index,rules,this.session.results)
    const count=el('small','',[el('b','',[String(checks.filter(c=>c.status==='good').length)]),' / '+checks.length])
    this.tips.replaceChildren(el('h3','tip-count',[t('level.tips'),count]))
    this.send.classList.toggle('ready',checks.every(check=>check.status==='good')&&!missingPieces(this.session.index).length)
    for(const {rule,status} of checks){
      const label=t('rule.'+rule+'.label')
      const control=buttonText('',()=>this.openNotes(rule),'tip '+status+(rule===this.markedRule?' marked':'')+(this.turned.has(rule)?' fresh':''))
      control.setAttribute('aria-label',label+' '+t('status.'+status))
      control.append(el('span','tip-label pen',[label]),el('strong','stamp '+status,[t(status==='pending'?'status.pendingMark':'status.'+status)]))
      control.onpointerenter=control.onfocus=()=>this.point(rule)
      control.onpointerleave=control.onblur=()=>this.point()
      this.tips.append(control)
    }
    this.turned.clear()
  }
  private showCard() {
    if(!this.card.gone)return
    Object.assign(this.card,{gone:false,x:0,y:0})
    this.properties.style.transform=''
    this.drawProperties()
    this.positionEdgeLabels()
    this.properties.animate([{translate:'0px -40px',opacity:0},{translate:'0px 0px',opacity:1}],{duration:220,easing:'ease-out'})
  }
  /** The letter and details card use the same desk boundaries and throwing speed. */
  private dragPaper(node:HTMLElement,offset:{x:number;y:number},discard:(box:Box,to:{x:number;y:number})=>void) {
    let from:Point=[0,0],start:Point=[0,0]
    const shift=(x:number,y:number)=>{offset.x=x;offset.y=y;node.style.transform='translate('+x+'px,'+y+'px)'}
    const move=(event:PointerEvent)=>{const [x,y]=toLogical(this.stage,event);shift(start[0]+x-from[0],start[1]+y-from[1])}
    pointerDrag(node,{
      start:event=>{
        for(const animation of node.getAnimations())animation.cancel()
        from=toLogical(this.stage,event);start=[offset.x,offset.y]
      },
      move:event=>{node.classList.add('lifted');move(event)},
      end:(event,moved,[vx,vy])=>{
        node.classList.remove('lifted')
        if(!moved)return
        move(event)
        const bounds=node.getBoundingClientRect(),scale=this.stage.getBoundingClientRect().width/WIDTH
        const [x,y]=toLogical(this.stage,{clientX:bounds.left,clientY:bounds.top})
        const box={x,y,w:bounds.width/scale,h:bounds.height/scale}
        const end=toss(box,[vx/scale,vy/scale])
        if(end.gone){discard(box,end);return}
        shift(offset.x+end.x-box.x,offset.y+end.y-box.y)
        slide(node,end.x-box.x,end.y-box.y)
      },
      cancel:()=>{node.classList.remove('lifted');shift(...start)},
    })
  }
  private throwPaper(node:HTMLElement,box:Box,to:{x:number;y:number},edge:DeskExit['edge']) {
    if(calm())return
    const copy=node.cloneNode(true) as HTMLElement
    delete copy.dataset.layoutId
    copy.inert=true
    this.root.append(copy)
    flyOff(copy,box,to,edge)
  }
  private discardCard(box:Box,to:{x:number;y:number}) {
    const exit=deskExit(box,to)
    if(this.apertureMode)this.toggleOpenings()
    this.throwPaper(this.properties,box,to,exit.edge)
    this.card.gone=true
    this.say('property.discarded')
    this.markEdgeLabel(this.cardName,exit)
    this.drawProperties()
    this.positionEdgeLabels()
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
      const r=this.held?.shown??item?.pose.r??this.session.save.board.loose?.[this.selected??'']?.r??0
      const w=def.cells[0].length,h=def.cells.length,[across,down]=r%2?[h,w]:[w,h]
      const edge=def.edges.head?.[0]??def.edges.front?.[0]
      content.push(el('div','property-figure',[furnitureNode(def,r,Math.min(47,230/across,190/down))]),el('h3','marker pen',[t(def.name)]),
        el('dl','property-grid',[
          el('div','',[el('dt','',[t('property.element')]),el('dd','element pen '+def.element,[t('element.'+def.element)])]),
          el('div','',[el('dt','',[t('property.size')]),el('dd','',[t('property.dimensions',{w:across,h:down})])]),
          el('div','',[el('dt','',[t(def.edges.head?'property.head':'property.facing')]),el('dd','',[edge?t('property.toward',{side:t('direction.'+turn(edge[2],r))}):t('ui.none')])]),
        ]),el('p','item-hint',[t(def.hint)]))
    }else content.push(el('p','property-empty',[t('property.select')]))
    this.properties.classList.toggle('gone',this.card.gone)
    this.properties.replaceChildren(el('h2','',[t(this.apertureMode?'opening.mode':'property.title')]),...content)
    this.cardName.hidden=!this.card.gone
    this.cardName.setAttribute('aria-label',t('property.callBack'))
    this.cardName.replaceChildren(this.nameTag(t('property.title')))
  }
  private openNotes(id?:string, tab?:string) {
    playEffect('page')
    if(this.learning)this.learning.read=true
    if(id)this.mark(id)
    const dialog=notebook(this.stage,Object.values(rules),this.level.rules,id,(rule,place)=>this.pin(rule,place),rule=>this.mark(rule),tab)
    dialog.addEventListener('close',()=>{if(this.markedRule&&!this.session.results[this.markedRule]?.pass)this.point(this.markedRule,2600)},{once:true})
  }
  private mark(id?:string) {
    this.markedRule=id
    this.fortune=preferences.drawing.fortune||Boolean(id&&primitives(rules[id].check).some(check=>check.type==='placeAt'))
    this.drawTips();this.drawLabels();this.paint();this.drawCoach()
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
    this.foldLetter()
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
  /** Makes a piece that still waits outside jump, so the eye finds it. */
  private callOut(id:string) {
    const waiting=[this.tray,this.loose].map(place=>place.querySelector<HTMLElement>('[data-furniture="'+id+'"]')).find(Boolean)
    waiting?.focus()
    waiting?.animate([{scale:'1'},{scale:'1.16'},{scale:'.97'},{scale:'1.08'},{scale:'1'}],{duration:900,easing:'ease-in-out'})
  }
  private review() {
    if(this.held){this.say('level.dropBeforeReview');return}
    const before=this.session.save
    const result=this.session.submit()
    if(result.pass)this.actions.solution?.(this.session)
    if(result.pass&&!this.actions.solution){this.complete(before);return}
    if(!result.pass)playEffect('rejected')
    const access=result.connectsRooms&&!result.inaccessible.length
    const checks=tips(this.session.index,rules,this.session.results)
    const marks:Mark[]=[
      ...checks.map(({rule,status}):Mark=>({status,text:status==='good'?t('rule.'+rule+'.good'):badName(rules[rule],this.level.rules.map(id=>rules[id])),open:()=>this.openNotes(rule)})),
      {status:access?'good':'bad',text:t(access?'result.accessYes':'result.accessNo'),open:()=>{
        const {index}=this.session,cut=this.level.rooms.filter(room=>!regionCells(room.cells).some(cell=>index.reachable.has(pointKey(cell))))
        this.highlights=[...result.inaccessible.flatMap(item=>{const points=index.accessPoints(item);return points.length?points:item.cells}),...cut.flatMap(room=>regionCells(room.cells))]
        this.paint()
      }},
      {status:result.missing.length?'bad':'good',text:t(result.missing.length?'result.missing':'result.trayYes',{n:result.missing.length}),open:()=>this.callOut(instanceId(result.missing[0]))},
      ...(result.legal?[]:[{status:'bad' as const,text:t('result.illegal'),open:()=>{}}]),
    ]
    const order=['bad','pending','good'],passed=checks.filter(check=>check.status==='good').length,failing=checks.length-passed
    const row=({status,text,open}:Mark,i:number)=>{
      const words=[el('strong','stamp '+status,[t(status==='pending'?'status.pendingMark':'status.'+status)]),el('span','mark-text',[text])]
      const line=status==='good'?el('p','mark-row good',words):el('button','mark-row '+status,words)
      if(status!=='good')line.onclick=()=>{dialog.close();open()}
      line.style.setProperty('--turn',String(i))
      return line
    }
    const leaves=result.pass?[button('result.stay',()=>dialog.close()),button('editor.backToDrawing',()=>{dialog.close();this.actions.list()},'primary')]:
      [layoutItem('S04.review.edit',button('result.edit',()=>dialog.close(),'primary'))]
    const content=el('div','graded',[
      el('aside','grade',[
        pokeable(el('p','grade-score',[el('b','',[String(passed)]),' / '+checks.length,el('small','',[t('result.tips')])])),
        el('h3','',[result.pass?t('result.pass'):failing?t('result.fail',{n:failing}):t('result.almost')]),
        el('p','grade-remark',[t(result.pass?'result.approved':passed>failing?'result.remarkClose':passed?'result.remarkSome':'result.remarkMany')]),
      ]),
      layoutItem('S04.review.checks',el('div','marks',marks.sort((a,b)=>order.indexOf(a.status)-order.indexOf(b.status)).map(row))),
      el('footer','dialog-actions',[...(result.pass?[]:[el('small','grade-hint',[t('result.hint')])]),...leaves]),
    ])
    const dialog=modal(this.stage,'result.title',content,'result')
  }
  /** Opens one of the level's own windows from outside: for the layout editor, on the way back from it, and for the slides of the cheats. */
  openState(state: 'letter'|'openings'|'review'|'notes'|'notePage'|'pause'|'display'|'moveMemo', detail?:string, tab?:string) {
    if (state==='letter') this.openLetter()
    else if (state==='openings') this.toggleOpenings()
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
    const { next, graduate, completePreview, community } = this.actions
    const again=completePreview?.again??(community?[community.id,this.level.id].some(id=>progress.visited.includes(id)):saved.cleared)
    const art=(id:string,name=id)=>{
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
    const number=this.level.id.match(/^home-(\d+)$/)?.[1]
    const caption=number&&!community?t('result.levelCaption',{category:t('category.home'),n:String(Number(number)).padStart(2,'0'),name:levelName}):levelName
    // The master's levels pay in charms, other players' levels in coins.
    const prize=community?'coins':'charm'
    const {from,to,unsaved}:Gain&{unsaved?:boolean}=community?completePreview?{from:360,to:460}:community.unpaid?{from:progress.coins,to:progress.coins}:earnCoins(community.id,this.level.id):charmGain(levels,progress.levels,this.level.id,again)
    const picture=art('prize',prize)
    picture.setAttribute('role','img')
    picture.setAttribute('aria-label',t('result.'+prize))
    const content=el('div','complete-content '+(again?'again':'first'),[
      art('paper'),art('confetti'),art('catTop','cat-top'),art('dog'),art('catRight','cat-right'),
      layoutItem('result.level',el('p','complete-level',[caption])),
      layoutItem('result.title',el('h2','complete-title',[t(graduate?'result.graduated':'result.complete')])),
      art('stamp'),
      layoutItem('result.reward',el('p','complete-reward',[t(community?.unpaid?'result.practice':again?'result.rewardAgain':graduate?'result.allDone':'result.rewardFirst')])),
      picture,
      layoutItem('result.gain',el('p','complete-gain '+prize+(from===to?' already':''),[unsaved?t('level.saveError'):community?.unpaid?t(community.unpaid):from===to?t('result.already'):t('result.gain',{n:to-from,prize:t('result.'+prize)})])),
      layoutItem('result.held',el('p','complete-held',[t(from===to?'result.heldSame':'result.held',{from,to})])),
      layoutItem('result.actions',el('footer','complete-actions',[
        control('mainMenu',community?'result.list':'pause.titleReturn',()=>{
          if(community){dialog.close();this.actions.list()}
          else confirmation(this.stage,'title',()=>{dialog.close();this.actions.title()})
        },Boolean(community)),
        control('restart','pause.reset',()=>confirmation(this.stage,'reset',()=>{dialog.close();this.session.reset();this.toolsOpen=false;this.cancel()})),
        ...(next?[control('next','result.next',()=>{dialog.close();next()},true)]:[]),
        ...(graduate?[control('graduate','menu.community',()=>{dialog.close();graduate()},true)]:[]),
      ])),
    ])
    const dialog=modal(this.stage,'result.complete',content,'commission-complete')
    for(const pet of content.querySelectorAll<HTMLElement>('.complete-catTop,.complete-dog,.complete-catRight'))pokeable(pet)
    if(graduate)confetti(dialog)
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
  /** What the rules say to the last move: one chime for the good, one dull note for the bad. */
  private answer() {
    const turned=[...this.turned],results=this.session.results,good=turned.filter(id=>results[id]?.pass)
    if(good.some(id=>id in effects.rules)){playEffect('fortune');windfall(this.root)}
    else if(good.length)playEffect('good',Object.values(results).filter(result=>result.pass).length-1)
    if(good.length<turned.length)playEffect('bad')
  }
}
