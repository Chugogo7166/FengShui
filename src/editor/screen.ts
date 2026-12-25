import './editor.css'
import { planLabels } from '../board/labels'
import { BoardPainter } from '../board/paint'
import { levelPicture, roomTints } from '../board/picture'
import { arrows, pointerDrag } from '../board/pointer'
import { furnitureNode } from '../board/sprites'
import { CELL, toLogical } from '../board/stage'
import { furniture, levels, rules } from '../data/loader'
import { flip, plans, shell, type PlanId } from '../data/plans'
import { maxRules, type Furniture, type Level, type Opening, type Point, type Pose } from '../data/schemas'
import { verifyLevel } from '../data/validation'
import { BoardIndex, initialBoard, instanceId, type Aperture } from '../engine/board'
import { evaluate, idle, tips, type Tip } from '../engine/checks'
import { addOpening, addPiece, blankLevel, changeOpening, changePiece, chores, cropped, drawingGrid, nearestSpot, openingSpots, paintRoom, recheck, removeOpening,
  removePiece, roomKinds, spotToward, spread, suggestions, tidy, useShell, type Chore, type Openable, type RoomKind } from '../engine/edit'
import { edgeLine, openingEdges, rect, regionCells, turn } from '../engine/geometry'
import { t } from '../i18n'
import { steam } from '../platform/steam'
import { layoutItem, layoutSurface } from '../layout/runtime'
import { button, buttonText, el, glyph, icon, position } from '../screens/dom'
import { LevelScreen } from '../screens/level'
import { howto, settings } from '../screens/menu'
import { noteCard, notebook } from '../screens/notebook'
import { confirmation, modal, type Route, type Screen } from '../screens/router'
import { pokeable } from '../screens/toys'
import type { Session } from '../state/session'
import { clip, limits } from './code'
import { caughtUp, storeDraft, type Draft } from './drafts'
import { shelfNames, shelves, type Shelf } from './shelves'
import { publishDialog } from './publish'

export interface CommunityNavigation { stage: HTMLElement; go(route: Route): void; quit(): void; preview?: boolean }
export const steps = ['rooms','openings','furniture','rules','publish'] as const
export type Step = typeof steps[number]
type Tool = Openable | 'beam'
type Brush = { from: Point; to: Point }
type Chosen = { kind: 'opening'; id: string } | { kind: 'beam'; at: number } | { kind: 'piece'; id: string }

let active: { draft?: Draft; step?: Step } = {}
/** Opens this draft the next time the editor is shown; without one it starts a new level. */
export function setDraft(draft: Draft | undefined, step?: Step) { active = { draft, step } }
export function newDraft(): Draft {
  const id = 'draft-' + crypto.randomUUID(), title = t('editor.untitled')
  return { id, title, author: '', description: '', level: useShell(blankLevel(id,title),shell(plans.suite,[]),furniture), updated: Date.now() }
}
export function editorBatch(stage: HTMLElement) {
  modal(stage,'editor.batch',el('div','review-scroll',Object.values(levels).map(level => el('p','',[
    t(level.title),' · ',t(verifyLevel(level,furniture,rules).length ? 'editor.batchFail' : 'editor.batchPass'),' · ',level.rules.map(id => t('rule.' + id + '.label')).join('、')]))))
}
/** Which step a chore belongs to. */
const choreStep: Record<Chore,Step> = { rooms: 'rooms', connected: 'openings', furniture: 'furniture', rules: 'rules', fault: 'rules', solved: 'publish' }
const origin: Point = [Math.round(960 - drawingGrid.cols * CELL / 2),Math.round(558 - drawingGrid.rows * CELL / 2)]
const quarter = (r: Pose['r']) => (r + 1) % 4 as Pose['r']
const brushRect = ({ from, to }: Brush, thin: boolean): [number,number,number,number] => {
  const [w,h] = [Math.abs(to[0] - from[0]) + 1,Math.abs(to[1] - from[1]) + 1]
  if (thin) return w >= h ? [Math.min(from[0],to[0]),from[1],w,1] : [from[0],Math.min(from[1],to[1]),1,h]
  return [Math.min(from[0],to[0]),Math.min(from[1],to[1]),w,h]
}

/** Stops the writing at its limit, but never while a character is still being composed. */
function limited(node: HTMLInputElement | HTMLTextAreaElement, most: number) {
  const cut = (event: Event) => {
    if (event instanceof InputEvent && event.isComposing) return
    const text = clip(node.value,most)
    if (text !== node.value) node.value = text
  }
  for (const type of ['input','compositionend','change']) node.addEventListener(type,cut)
}
/** The level maker's desk: the same drawing table as a level, with the tools to draw one. */
export class EditorScreen implements Screen {
  private root = layoutSurface('S14',el('main','level-screen editor-screen'))
  private surface = position(el('div','board-surface'),...origin,drawingGrid.cols * CELL,drawingGrid.rows * CELL)
  private labels = position(el('div','board-labels'),...origin,drawingGrid.cols * CELL,drawingGrid.rows * CELL)
  private controls = position(el('div','board-controls editor-controls'),...origin,drawingGrid.cols * CELL,drawingGrid.rows * CELL)
  private strip = layoutItem('S14.steps',el('nav','tips editor-steps'))
  private toolbox = layoutItem('S14.toolbox',el('aside','toolbox'))
  private card = layoutItem('S14.card',el('aside','properties editor-card'))
  private tools = layoutItem('S14.tools',el('div','top-tools'))
  private frame = position(el('footer','drawing-title'),425,908,1068,90)
  private send = layoutItem('S14.send',buttonText('',() => this.finish(),'send'))
  private hand = el('div','hand')
  private status = el('div','level-status')
  private painter = new BoardPainter(this.surface,CELL,() => {})
  private past: Level[] = []
  private future: Level[] = []
  private level: Level
  private index: BoardIndex
  private told: Tip[] = []
  private step: Step
  private room: RoomKind | 'outside' = 'living'
  private tool?: Tool
  private brush?: Brush
  private hover?: Opening
  private chosen?: Chosen
  private shelf: Shelf = 'living'
  private ruleRoom: string = 'living'
  private rule?: string
  private template?: { id: PlanId; turn: number }
  private held?: { def: Furniture; id?: string; r: Pose['r']; at: Point; node: HTMLElement }
  private game?: LevelScreen
  private toast?: number
  ready?: Promise<unknown>

  constructor(private nav: CommunityNavigation, private draft: Draft, step: Step = 'rooms') {
    this.step = step
    this.level = spread(draft.level)
    this.index = this.measure()
  }
  private measure() {
    const index = new BoardIndex(this.level,initialBoard(this.level),furniture)
    this.told = tips(index,rules,evaluate(index,rules))
    return index
  }
  render() {
    const sheet = position(el('div','sheet-grid'),302,134,1298,868)
    sheet.style.backgroundSize = CELL + 'px ' + CELL + 'px'
    sheet.style.backgroundPosition = (origin[0] - 302) % CELL + 'px ' + (origin[1] - 134) % CELL + 'px'
    if (import.meta.env.DEV) this.root.dataset.layoutDraft = this.draft.id
    this.status.setAttribute('role','status')
    const cover = layoutItem('S14.notebook',button('notebook.title',() => this.openNotes(),'notebook-cover'))
    cover.setAttribute('aria-label',t('notebook.title'))
    cover.replaceChildren(el('span','',[t('notebook.cover')]))
    this.root.append(sheet,this.surface,this.labels,this.controls,this.frame,this.strip,this.tools,this.card,cover,this.send,this.toolbox,this.hand,this.status)
    this.drawOnSheet()
    this.root.addEventListener('contextmenu',event => { event.preventDefault(); this.rotate() })
    this.root.addEventListener('wheel',event => { if (this.held) { event.preventDefault(); this.rotate() } },{ passive: false })
    document.addEventListener('keydown',this.keyboard)
    this.refresh()
    this.ready = Promise.resolve().then(() => this.root.isConnected ? this.painter.start() : undefined).catch(() => this.say('level.renderer'))
    return this.root
  }
  dispose() {
    document.removeEventListener('keydown',this.keyboard)
    window.clearTimeout(this.toast)
    this.painter.dispose()
    this.game?.dispose()
  }
  private keyboard = (event: KeyboardEvent) => {
    if (this.game || this.nav.stage.querySelector('dialog[open]') || event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return
    const key = event.key.toLowerCase(), command = event.ctrlKey || event.metaKey
    if (key === 'z' && command) { event.preventDefault(); this.rewind(event.shiftKey) }
    else if (key === 'y' && command) { event.preventDefault(); this.rewind(true) }
    else if (key === 'r') this.rotate()
    else if (key === 'delete' || key === 'backspace') { event.preventDefault(); this.remove() }
    else if (/^[1-5]$/.test(key)) this.go(steps[Number(key) - 1])
    else if (key === 'h') this.openNotes()
    else if (this.chosen && event.key in arrows) { event.preventDefault(); this.shove(arrows[event.key]) }
    else if (key === 'escape') {
      if (this.tool || this.chosen) { this.tool = undefined; this.chosen = undefined; this.hover = undefined; this.refresh() }
      else this.menu()
    }
  }
  private say(key: string, params?: Record<string,string | number>) {
    window.clearTimeout(this.toast)
    this.status.textContent = t(key,params)
    this.toast = window.setTimeout(() => { this.status.textContent = '' },3200)
  }
  /** Says what a change did, unless the change itself had something to say. */
  private report(key: string, params?: Record<string,string | number>) { if (!this.status.textContent) this.say(key,params) }
  /** Every change goes through here: it can be undone, it is saved, and a broken answer is dropped. */
  private commit(next: Level) {
    if (JSON.stringify(next) === JSON.stringify(this.level)) { this.refresh(); return }
    const solved = Boolean(this.level.solution)
    this.past = [...this.past.slice(-59),this.level]
    this.status.replaceChildren()
    this.future = []
    this.adopt(recheck(next,furniture,rules))
    if (solved && !this.level.solution) this.say('editor.answerGone')
  }
  private adopt(level: Level) {
    this.level = level
    this.index = this.measure()
    this.save()
    this.refresh()
  }
  private save() {
    this.draft = caughtUp({ ...this.draft, level: cropped(this.level), updated: Date.now() })
    if (!this.nav.preview && !storeDraft(this.draft)) this.say('editor.saveFailed')
  }
  private describe(change: Partial<Pick<Draft,'title' | 'author' | 'description'>>) {
    this.draft = { ...this.draft, ...change }
    if (change.title !== undefined) this.level = { ...this.level, title: change.title || t('editor.untitled') }
    this.save()
    this.drawFrame()
  }
  private rewind(redo: boolean) {
    const from = redo ? this.future : this.past, to = redo ? this.past : this.future, level = from.pop()
    if (!level) return
    to.push(this.level)
    this.chosen = undefined
    this.adopt(level)
  }
  private go(step: Step) {
    this.step = step
    this.tool = undefined
    this.chosen = undefined
    this.hover = undefined
    this.rule = undefined
    this.refresh()
  }
  private refresh() {
    this.drawStrip()
    this.drawTools()
    this.drawFrame()
    this.keepScroll(this.toolbox,this.toolboxContent())
    this.keepScroll(this.card,this.cardContent())
    this.drawControls()
    this.labels.replaceChildren(...(this.level.rooms.length ? planLabels(this.index,CELL) : [this.sheetHint()]))
    this.root.dataset.step = this.step
    const missing = this.missing
    this.send.replaceChildren(el('span','',[t(this.canPublish ? 'editor.publish' : 'editor.test')]),
      el('small','',[this.canPublish ? t(steam ? 'editor.publishCaption' : 'editor.codeCaption') : missing ? t('editor.needs',{ what: t('editor.chore.' + missing) }) : t('editor.testCaption')]))
    this.send.classList.toggle('waiting',Boolean(missing))
    this.paint()
  }
  private keepScroll(host: HTMLElement, content: Node[]) {
    const old = host.querySelector('.editor-scroll'), top = old?.scrollTop ?? 0, name = old?.getAttribute('data-list')
    host.replaceChildren(...content)
    const next = host.querySelector('.editor-scroll')
    if (next && next.getAttribute('data-list') === name) next.scrollTop = top
  }
  private sheetHint() {
    return position(el('p','sheet-hint',[t('editor.emptySheet')]),0,250,drawingGrid.cols * CELL)
  }
  private paint() {
    const piece = this.chosen?.kind === 'piece' ? this.chosen.id : undefined
    const preview = this.held && this.pose(this.held)
    this.painter.draw(this.index,{
      tint: this.step === 'rooms', selected: piece, highlights: this.step === 'rules' && this.rule ? evaluate(this.index,rules)[this.rule]?.cells ?? [] : [],
      apertureMode: this.step === 'openings', dragging: Boolean(this.held?.id && this.held.id === piece),
      openings: this.tool && this.tool !== 'beam' ? this.spots().map(spot => this.asAperture(spot)) : [],
      opening: this.hover && this.asAperture(this.hover),
      preview: this.held && preview ? { def: this.held.def, pose: preview, valid: !this.index.placement(this.held.id ?? '',this.held.def,preview) } : undefined,
    })
  }

  private drawStrip() {
    const done = this.stepsDone(), count = steps.filter(step => done[step]).length
    this.strip.replaceChildren(el('h3','tip-count',[t('editor.title'),el('small','',[el('b','',[String(count)]),' / ' + steps.length])]),
      ...steps.map((step,i) => {
        const status = done[step] ? 'good' : 'pending'
        const control = buttonText('',() => this.go(step),'tip ' + status + (step === this.step ? ' marked' : ''))
        control.setAttribute('aria-label',t('editor.step.' + step) + ' ' + t(done[step] ? 'editor.done' : 'editor.todo'))
        if (step === this.step) control.setAttribute('aria-current','step')
        control.append(el('span','tip-label pen',[(i + 1) + ' ' + t('editor.step.' + step)]),el('strong','stamp ' + status,[done[step] ? glyph('check') : t('editor.todo')]))
        return control
      }))
  }
  private stepsDone(): Record<Step,boolean> {
    const state = chores(this.level,furniture,rules)
    return { rooms: state.rooms, openings: state.connected, furniture: state.furniture, rules: state.rules && state.fault, publish: state.solved }
  }
  private get canPublish() { return this.step === 'publish' && Object.values(chores(this.level,furniture,rules)).every(Boolean) }
  /** The first thing a trial run still needs. */
  private get missing() {
    const state = chores(this.level,furniture,rules)
    return (Object.keys(state) as Chore[]).find(chore => !state[chore] && chore !== 'solved' && chore !== 'fault')
  }
  private drawTools() {
    const undo = icon('','level.undo',() => this.rewind(false)), redo = icon('','level.redo',() => this.rewind(true)), menu = icon('','editor.menu',() => this.menu())
    undo.classList.add('undo-art'); redo.classList.add('undo-art','redo-art'); menu.classList.add('settings-art')
    undo.disabled = !this.past.length
    this.tools.replaceChildren(...(this.future.length ? [redo] : []),undo,menu)
  }
  private drawFrame() {
    const name = el('input','title-input')
    name.value = this.draft.title === t('editor.untitled') ? '' : this.draft.title
    name.placeholder = t('editor.untitled'); limited(name,limits.title)
    name.setAttribute('aria-label',t('editor.levelName'))
    name.onchange = () => { this.describe({ title: name.value.trim() || t('editor.untitled') }); this.keepScroll(this.card,this.cardContent()) }
    const { cols, rows } = cropped(this.level).grid
    this.frame.replaceChildren(el('span','number',[t('editor.badge')]),el('span','name',[name]),el('span','sheet-label',[t('editor.size')]),
      el('span','floor',[t('editor.autosaved')]),el('span','scale',[t('editor.stepHint.' + this.step)]),el('span','sheet-no',[this.level.rooms.length ? cols + ' × ' + rows : '—']),
      el('span','compass',[el('small','',[t('level.north')]),pokeable(el('i'),'spin')]))
  }

  private toolboxContent(): Node[] {
    const head = (key: string, ...more: Node[]) => el('header','toolbox-head',[el('h2','',[t(key)]),...more])
    if (this.step === 'rooms') return [head('editor.rooms'),el('div','paint-pots',[...roomKinds,'outside' as const].map(kind => {
      const count = kind === 'outside' ? 0 : this.level.rooms.filter(room => room.id === kind).reduce((sum,room) => sum + regionCells(room.cells).length,0)
      const pot = buttonText('',() => { this.room = kind; this.refresh() },'paint-pot' + (kind === this.room ? ' chosen' : ''))
      pot.style.setProperty('--paint',kind === 'outside' ? '#fffaf0' : roomTints[kind])
      pot.setAttribute('aria-pressed',String(kind === this.room))
      pot.append(el('i'),el('span','',[t(kind === 'outside' ? 'editor.eraser' : 'room.' + kind)]),el('small','',[count ? t('level.cells',{ n: count }) : '']))
      return pot
    })),el('p','toolbox-tip',[t('editor.roomsTip')])]
    if (this.step === 'openings') return [head('editor.openings'),el('div','opening-tools',(['entry','door','window','beam'] as const).map(tool => {
      const control = buttonText('',() => { this.tool = this.tool === tool ? undefined : tool; this.chosen = undefined; this.hover = undefined; this.refresh() },'opening-tool ' + tool + (tool === this.tool ? ' chosen' : ''))
      control.setAttribute('aria-pressed',String(tool === this.tool))
      control.append(el('i'),el('span','',[t(tool === 'beam' ? 'level.beam' : 'opening.' + tool)]))
      return control
    })),el('p','toolbox-tip',[t(this.tool === 'beam' ? 'editor.beamTip' : this.tool ? 'editor.placeTip' : 'editor.openingsTip')])]
    if (this.step === 'furniture') return [head('editor.furniture'),
      el('nav','shelf-tabs',shelfNames.map(shelf => {
        const tab = buttonText(t(shelf === 'decor' ? 'editor.decor' : 'room.' + shelf),() => { this.shelf = shelf; this.refresh() },shelf === this.shelf ? 'active' : '')
        tab.style.setProperty('--paint',roomTints[shelf] ?? '#fff3cf')
        return tab
      })),this.scroll('shelf-' + this.shelf,'shelf-list',shelves[this.shelf].map(name => this.shelfItem(name))),this.desk()]
    if (this.step === 'rules') {
      const order = Object.values(rules).filter(rule => rule.room === this.ruleRoom).sort((a,b) => a.order - b.order)
      const status = this.judge(order.map(rule => rule.id))
      const rank = (id: string) => this.level.rules.includes(id) ? 0 : ['bad','good','pending','idle'].indexOf(status[id]) + 1
      return [head('editor.rules',el('b','rule-count',[this.level.rules.length + ' / ' + maxRules])),
        el('nav','shelf-tabs',roomKinds.map(room => {
          const tab = buttonText(t('room.' + room),() => { this.ruleRoom = room; this.refresh() },room === this.ruleRoom ? 'active' : '')
          tab.style.setProperty('--paint',roomTints[room])
          return tab
        })),
        this.scroll('rules-' + this.ruleRoom,'rule-list',[...order].sort((a,b) => rank(a.id) - rank(b.id)).map(rule => {
          const on = this.level.rules.includes(rule.id)
          const row = buttonText('',() => this.toggleRule(rule.id),'rule-row' + (on ? ' chosen' : '') + (status[rule.id] === 'idle' ? ' idle' : ''))
          row.setAttribute('aria-pressed',String(on))
          row.onpointerenter = () => this.showRule(rule.id)
          row.onfocus = () => this.showRule(rule.id)
          row.append(el('i','rule-box',on ? [glyph('check')] : []),el('span','',[t('rule.' + rule.id + '.bad')]),
            el('strong','stamp ' + (status[rule.id] === 'idle' ? 'pending' : status[rule.id]),[t(status[rule.id] === 'idle' ? 'editor.unused' : status[rule.id] === 'pending' ? 'status.pendingMark' : 'status.' + status[rule.id])]))
          return row
        })),
        button('editor.suggest',() => this.suggest(),'editor-wide')]
    }
    const state = chores(this.level,furniture,rules)
    return [head('editor.checklist'),el('ul','chore-list',(Object.keys(state) as Chore[]).map(chore => {
      const row = buttonText('',() => {
        if (chore === 'solved') { this.test(); return }
        this.go(choreStep[chore])
        if (chore === 'fault' && !state.fault) this.say('editor.faultHint')
      },state[chore] ? 'done' : '')
      row.append(el('i','rule-box',state[chore] ? [glyph('check')] : []),el('span','',[t('editor.chore.' + chore)]))
      return el('li','',[row])
    })),...(import.meta.env.DEV ? [this.workshopBench()] : [])]
  }
  private scroll(list: string, className: string, content: Node[]) {
    const node = el('div','editor-scroll ' + className,content)
    node.dataset.list = list
    // The last row fades while more lies below it.
    node.onscroll = () => node.classList.toggle('more',node.scrollTop + node.clientHeight < node.scrollHeight - 8)
    queueMicrotask(() => node.onscroll?.(new Event('scroll')))
    return node
  }
  /** Tools for making the game's own levels; only in the development build. */
  private workshopBench() {
    const id = el('input'), row = (...content: Node[]) => el('div','bench-row',content)
    id.value = /^home-\d{3}$/.test(this.level.id) ? this.level.id : 'home-101'
    id.setAttribute('aria-label',t('editor.levelId'))
    const send = async () => {
      const level = { ...cropped(this.level), id: id.value }
      const problems = /^[a-z]+-\d{3}$/.test(level.id) ? verifyLevel(level,furniture,rules) : ['id']
      if (problems.length) { this.say('editor.invalid'); console.error(problems); return }
      const response = await fetch('/__levels',{ method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(level) })
      this.say(response.ok ? 'editor.stored' : 'editor.saveFailed')
    }
    return el('section','bench',[el('h3','',[t('editor.bench')]),row(id,button('editor.loadLevel',() => {
      const level = levels[id.value]
      if (!level) { this.say('editor.noLevel'); return }
      this.describe({ title: t(level.title) })
      this.commit({ ...spread(level), title: t(level.title), ...(level.brief ? { brief: { client: t(level.brief.client), text: t(level.brief.text) } } : {}) })
    }),button('editor.storeLevel',() => void send())),button('editor.batch',() => editorBatch(this.nav.stage),'editor-wide')])
  }

  private cardContent(): Node[] {
    const chosen = this.chosen, head = (key: string) => el('h2','',[t(key)])
    if (this.step === 'rooms') return [head('editor.templates'),this.scroll('templates','template-list',(Object.keys(plans) as PlanId[]).map(id => {
      const turned = this.template?.id === id ? this.template.turn : 0
      const control = buttonText('',() => this.useTemplate(id),'template' + (this.template?.id === id ? ' chosen' : ''))
      control.setAttribute('aria-label',t('editor.template',{ n: Object.keys(plans).indexOf(id) + 1 }))
      control.append(levelPicture(this.fromTemplate(id,turned),{ width: 236, height: 168, tint: true, pad: 10 }).canvas)
      return control
    })),el('p','card-tip',[t('editor.templatesTip')])]
    if (this.step === 'openings') return [head('editor.openings'),...(chosen?.kind === 'opening' ? this.openingCard(chosen.id) : chosen?.kind === 'beam' ? [
      el('h3','marker pen opening-name',[t('level.beam')]),el('p','',[t('editor.beamAbout')]),this.movePad(),button('editor.remove',() => this.remove(),'danger')]
      : [el('p','property-empty',[t('editor.pickOpening')])])]
    if (this.step === 'furniture') return [head('property.title'),...(chosen?.kind === 'piece' ? this.pieceCard(chosen.id) : [el('p','property-empty',[t('editor.pickPiece')])])]
    if (this.step === 'rules') {
      const rule = this.rule ? rules[this.rule] : undefined
      return [head('editor.rules'),...(rule ? [el('div','rule-note',[noteCard(rule)])] : [el('p','property-empty',[t('editor.pickRule')])])]
    }
    return [head('editor.letter'),this.scroll('letter','letter-form',[
      this.field('editor.levelName',this.draft.title === t('editor.untitled') ? '' : this.draft.title,limits.title,title => this.describe({ title: title || t('editor.untitled') })),
      this.field('editor.client',this.written('client'),limits.client,client => this.letter({ client })),
      this.field('editor.brief',this.written('text').replace('|','\n'),limits.brief,text => this.letter({ text: text.trim().replace(/\n+/,'|').replace(/\n+/g,' ') }),true),
      this.field('community.author',this.draft.author,limits.author,author => this.describe({ author })),
      this.field('community.description',this.draft.description,limits.description,description => this.describe({ description }),true),
    ])]
  }
  private field(key: string, value: string, most: number, change: (value: string) => void, tall = false) {
    const node = el(tall ? 'textarea' : 'input')
    node.value = value; limited(node,most)
    node.setAttribute('aria-label',t(key)); node.placeholder = t(key + 'Hint')
    node.onchange = () => change(node.value.trim())
    return el('label','letter-field',[el('span','',[t(key)]),node])
  }
  private written(part: 'client' | 'text') {
    const words = this.level.brief?.[part] ?? ''
    return words === 'editor.someone' || words === 'editor.briefHint' ? '' : words
  }
  /** Writes to the letter without redrawing the form the player is typing in. */
  private letter(change: Partial<NonNullable<Level['brief']>>) {
    const { client, text } = { client: this.written('client'), text: this.written('text'), ...change }, { brief: _, ...level } = this.level
    // What is left empty keeps its key, so every player reads it in their own language.
    this.level = client || text ? { ...level, brief: { client: client || 'editor.someone', text: text || 'editor.briefHint' } } : level
    this.save()
  }
  private openingCard(id: string): Node[] {
    const value = this.index.apertures.find(opening => opening.id === id)
    if (!value) return []
    const { kind } = value, set = (change: Parameters<typeof changeOpening>[3]) => this.commit(changeOpening(this.level,kind,id,change,furniture))
    const wide = (len: number) => {
      const spot = len > 0 && len <= 4 ? nearestSpot(openingSpots(this.level,kind,len,furniture,id).filter(spot => spot.side === value.side),[value.x + len / 2,value.y + len / 2],2) : undefined
      const control = buttonText(len > value.len ? '＋' : '－',() => { if (spot) set(spot) })
      control.setAttribute('aria-label',t(len > value.len ? 'editor.wider' : 'editor.narrower'))
      control.disabled = !spot
      return control
    }
    const choice = (key: string, run: () => void, on = false) => { const node = button(key,run,on ? 'active' : ''); node.setAttribute('aria-pressed',String(on)); return node }
    return [el('h3','marker pen opening-name',[t('opening.' + kind)]),
      el('div','stepper',[wide(value.len - 1),el('b','',[t('level.cells',{ n: value.len })]),wide(value.len + 1)]),
      el('div','card-choices',[
        ...(kind === 'window' ? [] : [choice('editor.hinge',() => set({ hinge: value.hinge === 'start' ? 'end' : 'start' }))]),
        ...(kind === 'door' ? [choice('editor.swing',() => set({ swing: value.swing === 'out' ? 'in' : 'out' }))] : []),
        ...(kind === 'entry' ? [] : [choice('editor.movable',() => set({ movable: !value.movable }),value.movable),button('editor.remove',() => this.remove(),'danger')]),
      ]),this.movePad(),el('p','card-tip',[t(kind === 'entry' ? 'editor.entryAbout' : value.movable ? 'editor.movableAbout' : 'editor.fixedAbout')])]
  }
  private pieceCard(id: string): Node[] {
    const item = this.level.tray.find(item => instanceId(item) === id), pinned = this.level.fixed.find(item => item.furniture === id)
    const def = furniture[item?.furniture ?? pinned?.furniture ?? '']
    if (!def) return []
    const pose = item?.start ?? pinned, r = pose?.r ?? 0, w = def.cells[0].length, h = def.cells.length, [across,down] = r % 2 ? [h,w] : [w,h]
    const edge = def.edges.head?.[0] ?? def.edges.front?.[0]
    const choice = (key: string, run: () => void, on = false) => { const node = button(key,run,on ? 'active' : ''); node.setAttribute('aria-pressed',String(on)); return node }
    const groups = [undefined,'a','b'], group = groups.indexOf(item?.choice)
    return [el('div','property-figure',[furnitureNode(def,r,Math.min(40,200 / across,116 / down))]),el('h3','marker pen',[t(def.name)]),
      el('p','piece-facts',[t('element.' + def.element),' · ',t('property.dimensions',{ w: across, h: down }),...(edge ? [' · ',t('property.toward',{ side: t('direction.' + turn(edge[2],r)) })] : [])]),
      el('div','card-choices',[
        ...(pose ? [choice('level.rotate',() => this.rotate())] : []),
        ...(item ? [choice(item.start ? 'editor.toDesk' : 'editor.toPlan',() => item.start ? this.commit(changePiece(this.level,id,{ start: undefined })) : this.placeSomewhere(def,id))] : []),
        ...(pose && !(item && item.instance) ? [choice('editor.fixed',() => this.pin(id),Boolean(pinned))] : []),
        ...(item ? [choice('editor.optional',() => this.commit(changePiece(this.level,id,{ optional: !item.optional })),Boolean(item.optional)),
          buttonText(t('editor.choice',{ group: t('editor.group.' + (group < 1 ? 'none' : groups[group])) }),() => this.commit(changePiece(this.level,id,{ choice: groups[(group + 1) % 3] })),group > 0 ? 'active' : '')] : []),
        button('editor.remove',() => this.remove(),'danger'),
      ]),...(pose ? [this.movePad()] : [])]
  }

  private drawControls() {
    const c = CELL
    this.controls.replaceChildren()
    if (this.step === 'rooms' || this.step === 'openings' && this.tool) for (const [x,y] of rect(0,0,drawingGrid.cols,drawingGrid.rows)) {
      const cell = buttonText('',() => {},'grid-target')
      cell.setAttribute('aria-label',t('level.placeAt',{ x: x + 1, y: y + 1 }))
      // The pointer draws through drawOnSheet; this is for keys and screen readers.
      cell.onclick = event => { if (!event.detail) this.stroke({ from: [x,y], to: [x,y] },[x + .5,y + .5]) }
      this.controls.append(position(cell,x * c,y * c,c,c))
    }
    if (this.step === 'openings' && !this.tool) {
      for (const [at,beam] of this.level.beams.entries()) {
        const node = button('level.beam',() => { this.chosen = { kind: 'beam', at }; this.refresh() },'opening-target beam-target' + (this.chosen?.kind === 'beam' && this.chosen.at === at ? ' chosen' : ''))
        node.setAttribute('aria-label',t('level.beam')); node.textContent = ''
        this.controls.append(position(node,beam.x * c,beam.y * c,beam.w * c,beam.h * c))
      }
      for (const value of this.index.apertures) this.controls.append(this.openingTarget(value))
    }
    if (this.step === 'furniture') for (const item of this.index.items) for (const [i,[x,y]] of item.cells.entries()) {
      const node = buttonText('',() => { this.chosen = { kind: 'piece', id: item.id }; this.refresh() },'furniture-target')
      node.setAttribute('aria-label',t(item.def.name)); node.title = t(item.def.name); node.tabIndex = i ? -1 : 0
      this.pieceDrag(node,item.def,item.id)
      this.controls.append(position(node,x * c,y * c,c,c))
    }
    if (this.brush) {
      const [x,y,w,h] = brushRect(this.brush,this.step === 'openings'), wash = position(el('div','brush-wash' + (this.step === 'openings' ? ' beam' : this.room === 'outside' ? ' eraser' : '')),x * c,y * c,w * c,h * c)
      if (this.step === 'rooms' && this.room !== 'outside') wash.style.setProperty('--paint',roomTints[this.room])
      wash.append(el('b','',[w + ' × ' + h]))
      this.controls.append(wash)
    }
  }
  private openingTarget(value: Aperture) {
    const c = CELL, edges = openingEdges(value), [x,y] = edgeLine(edges[0],c), [,,x2,y2] = edgeLine(edges[edges.length - 1],c), pad = 17
    const chosen = this.chosen?.kind === 'opening' && this.chosen.id === value.id
    const node = button('opening.' + value.kind,() => { this.chosen = { kind: 'opening', id: value.id }; this.refresh() },'opening-target' + (chosen ? ' chosen' : ''))
    node.setAttribute('aria-label',t('opening.' + value.kind)); node.title = t('opening.' + value.kind); node.textContent = ''
    const spots = openingSpots(this.level,value.kind,value.len,furniture,value.id), near = (event: PointerEvent) => nearestSpot(spots,this.at(event),1.6)
    pointerDrag(node,{
      start: () => {},
      move: event => { this.hover = near(event); this.chosen = { kind: 'opening', id: value.id }; this.paint() },
      end: (event,moved) => {
        this.hover = undefined
        if (!moved) return
        const spot = near(event)
        this.chosen = { kind: 'opening', id: value.id }
        if (spot) this.commit(changeOpening(this.level,value.kind,value.id,spot,furniture))
        else { this.say('opening.invalid'); this.refresh() }
      },
      cancel: () => { this.hover = undefined; this.refresh() },
    })
    return position(node,x - (x === x2 ? pad : 0),y - (y === y2 ? pad : 0),Math.max(pad * 2,x2 - x),Math.max(pad * 2,y2 - y))
  }
  /** Where the pointer is on the sheet, in tiles. */
  private at(event: MouseEvent): [number,number] {
    const [x,y] = toLogical(this.nav.stage,event)
    return [(x - origin[0]) / CELL,(y - origin[1]) / CELL]
  }
  private cellAt(event: MouseEvent): Point {
    const [x,y] = this.at(event)
    return [Math.max(0,Math.min(drawingGrid.cols - 1,Math.floor(x))),Math.max(0,Math.min(drawingGrid.rows - 1,Math.floor(y)))]
  }
  private spots() { return this.tool && this.tool !== 'beam' ? openingSpots(this.level,this.tool,this.tool === 'door' ? 1 : 2,furniture,this.tool === 'entry' ? 'entry' : '') : [] }
  private asAperture(spot: Opening): Aperture {
    const kind = this.tool && this.tool !== 'beam' ? this.tool : this.index.apertures.find(value => this.chosen?.kind === 'opening' && value.id === this.chosen.id)?.kind ?? 'window'
    return { swing: 'in', ...spot, id: 'preview', kind, movable: true }
  }
  /** Rooms and beams are drawn by dragging across the sheet; doors and windows snap to the walls. */
  private drawOnSheet() {
    const line = () => this.step === 'rooms' || this.tool === 'beam'
    let drawing = false
    pointerDrag(this.controls,{
      start: event => {
        drawing = event.target instanceof Element && event.target.closest('.grid-target') !== null
        if (!drawing || !line()) return
        this.brush = { from: this.cellAt(event), to: this.cellAt(event) }
        this.drawControls()
      },
      move: event => {
        if (!drawing) return
        if (this.brush) {
          const to = this.cellAt(event)
          if (to[0] === this.brush.to[0] && to[1] === this.brush.to[1]) return
          this.brush = { ...this.brush, to }
          this.drawControls()
        } else this.track(event)
      },
      end: event => {
        if (!drawing) return
        const brush = this.brush ?? { from: this.cellAt(event), to: this.cellAt(event) }
        this.brush = undefined
        this.stroke(brush,this.at(event))
      },
      cancel: () => { this.brush = undefined; this.refresh() },
    },true)
    this.controls.addEventListener('pointermove',event => { if (!this.brush && this.tool && this.tool !== 'beam') this.track(event) })
    this.controls.addEventListener('pointerleave',() => { if (this.hover) { this.hover = undefined; this.paint() } })
  }
  private track(event: PointerEvent) {
    const spot = nearestSpot(this.spots(),this.at(event),1.4)
    if (spot?.x === this.hover?.x && spot?.y === this.hover?.y && spot?.side === this.hover?.side) return
    this.hover = spot
    this.paint()
  }
  private stroke(brush: Brush, at: [number,number]) {
    if (this.step === 'rooms') {
      const kind = this.room === 'outside' ? undefined : this.room
      this.template = undefined
      this.commit(paintRoom(this.level,rect(...brushRect(brush,false)),kind,furniture))
    } else if (this.tool === 'beam') {
      const [x,y,w,h] = brushRect(brush,true)
      this.tool = undefined
      this.chosen = { kind: 'beam', at: this.level.beams.length }
      this.commit(tidy({ ...this.level, beams: [...this.level.beams,{ x, y, w, h }] },furniture))
    } else if (this.tool) {
      const spot = nearestSpot(this.spots(),at,1.4)
      if (!spot) { this.say('opening.invalid'); return }
      const [level,id] = addOpening(this.level,this.tool,spot,furniture)
      this.tool = undefined
      this.hover = undefined
      this.chosen = { kind: 'opening', id }
      this.commit(level)
    }
  }
  private fromTemplate(id: PlanId, turned: number) {
    return useShell(blankLevel('draft','-'),shell(flip(plans[id],turned % 2 === 1,turned > 1),[]),furniture)
  }
  private useTemplate(id: PlanId) {
    this.template = { id, turn: this.template?.id === id ? (this.template.turn + 1) % 4 : 0 }
    const { grid, rooms, blocked, entry, doors, windows, beams } = this.fromTemplate(id,this.template.turn)
    this.commit(tidy({ ...this.level, grid, rooms, blocked, entry, doors, windows, beams },furniture))
  }

  private shelfItem(name: string) {
    const def = furniture[name], w = def.cells[0].length, h = def.cells.length
    const node = buttonText('',() => {
      const [level,id] = addPiece(this.level,name)
      this.chosen = { kind: 'piece', id }
      this.commit(level)
    },'shelf-item')
    node.append(el('span','photo',[furnitureNode(def,0,Math.min(30,96 / w,74 / h))]),el('small','',[t(def.name)]))
    node.setAttribute('aria-label',t(def.name))
    this.pieceDrag(node,def)
    return node
  }
  /** Pieces the player starts with in the tray instead of on the plan. */
  private desk() {
    const waiting = this.level.tray.filter(item => !item.start)
    return el('section','desk-shelf',[el('h3','',[t('editor.tray')]),el('div','',waiting.map(item => {
      const id = instanceId(item), def = furniture[item.furniture]
      const node = buttonText('',() => { this.chosen = { kind: 'piece', id }; this.refresh() },'desk-item' + (this.chosen?.kind === 'piece' && this.chosen.id === id ? ' chosen' : ''))
      node.setAttribute('aria-label',t(def.name)); node.title = t(def.name)
      node.append(furnitureNode(def,0,Math.min(20,46 / def.cells[0].length,46 / def.cells.length)))
      this.pieceDrag(node,def,id)
      return node
    }))])
  }
  private pose({ def, r, at }: NonNullable<EditorScreen['held']>): Pose | undefined {
    const [w,h] = r % 2 ? [def.cells.length,def.cells[0].length] : [def.cells[0].length,def.cells.length]
    const pose = { x: Math.round((at[0] - origin[0]) / CELL - w / 2), y: Math.round((at[1] - origin[1]) / CELL - h / 2), r }
    return pose.x > -w && pose.y > -h && pose.x < drawingGrid.cols && pose.y < drawingGrid.rows ? pose : undefined
  }
  private pieceDrag(node: HTMLElement, def: Furniture, id?: string) {
    const carry = (event: PointerEvent) => {
      if (!this.held) return
      this.held.at = toLogical(this.nav.stage,event)
      const [w,h] = this.held.r % 2 ? [def.cells.length,def.cells[0].length] : [def.cells[0].length,def.cells.length]
      position(this.held.node,this.held.at[0] - w * CELL / 2,this.held.at[1] - h * CELL / 2)
      this.paint()
    }
    pointerDrag(node,{
      start: () => {},
      move: event => {
        if (!this.held) {
          const r = this.index.items.find(item => item.id === id)?.pose.r ?? 0
          this.held = { def, id, r, at: [0,0], node: el('div','held-item',[furnitureNode(def,r,CELL)]) }
          this.chosen = id ? { kind: 'piece', id } : undefined
          this.hand.replaceChildren(this.held.node)
          this.root.classList.add('holding')
        }
        carry(event)
      },
      end: (event,moved) => {
        if (!moved || !this.held) return
        carry(event)
        this.drop()
      },
      cancel: () => { this.release(); this.refresh() },
    })
  }
  private release() {
    this.held = undefined
    this.hand.replaceChildren()
    this.root.classList.remove('holding')
  }
  /** Onto the plan, onto the desk shelf, or away. */
  private drop() {
    const held = this.held
    if (!held) return
    const pose = this.pose(held), { def, id } = held, [x,y] = held.at
    this.release()
    const inHouse = this.index.room([Math.floor((x - origin[0]) / CELL),Math.floor((y - origin[1]) / CELL)])
    if (inHouse && pose) {
      const spot = this.nearestPose(def,id ?? '',pose,2)
      if (spot) this.put(def,id,spot)
      else { this.say('placement.' + (this.index.placement(id ?? '',def,pose) ?? 'overlap')); this.refresh() }
      return
    }
    if (x < 300 && y < 740) {
      if (!id) { const [level,added] = addPiece(this.level,def.id); this.chosen = { kind: 'piece', id: added }; this.commit(level) }
      else if (this.level.fixed.some(item => item.furniture === id)) this.commit(changePiece({ ...this.level, fixed: this.level.fixed.filter(item => item.furniture !== id), tray: [...this.level.tray,{ furniture: id }] },id,{}))
      else this.commit(changePiece(this.level,id,{ start: undefined }))
      return
    }
    if (id) { this.chosen = undefined; this.commit(removePiece(this.level,id)); this.report('level.thrown',{ name: t(def.name) }) }
    else this.refresh()
  }
  private put(def: Furniture, id: string | undefined, pose: Pose) {
    if (id && this.level.fixed.some(item => item.furniture === id)) { this.commit({ ...this.level, fixed: this.level.fixed.map(item => item.furniture === id ? { ...item, ...pose } : item) }); return }
    if (id) { this.commit(changePiece(this.level,id,{ start: pose })); return }
    const [level,added] = addPiece(this.level,def.id,pose)
    this.chosen = { kind: 'piece', id: added }
    this.commit(level)
  }
  private nearestPose(def: Furniture, id: string, near: Pose, within: number) {
    const options = rect(0,0,drawingGrid.cols,drawingGrid.rows).map(([x,y]) => ({ x, y, r: near.r, far: Math.hypot(x - near.x,y - near.y) }))
      .filter(pose => pose.far <= within).sort((a,b) => a.far - b.far)
    const spot = options.find(pose => !this.index.placement(id,def,pose))
    return spot && { x: spot.x, y: spot.y, r: spot.r }
  }
  private placeSomewhere(def: Furniture, id: string) {
    for (const r of [0,1,2,3] as const) {
      const spot = this.nearestPose(def,id,{ x: 4, y: 3, r },Infinity)
      if (spot) { this.put(def,id,spot); return }
    }
    this.say('editor.noRoom')
  }
  private pin(id: string) {
    const item = this.level.tray.find(item => instanceId(item) === id), pinned = this.level.fixed.find(item => item.furniture === id)
    if (item?.start) this.commit({ ...this.level, tray: this.level.tray.filter(other => other !== item), fixed: [...this.level.fixed,{ furniture: item.furniture, ...item.start }] })
    else if (pinned) this.commit({ ...this.level, fixed: this.level.fixed.filter(other => other !== pinned), tray: [...this.level.tray,{ furniture: id, start: { x: pinned.x, y: pinned.y, r: pinned.r } }] })
  }
  /** Moves what is chosen one place over, for keys and for hands that would rather not drag. */
  private shove([dx,dy]: Point) {
    const chosen = this.chosen
    if (chosen?.kind === 'opening') {
      const value = this.index.apertures.find(opening => opening.id === chosen.id)
      const spot = value && spotToward(openingSpots(this.level,value.kind,value.len,furniture,value.id),value,[dx,dy])
      if (value && spot) { this.commit(changeOpening(this.level,value.kind,value.id,spot,furniture)); return }
    } else if (chosen?.kind === 'beam') {
      const moved = tidy({ ...this.level, beams: this.level.beams.map((beam,at) => at === chosen.at ? { ...beam, x: beam.x + dx, y: beam.y + dy } : beam) },furniture)
      const beam = moved.beams[chosen.at]
      if (moved.beams.length === this.level.beams.length && beam.x >= 0 && beam.y >= 0 && beam.x + beam.w <= drawingGrid.cols && beam.y + beam.h <= drawingGrid.rows) { this.commit(moved); return }
    } else if (chosen) {
      const item = this.index.items.find(item => item.id === chosen.id)
      for (let k = 1; item && k < drawingGrid.cols; k++) {
        const pose = { x: item.pose.x + dx * k, y: item.pose.y + dy * k, r: item.pose.r }
        if (!this.index.placement(item.id,item.def,pose)) { this.put(item.def,item.id,pose); return }
      }
    }
    this.say('editor.noWay')
  }
  private movePad() {
    return el('div','move-pad',Object.entries(arrows).map(([key,step]) => {
      const control = icon('','editor.move.' + key.slice(5).toLowerCase(),() => this.shove(step))
      control.append(glyph('next'))
      return control
    }))
  }
  private rotate() {
    if (this.held) {
      this.held.r = quarter(this.held.r)
      this.held.node.replaceChildren(furnitureNode(this.held.def,this.held.r,CELL))
      this.paint()
      return
    }
    const item = this.chosen?.kind === 'piece' ? this.index.items.find(item => this.chosen?.kind === 'piece' && item.id === this.chosen.id) : undefined
    if (!item) return
    const spot = this.nearestPose(item.def,item.id,{ ...item.pose, r: quarter(item.pose.r) },2.5)
    if (spot) this.put(item.def,item.id,spot)
    else this.say('level.rotateBlocked')
  }
  private remove() {
    const chosen = this.chosen
    if (!chosen) return
    this.chosen = undefined
    if (chosen.kind === 'piece') this.commit(removePiece(this.level,chosen.id))
    else if (chosen.kind === 'beam') this.commit({ ...this.level, beams: this.level.beams.filter((_,at) => at !== chosen.at) })
    else if (chosen.id !== 'entry') this.commit(removeOpening(this.level,chosen.id))
    else this.refresh()
  }

  private judge(ids: string[]): Record<string,Tip['status'] | 'idle'> {
    const index = new BoardIndex({ ...this.level, rules: ids },this.index.board,furniture)
    return Object.fromEntries(tips(index,rules,evaluate(index,rules)).map(tip => [tip.rule,idle(index,rules[tip.rule]) ? 'idle' : tip.status]))
  }
  private showRule(id: string) {
    if (this.rule === id) return
    this.rule = id
    this.keepScroll(this.card,this.cardContent())
    this.paint()
  }
  private toggleRule(id: string) {
    const on = this.level.rules.includes(id)
    if (!on && this.level.rules.length >= maxRules) { this.say('editor.rulesFull',{ n: maxRules }); return }
    this.rule = id
    this.commit({ ...this.level, rules: on ? this.level.rules.filter(rule => rule !== id) : [...this.level.rules,id] })
  }
  private suggest() {
    const all = Object.values(rules).sort((a,b) => a.order - b.order).map(rule => rule.id), status = this.judge(all)
    const picks = suggestions(all.filter(id => !this.level.rules.includes(id)),status).slice(0,maxRules - this.level.rules.length)
    if (!picks.length) { this.say('editor.nothingToSuggest'); return }
    this.ruleRoom = rules[picks[0]].room
    this.rule = picks[0]
    this.commit({ ...this.level, rules: [...this.level.rules,...picks] })
    this.report('editor.suggested',{ n: picks.length, names: picks.map(id => t('rule.' + id + '.label')).join(' · ') })
  }
  private openNotes() {
    notebook(this.nav.stage,Object.values(rules),this.level.rules,this.rule,undefined,id => { if (id) this.rule = id })
  }

  private finish() {
    if (this.canPublish) publishDialog(this.nav,caughtUp(this.draft),change => { this.draft = { ...this.draft, ...change }; this.refresh() })
    else this.test()
  }
  /** Plays the drawing as a real level. Passing it records the answer. */
  test(): LevelScreen | undefined {
    const missing = this.missing
    if (missing) { this.go(choreStep[missing]); this.say('editor.chore.' + missing); return }
    const level = cropped(this.level), back = () => {
      this.game?.dispose()
      this.game = undefined
      this.root.classList.remove('editor-playing')
      trial.remove()
      this.refresh()
    }
    const solved = (session: Session) => {
      const { items, openings } = session.save.board
      const solution = { items: Object.entries(items).map(([furniture,pose]) => ({ furniture, ...pose })), ...(Object.keys(openings).length ? { openings } : {}) }
      this.step = 'publish'
      this.adopt(spread({ ...level, solution }))
    }
    this.game = new LevelScreen(this.nav.stage,level,{ name: this.draft.title, list: back, title: back, quit: this.nav.quit,
      howto: () => howto(this.nav.stage), settings: () => settings(this.nav.stage), solution: solved })
    const trial = el('div','trial',[this.game.render(),button('editor.backToDrawing',back,'trial-back')])
    this.root.classList.add('editor-playing')
    this.root.append(trial)
    return this.game
  }
  private menu() {
    const entry = (art: string, key: string, action: () => void) => {
      const control = button(key,() => { dialog.close(); action() })
      control.prepend(el('i','menu-art ' + art))
      return control
    }
    const dialog = modal(this.nav.stage,'editor.menu',el('div','pause-list',[
      entry('resume','editor.resume',() => {}),
      entry('howto','pause.howto',() => this.help()),
      entry('settings','pause.settings',() => settings(this.nav.stage)),
      entry('restart','editor.restart',() => confirmation(this.nav.stage,'sheet',() => { this.chosen = undefined; this.template = undefined; this.commit(spread({ ...blankLevel(this.level.id,this.level.title), title: this.level.title })) })),
      entry('home','editor.leave',() => this.nav.go('community')),
    ]),'pause')
  }
  private help() {
    modal(this.nav.stage,'pause.howto',el('ol','howto',steps.map(step => el('li','',[t('editor.stepHint.' + step)]))))
  }
}

export function editor(nav: CommunityNavigation): Screen {
  const { draft = newDraft(), step } = nav.preview ? { draft: { ...newDraft(), title: t(levels['home-002'].title), level: { ...levels['home-002'], title: t(levels['home-002'].title) } } } : active
  active = {}
  return new EditorScreen(nav,draft,step)
}
