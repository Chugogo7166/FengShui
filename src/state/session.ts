import type { Level, Point, Pose, Rule } from '../data/schemas'
import { BoardIndex, initialBoard, instanceId, type Aperture, type Board, type Catalog } from '../engine/board'
import { evaluate, submit } from '../engine/checks'

export type Memo = { id: string; x: number; y: number }
export type LevelSave = { cleared: boolean; board: Board; memos: Memo[] }
/**
 * What the player holds before and after passing `level`: one charm per cleared level, plus the coins of the few levels
 * that carry some. Both follow from which levels are cleared, so nothing extra is saved and a replay earns nothing.
 */
export function rewardsOf(levels: Record<string,{ coins?: number }>, saves: Record<string,LevelSave>, level: Level, again: boolean) {
  const others = Object.keys(saves).filter(id => id !== level.id && saves[id].cleared && levels[id])
  const change = (value: (level: { coins?: number }) => number) => {
    const rest = others.reduce((sum,id) => sum + value(levels[id]),0)
    return { from: rest + (again ? value(level) : 0), to: rest + value(level) }
  }
  return { charm: change(() => 1), coins: level.coins ? change(item => item.coins ?? 0) : undefined }
}
export type SessionEvent =
  | { type: 'pickedUp' | 'placed' | 'rotated' | 'returnedToTray' | 'putAside' | 'openingMoved'; id: string }
  | { type: 'ruleChanged'; id: string; pass: boolean }
  | { type: 'submitted' | 'levelCleared' | 'changed' }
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
    // A level may have changed since it was saved; furniture it no longer has is dropped.
    const known = <T>(values: Record<string,T> = {}) => Object.fromEntries(Object.entries(values).filter(([id]) => this.definition(id)))
    this.save = saved ? { ...saved, board: { ...saved.board, items: known(saved.board.items), loose: known(saved.board.loose) } }
      : { board: initialBoard(level), memos: [], cleared: false }
    this.index = new BoardIndex(level,this.save.board,catalog)
    this.results = evaluate(this.index,rules)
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
    if (!prior || prior.x !== pose.x || prior.y !== pose.y || prior.r !== pose.r)
      this.commit({ ...board, items: { ...board.items, [id]: pose }, loose: without(board.loose,id) },{ type: rotation ? 'rotated' : 'placed', id })
  }
  returnToTray(id: string) {
    const { items, loose } = this.save.board
    if (!this.definition(id) || !items[id] && !loose?.[id]) return
    this.commit({ ...this.save.board, items: without(items,id), loose: without(loose,id) },{ type: 'returnedToTray', id })
  }
  /** Leaves furniture on the desk outside the plan. */
  putAside(id: string, spot: Pose) {
    if (!this.definition(id)) return
    const board = this.save.board, prior = board.loose?.[id]
    if (prior && prior.x === spot.x && prior.y === spot.y && prior.r === spot.r) return
    this.commit({ ...board, items: without(board.items,id), loose: { ...without(board.loose,id), [id]: spot } },{ type: 'putAside', id })
  }
  openingCandidate(opening: Aperture, point: Point) {
    if (!opening.movable) return
    const original = [...this.level.doors,...this.level.windows].find(a => a.id === opening.id)
    if (!original) return
    const [x,y] = point
    if ('NS'.includes(opening.side) ? y !== original.y : x !== original.x) return
    if (this.index.room([x,y]) !== this.index.room([original.x,original.y])) return
    const board = { ...this.save.board, openings: { ...this.save.board.openings, [opening.id]: point } }
    const next = new BoardIndex(this.level,board,this.catalog)
    const value = next.apertures.find(a => a.id === opening.id)
    return value && next.openingValid(value) && !next.blockedClearance.size ? board : undefined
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
