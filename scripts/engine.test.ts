import { describe, expect, test } from 'vitest'
import { furniture, levels, rules } from '../src/data/loader'
import type { Check, Point, Pose } from '../src/data/schemas'
import { solutionBoard } from '../src/data/validation'
import { BoardIndex, initialBoard } from '../src/engine/board'
import { evaluateCheck, submit } from '../src/engine/checks'
import { footprint } from '../src/engine/geometry'
import { rewardsOf, Session } from '../src/state/session'

const second=levels['home-002']
const solved=solutionBoard(second)
function moved(id:string,pose:Pose){
  return new BoardIndex(second,{...solved,items:{...solved.items,[id]:pose}},furniture)
}
const pass=(id:string)=>evaluateCheck(new BoardIndex(second,solved,furniture),rules[id].check).pass

describe('rule components',()=>{
  test('notAdjacent distinguishes a shared side from a diagonal',()=>{
    expect(pass('water_fire')).toBe(true)
    expect(evaluateCheck(moved('sink',{x:1,y:1,r:0}),rules.water_fire.check).pass).toBe(false)
    expect(evaluateCheck(moved('sink',{x:3,y:1,r:0}),rules.water_fire.check).pass).toBe(true)
  })
  test('notUnder reports actual occupied beam cells',()=>{
    expect(pass('beam')).toBe(true)
    const failure=evaluateCheck(moved('bed_double',{x:10,y:1,r:0}),rules.beam.check)
    expect(failure.pass).toBe(false)
    expect(failure.cells).toEqual([[12,1],[12,2],[12,3],[12,4]])
  })
  test('backAgainstWall rejects an otherwise solid wall interrupted by a window',()=>{
    expect(pass('bed_window')).toBe(true)
    expect(evaluateCheck(moved('bed_double',{x:9,y:0,r:0}),rules.bed_window.check).pass).toBe(false)
  })
  test('notInSight distinguishes open sightlines and a full height blocker',()=>{
    const level=levels['home-001'],solution=solutionBoard(level)
    const blocked={...solution,openings:{},items:{...solution.items,wardrobe:{x:1,y:2,r:0 as const}}}
    expect(evaluateCheck(new BoardIndex(level,blocked,furniture),rules.draft.check).pass).toBe(true)
    const {wardrobe:_,...items}=blocked.items
    expect(evaluateCheck(new BoardIndex(level,{...blocked,items},furniture),rules.draft.check).pass).toBe(false)
  })
  test('facing detects a seat directed at a doorway',()=>{
    expect(pass('desk_backdoor')).toBe(true)
    const check:Check={type:'facing',a:{tag:'dresser'},edge:'seat_back',awayFrom:'doors'}
    expect(evaluateCheck(moved('dresser',{x:9,y:0,r:2}),check).pass).toBe(false)
  })
  test('placeAt requires the fortune plant to cover the wealth tile',()=>{
    expect(pass('wealth')).toBe(true)
    expect(evaluateCheck(moved('plant',{x:1,y:1,r:0}),rules.wealth.check).pass).toBe(false)
  })
  test('notInZone evaluates the actual item footprint',()=>{
    const check:Check={type:'notInZone',a:{tag:'plant'},zone:'center'}
    const index=new BoardIndex(second,solved,furniture)
    expect(evaluateCheck(index,check).pass).toBe(true)
    expect(evaluateCheck(moved('plant',{x:5,y:4,r:0}),check).pass).toBe(false)
  })
  test('keepClear tracks moved openings and tall objects',()=>{
    const check:Check={type:'keepClear',a:{tag:'large'},openings:'windows',maxHeight:true,safeDistance:1}
    expect(evaluateCheck(new BoardIndex(second,initialBoard(second),furniture),check).pass).toBe(true)
    expect(evaluateCheck(moved('wardrobe',{x:8,y:0,r:0}),check).pass).toBe(false)
  })
  test('reachable requires at least one open approach',()=>{
    const check:Check={type:'reachable',a:{tag:'water'}}
    expect(evaluateCheck(new BoardIndex(second,solved,furniture),check).pass).toBe(true)
    expect(evaluateCheck(moved('sink',{x:3,y:8,r:0}),check).pass).toBe(false)
  })
  test('allOf, anyOf and not compose results',()=>{
    const index=new BoardIndex(second,solved,furniture)
    const good=rules.wealth.check
    const bad:Check={type:'not',check:good}
    expect(evaluateCheck(index,bad).pass).toBe(false)
    expect(evaluateCheck(index,{type:'allOf',checks:[good,bad]}).pass).toBe(false)
    expect(evaluateCheck(index,{type:'allOf',checks:[good,good]}).pass).toBe(true)
    expect(evaluateCheck(index,{type:'anyOf',checks:[good,bad]}).pass).toBe(true)
    expect(evaluateCheck(index,{type:'anyOf',checks:[bad,bad]}).pass).toBe(false)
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
  test('history caps at 40, excludes notes, and clears redo after a new move',()=>{
    const session=new Session(second,furniture,rules,{board:solved,memos:[],cleared:false})
    for(let i=0;i<45;i++){session.returnToTray('plant');session.place('plant',{x:0,y:0,r:0})}
    session.setMemo('beam',[10,15])
    let count=0
    while(session.canUndo){session.undo();count++}
    expect(count).toBe(40)
    expect(session.save.memos).toEqual([{id:'beam',x:10,y:15}])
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
  test('the first clear earns a charm, few levels add coins, and replays earn nothing',()=>{
    const save=(cleared:boolean)=>({cleared,board:solved,memos:[]})
    const catalog={'home-001':{coins:50},'home-003':{coins:30},'home-004':{}}
    const saves={'home-001':save(true),'home-003':save(false),'home-004':save(true),'home-002':save(true),removed:save(true)}
    expect(rewardsOf(catalog,saves,second,false)).toEqual({charm:{from:2,to:3},coins:undefined})
    expect(rewardsOf(catalog,saves,{...second,coins:100},false)).toEqual({charm:{from:2,to:3},coins:{from:50,to:150}})
    expect(rewardsOf(catalog,saves,{...second,coins:100},true)).toEqual({charm:{from:3,to:3},coins:{from:150,to:150}})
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
