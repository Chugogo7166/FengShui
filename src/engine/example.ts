import type { Level, Pane, Rule } from '../data/schemas'
import { BoardIndex, type Catalog } from './board'
import { evaluateCheck } from './checks'

/** The small plan that shows a rule broken or kept, built like any level so the rule itself can judge it. */
export function exampleBoard(rule: Rule, good: boolean, catalog: Catalog) {
  const { cols, rows, bad: _bad, good: _good, ...shared } = rule.example
  const pane = { ...shared, ...good ? rule.example.good : rule.example.bad }
  const items = pane.items.map(([furniture,x,y,r],i) => ({ furniture, instance: furniture + '-' + i, start: { x, y, r } }))
  const rooms: Pane['rooms'] = pane.rooms ?? { [rule.room]: [[0,0,cols,rows]] }
  const level: Level = {
    id: 'example', version: 1, title: 'example', drawingNo: '', floor: '', grid: { cols, rows }, north: 'up',
    rooms: Object.entries(rooms).map(([id,cells]) => ({ id, label: id, cells })),
    blocked: [], entry: pane.entry ?? { x: cols, y: rows, side: 'S', len: 1 }, doors: pane.doors ?? [], windows: pane.windows ?? [],
    beams: pane.beams ?? [], wealthSpot: 'auto', fixed: [], tray: items, rules: [rule.id], requireAccess: false,
  }
  const board = new BoardIndex(level,{ items: Object.fromEntries(items.map(item => [item.instance,item.start])), openings: {} },catalog)
  return { board, pane, result: evaluateCheck(board,rule.check) }
}
