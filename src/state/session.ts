import type { Level, Point, Pose, Rule } from '../data/schemas'
import { BoardIndex, initialBoard, instanceId, rivals, type Aperture, type Board, type Catalog, type DeskExit } from '../engine/board'
import { evaluate, submit } from '../engine/checks'

export type Memo = { id: string; x: number; y: number }
export type LevelSave = { cleared: boolean; board: Board; memos: Memo[] }
/** What the player held before and after passing a level. */
export type Gain = { from: number; to: number }
/**
 * Every level of the master's pays one charm, the first time it is passed. The cleared levels say how many there are,
 * so nothing extra is saved.
 */
export function charmGain(levels: Record<string,Level>, saves: Record<string,LevelSave>, id: string, again: boolean): Gain {
  const others = Object.keys(saves).filter(other => other !== id && saves[other].cleared && levels[other]).length
  return { from: others + Number(again), to: others + 1 }
}
export type SessionEvent =
  | { type: 'pickedUp' | 'placed' | 'rotated' | 'returnedToTray' | 'putAside' | 'openingMoved'; id: string }
  | { type: 'ruleChanged'; id: string; pass: boolean }
  | { type: 'submitted' | 'levelCleared' | 'changed' }
const rest = (board: Board, ids: string[]) => (board.thrown ?? []).filter(id => !ids.includes(id))
function without<T>(values: Record<string,T> | undefined, id: string) {
  const { [id]: _, ...rest } = values ?? {}
  return rest
}
export class Session {
  private past: Board[] = []
  private future: Board[] = []
  private listeners = new Set<(event: SessionEvent) => void>()
  index: BoardIndex
  results: ReturnType<typeof evaluate>
  save: LevelSave
  constructor(readonly level: Level, readonly catalog: Catalog, readonly rules: Record<string,Rule>, saved?: LevelSave) {
    // A level may have changed since it was saved. What it no longer has, or has no room for, is dropped.
    const known = <T>(values: Record<string,T> = {}) => Object.fromEntries(Object.entries(values).filter(([id]) => this.definition(id)))
    this.save = saved ? { ...saved, board: this.fitting({ ...saved.board, items: known(saved.board.items), loose: known(saved.board.loose),
      thrown: saved.board.thrown?.filter(id => this.definition(id)), thrownAt: saved.board.thrownAt && known(saved.board.thrownAt) }) }
      : { board: initialBoard(level), memos: [], cleared: false }
    this.index = new BoardIndex(level,this.save.board,catalog)
    this.results = evaluate(this.index,rules)
  }
  private fitting(board: Board): Board {
    const openings = Object.fromEntries(Object.entries(board.openings).filter(([id,point]) => this.slides(id,point)))
    for (;;) {
      const index = new BoardIndex(this.level,{ items: {}, openings: { ...openings } },this.catalog)
      const lost = index.apertures.find(value => openings[value.id] && !index.openingValid(value))
      if (!lost) break
      delete openings[lost.id]
    }
    // One piece at a time: a piece stays when it fits beside those that stayed before it, and one per choice.
    const taken = new Set<string>()
    let items: Board['items'] = {}
    for (const item of this.level.tray) {
      const id = instanceId(item), pose = board.items[id]
      if (!pose || item.choice && taken.has(item.choice)) continue
      if (new BoardIndex(this.level,{ items, openings },this.catalog).placement(id,this.definition(id)!,pose)) continue
      if (item.choice) taken.add(item.choice)
      items = { ...items, [id]: pose }
    }
    return { ...board, items, openings }
  }
  /** Whether a movable opening of this level can be slid from its first place to `point`. */
  private slides(id: string, point: Point) {
    const original = [...this.level.doors,...this.level.windows].find(value => value.id === id)
    return Boolean(original?.movable && new BoardIndex(this.level,{ items: {}, openings: {} },this.catalog).slides(original,point))
  }
  subscribe(listener: (event: SessionEvent) => void) {
    this.listeners.add(listener)
    return () => { this.listeners.delete(listener) }
  }
  emit(event: SessionEvent) { for (const listener of this.listeners) listener(event) }
  get canUndo() { return Boolean(this.past.length) }
  get canRedo() { return Boolean(this.future.length) }
  private update(board: Board) {
    const old = this.results
    this.save = { ...this.save, board }
    this.index = new BoardIndex(this.level,board,this.catalog)
    this.results = evaluate(this.index,this.rules)
    for (const [id,result] of Object.entries(this.results)) {
      if (old[id].pass !== result.pass) this.emit({ type: 'ruleChanged', id, pass: result.pass })
    }
    this.emit({ type: 'changed' })
  }
  private commit(board: Board, event: SessionEvent) {
    this.past = [...this.past.slice(-39),this.save.board]
    this.future = []
    this.update(board)
    this.emit(event)
  }
  definition(id: string) {
    const item = this.level.tray.find(item => instanceId(item) === id)
    return item ? this.catalog[item.furniture] : undefined
  }
  place(id: string, pose: Pose, rotation = false) {
    const def = this.definition(id)
    if (!def) return 'outside'
    const issue = this.index.placement(id,def,pose)
    if (issue) return issue
    const board = this.save.board
    const prior = board.items[id]
    if (!prior || prior.x !== pose.x || prior.y !== pose.y || prior.r !== pose.r) {
      const own = rivals(this.level,id)
      const others = <T>(values: Record<string,T> = {}) => Object.fromEntries(Object.entries(values).filter(([other]) => !own.includes(other)))
      this.commit({ ...board, items: { ...others(board.items), [id]: pose }, loose: others(board.loose), thrown: rest(board,own),
        thrownAt: board.thrownAt && others(board.thrownAt) },{ type: rotation ? 'rotated' : 'placed', id })
    }
  }
  returnToTray(id: string, exit?: DeskExit) {
    const board = this.save.board, { items, loose } = board
    if (!this.definition(id) || !items[id] && !loose?.[id] && !exit) return
    const prior = board.thrownAt?.[id]
    if (exit && board.thrown?.includes(id) && prior?.edge === exit.edge && prior.along === exit.along) return
    const thrownAt = exit ? { ...board.thrownAt, [id]: exit } : board.thrownAt && without(board.thrownAt,id)
    this.commit({ ...board, items: without(items,id), loose: without(loose,id), thrown: [...rest(board,[id]),id], thrownAt },{ type: 'returnedToTray', id })
  }
  /** Leaves furniture on the desk outside the plan. */
  putAside(id: string, spot: Pose) {
    if (!this.definition(id)) return
    const board = this.save.board, prior = board.loose?.[id]
    if (prior && prior.x === spot.x && prior.y === spot.y && prior.r === spot.r) return
    this.commit({ ...board, items: without(board.items,id), loose: { ...without(board.loose,id), [id]: spot }, thrown: rest(board,[id]), thrownAt: board.thrownAt && without(board.thrownAt,id) },{ type: 'putAside', id })
  }
  openingCandidate(opening: Aperture, point: Point) {
    if (!this.slides(opening.id,point)) return
    const board = { ...this.save.board, openings: { ...this.save.board.openings, [opening.id]: point } }
    const next = new BoardIndex(this.level,board,this.catalog)
    const value = next.apertures.find(a => a.id === opening.id)
    const holds = next.items.every(item => !next.placement(item.id,item.def,item.pose))
    return value && next.openingValid(value) && !next.blockedClearance.size && holds ? board : undefined
  }
  moveOpening(opening: Aperture, point: Point) {
    if (opening.x === point[0] && opening.y === point[1]) return true
    const board = this.openingCandidate(opening,point)
    if (board) this.commit(board,{ type: 'openingMoved', id: opening.id })
    return Boolean(board)
  }
  undo() {
    const board = this.past.pop()
    if (board) { this.future.push(this.save.board); this.update(board) }
  }
  redo() {
    const board = this.future.pop()
    if (board) { this.past.push(this.save.board); this.update(board) }
  }
  reset() {
    this.past = []
    this.future = []
    this.update(initialBoard(this.level))
  }
  setMemo(id: string, placement?: Point) {
    const memos = this.save.memos.filter(item => item.id !== id)
    if (placement) memos.push({ id, x: placement[0], y: placement[1] })
    this.save = { ...this.save, memos: memos.slice(-4) }
    this.emit({ type: 'changed' })
  }
  submit() {
    const result = submit(this.index,this.results)
    if (result.pass) {
      this.save = { ...this.save, cleared: true }
      this.emit({ type: 'changed' })
      this.emit({ type: 'levelCleared' })
    }
    this.emit({ type: 'submitted' })
    return result
  }
}
