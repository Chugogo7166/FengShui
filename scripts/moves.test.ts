import { expect, test } from 'vitest'
import type { Level } from '../src/data/schemas'
import { furniture, rules } from '../src/data/loader'
import { verifyLevel } from '../src/data/validation'
import { deskExit, edgeLabelBox, toss } from '../src/board/toss'
import messages from '../data/i18n/en.json'
import { placementIssues } from '../src/engine/board'
import { blankLevel } from '../src/engine/edit'
import { Session } from '../src/state/session'
import { fewestMoves } from './levels/furnish'

test('the single-move audit tries returning an optional piece to its card', () => {
  const level: Level = {
    ...blankLevel('test-return', 'Return is a move'),
    grid: { cols: 5, rows: 4 },
    rooms: [{ id: 'living', label: 'room.living', cells: [[0, 0, 5, 4]] }],
    entry: { x: 0, y: 3, side: 'S', len: 1 },
    tray: [{ furniture: 'shoe_tall', optional: true, start: { x: 2, y: 0, r: 0 } }],
    rules: ['ent-04'],
    solution: { items: [] },
  }
  expect(verifyLevel(level, furniture, rules)).toEqual([])
  const session = new Session(level, furniture, rules)
  expect(session.submit().pass).toBe(false)
  session.returnToTray('shoe_tall')
  expect(session.submit().pass).toBe(true)
  expect(fewestMoves(level, 1)).toBe(1)
})

test('every reason a piece cannot stand somewhere is explained',()=>{
  expect(placementIssues.filter(issue=>!(('placement.'+issue) in messages))).toEqual([])
})
test('letting go slowly keeps a piece that is still mostly in sight',()=>{
  expect(toss({x:-60,y:400,w:100,h:68},[0,0]).gone).toBe(false)
  expect(toss({x:-70,y:400,w:100,h:68},[0,0]).gone).toBe(true)
})

test('a diagonal throw leaves its label at the first edge it crosses',()=>{
  expect(deskExit({x:1500,y:260,w:100,h:100},{x:2300,y:900})).toEqual({edge:'right',along:606})
  expect(deskExit({x:550,y:50,w:100,h:100},{x:610,y:-150})).toEqual({edge:'top',along:630})
  expect(deskExit({x:-20,y:1036,w:100,h:68},{x:-20,y:1036})).toEqual({edge:'bottom',along:30})
})

test('edge labels stay clickable when more than one piece leaves from the same corner',()=>{
  const first=edgeLabelBox({edge:'left',along:0},148,72,[])
  const second=edgeLabelBox({edge:'left',along:0},148,72,[first])
  const third=edgeLabelBox({edge:'top',along:0},148,72,[first,second])
  expect([first,second,third].map(({x,y})=>[x,y])).toEqual([[8,8],[8,88],[164,8]])
})
