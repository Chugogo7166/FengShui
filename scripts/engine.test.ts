import { describe, expect, test } from 'vitest'
import { furniture, levels, rules } from '../src/data/loader'
import type { Check, Level, Point, Pose } from '../src/data/schemas'
import { solutionBoard } from '../src/data/validation'
import { BoardIndex, initialBoard } from '../src/engine/board'
import { evaluate, evaluateCheck, submit, tips } from '../src/engine/checks'
import { footprint } from '../src/engine/geometry'
import { charmGain, Session } from '../src/state/session'

const second=levels['home-002']
const solved=solutionBoard(second)
function moved(id:string,pose:Pose){
  return new BoardIndex(second,{...solved,items:{...solved.items,[id]:pose}},furniture)
}
const judge=(id:string,pose:Pose,rule:string)=>evaluateCheck(moved(id,pose),rules[rule].check)

describe('rules on a full home',()=>{
  test('sharing a side counts as touching, meeting at a corner does not',()=>{
    expect(judge('sink',{x:1,y:1,r:0},'kit-01').pass).toBe(false)
    expect(judge('sink',{x:3,y:1,r:0},'kit-01').pass).toBe(true)
  })
  test('a beam marks the covered tiles, not the whole bed',()=>{
    const failure=judge('bed_double',{x:10,y:1,r:0},'bed-05')
    expect(failure).toMatchObject({pass:false,culprits:['bed_double']})
    expect(failure.cells).toEqual([[12,1],[12,2],[12,3],[12,4]])
  })
  test('a wall with a window in it is not a solid back',()=>{
    expect(judge('bed_double',{x:9,y:0,r:0},'bed-02').pass).toBe(false)
  })
  test('a tall piece stops a line of sight and a low one does not',()=>{
    const check:Check={type:'notInSight',a:{tag:'aquarium'},from:'entry',wide:false}
    const with_=(id:string,pose:Pose)=>new BoardIndex(second,{...solved,items:{aquarium:{x:3,y:2,r:0},[id]:pose}},furniture)
    expect(evaluateCheck(with_('wardrobe',{x:0,y:0,r:0}),check).pass).toBe(false)
    expect(evaluateCheck(with_('wardrobe',{x:1,y:5,r:0}),check).pass).toBe(true)
    expect(evaluateCheck(with_('tv_stand',{x:1,y:5,r:0}),check).pass).toBe(false)
  })
  test('allOf, anyOf and not combine results',()=>{
    const index=new BoardIndex(second,solved,furniture)
    const good=rules['plt-01'].check,bad:Check={type:'not',check:good}
    const passes=(check:Check)=>evaluateCheck(index,check).pass
    expect([bad,{type:'allOf',checks:[good,bad]},{type:'allOf',checks:[good,good]},{type:'anyOf',checks:[good,bad]},{type:'anyOf',checks:[bad,bad]}].map(check=>passes(check as Check)))
      .toEqual([false,false,true,true,false])
  })
  test('a rule about furniture still in the tray waits instead of passing',()=>{
    const {plant:_,...items}=solved.items
    const index=new BoardIndex(second,{...solved,items},furniture)
    expect(tips(index,rules,evaluate(index,rules)).filter(tip=>tip.status!=='good')).toEqual([{rule:'plt-01',status:'pending'}])
  })
})
/** An empty room with only the given furniture in the tray. */
const room=(...tray:Level['tray']):Level=>({...second,id:'test',rooms:[{id:'living',label:'room.living',cells:[[0,0,6,6]]}],blocked:[],doors:[],windows:[],beams:[],
  entry:{x:2,y:5,side:'S',len:1},grid:{cols:6,rows:6},tray,rules:[],requireAccess:false})
describe('hanging furniture and alternatives',()=>{
  const level=room({furniture:'stove'},{furniture:'range_hood'},{furniture:'lamp_candle',choice:'lamp'},{furniture:'lamp_round',choice:'lamp'})
  test('a hood shares tiles with the stove but needs a solid wall behind it',()=>{
    const session=new Session(level,furniture,rules)
    expect(session.place('stove',{x:0,y:0,r:0})).toBeUndefined()
    expect(session.place('range_hood',{x:0,y:0,r:0})).toBeUndefined()
    expect(session.place('range_hood',{x:0,y:1,r:0})).toBe('mount')
  })
  test('choosing one alternative puts the other back, and one is enough to submit',()=>{
    const session=new Session(level,furniture,rules)
    session.place('stove',{x:0,y:0,r:0});session.place('range_hood',{x:0,y:0,r:0})
    expect(submit(session.index,{}).missing).toHaveLength(1)
    session.place('lamp_candle',{x:3,y:3,r:0});session.place('lamp_round',{x:3,y:3,r:0})
    expect(new Set(Object.keys(session.save.board.items))).toEqual(new Set(['stove','range_hood','lamp_round']))
    expect(submit(session.index,{}).pass).toBe(true)
    session.undo()
    expect(session.save.board.items.lamp_candle).toBeDefined()
  })
})

describe('board and state',()=>{
  test('rotated masks leave empty corners unoccupied',()=>{
    const shape={...furniture.prep,cells:['XX','X.']}
    expect(footprint(shape,{x:2,y:1,r:1})).toEqual([[3,1],[3,2],[2,1]])
  })
  test('new layouts cannot place pieces in swing, across walls, or outside',()=>{
    const board=new BoardIndex(second,initialBoard(second),furniture)
    expect(board.placement('plant',furniture.plant,{x:3,y:8,r:0})).toBe('swing')
    expect(board.placement('plant',furniture.plant,{x:11,y:7,r:0})).toBe('outside')
    expect(board.placement('prep',furniture.prep,{x:5,y:0,r:1})).toBe('wall')
  })
  test('a window stays on the wall of one room',()=>{
    const board=new BoardIndex(second,initialBoard(second),furniture),window=board.apertures.find(a=>a.id==='w1')!
    expect([4,5,6].map(x=>board.openingValid({...window,x}))).toEqual([true,false,true])
  })
  test('history caps at 40, excludes notes, and clears redo after a new move',()=>{
    const session=new Session(second,furniture,rules,{board:solved,memos:[],cleared:false})
    for(let i=0;i<45;i++){session.returnToTray('plant');session.place('plant',{x:0,y:0,r:0})}
    session.setMemo('bed-05',[10,15])
    let count=0
    while(session.canUndo){session.undo();count++}
    expect(count).toBe(40)
    expect(session.save.memos).toEqual([{id:'bed-05',x:10,y:15}])
    expect(session.canRedo).toBe(true)
    session.returnToTray('plant')
    expect(session.canRedo).toBe(false)
  })
  test('fixed entry cannot move and legal edited openings persist',()=>{
    const session=new Session(second,furniture,rules)
    const entry=session.index.apertures[0]
    const window=session.index.apertures.find(a=>a.id==='w1')!
    const point:Point=[8,0]
    expect(session.moveOpening(entry,[2,8])).toBe(false)
    expect(session.moveOpening(window,point)).toBe(true)
    expect(session.save.board.openings.w1).toEqual(point)
    session.undo()
    expect(session.save.board.openings.w1).toBeUndefined()
  })
  test('furniture put aside leaves the plan, can be undone, and still counts as missing',()=>{
    const session=new Session(second,furniture,rules,{board:solved,memos:[],cleared:false})
    session.putAside('stove',{x:300,y:900,r:1})
    expect(session.save.board.items.stove).toBeUndefined()
    expect(session.index.items.some(item=>item.id==='stove')).toBe(false)
    expect(submit(session.index,session.results).pass).toBe(false)
    session.undo()
    expect(session.save.board.items.stove).toEqual(solved.items.stove)
    expect(session.save.board.loose?.stove).toBeUndefined()
    session.redo()
    session.place('stove',solved.items.stove)
    expect(session.save.board.loose?.stove).toBeUndefined()
  })
  test('each level pays its charm once',()=>{
    const save=(cleared:boolean)=>({cleared,board:solved,memos:[]})
    const saves={'home-001':save(true),'home-003':save(false),'home-002':save(true),removed:save(true)}
    expect(charmGain(levels,saves,'home-002',false)).toEqual({from:1,to:2})
    expect(charmGain(levels,saves,'home-002',true)).toEqual({from:2,to:2})
  })
  test('rejected plans do not change the pass or fail result',()=>{
    const {stove,...rest}=solved.items
    const session=new Session(second,furniture,rules,{board:{...solved,items:{...rest,prep_2:stove}},memos:[],cleared:false})
    expect(session.save.board.items.prep_2).toBeUndefined()
    session.submit();session.submit()
    expect(session.save.cleared).toBe(false)
    session.place('stove',stove);session.submit()
    expect(session.save.cleared).toBe(true)
    session.reset()
    expect(session.save.cleared).toBe(true)
  })
  test('a required missing piece blocks review even when rules pass',()=>{
    const {dining_table:_,...items}=solved.items
    expect(submit(new BoardIndex(second,{...solved,items},furniture),Object.fromEntries(second.rules.map(id=>[id,{pass:true,cells:[],culprits:[]}]))).pass).toBe(false)
  })
})
