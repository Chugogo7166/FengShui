import { describe, expect, test } from 'vitest'
import { furniture, rules } from '../src/data/loader'
import { exampleBoard } from '../src/engine/example'

describe('every rule judges its own notebook example',()=>{
  for(const rule of Object.values(rules))for(const good of [false,true])test(rule.id+(good?' good':' bad'),()=>{
    const {board,pane,result}=exampleBoard(rule,good,furniture)
    expect(board.items).toHaveLength(pane.items.length)
    expect(board.items.map(item=>[item.id,board.placement(item.id,item.def,item.pose)]).filter(([,issue])=>issue)).toEqual([])
    expect(board.apertures.filter(a=>a.id!=='entry'||pane.entry).filter(a=>!board.openingValid(a)).map(a=>a.id)).toEqual([])
    expect({pass:result.pass,marked:result.cells.length>0||result.culprits.length>0}).toEqual({pass:good,marked:!good})
  })
})
