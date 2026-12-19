import type { Level } from '../../data/schemas'
import { furniture } from '../../data/loader'
import { BoardIndex, initialBoard } from '../../engine/board'
import { edgeLine } from '../../board/paint'
import { rect, sides } from '../../engine/geometry'
import type { Draft } from '../../editor/drafts'
import { steam, type Publication } from './index'

function thumbnail(level:Level) {
  const canvas=document.createElement('canvas')
  canvas.width=640;canvas.height=360
  const ctx=canvas.getContext('2d')
  if(!ctx)throw new Error('Preview canvas unavailable')
  const {cols,rows}=level.grid
  const c=Math.min(568/cols,297/rows)
  const index=new BoardIndex(level,initialBoard(level),furniture)
  ctx.fillStyle='#ead0af';ctx.fillRect(0,0,640,360)
  ctx.translate((640-cols*c)/2,(360-rows*c)/2)
  for(const [x,y] of rect(0,0,cols,rows)){
    ctx.fillStyle=index.room([x,y])==='bedroom'?'#ebdfed':index.room([x,y])?'#fff4da':'#dfcfb9'
    ctx.fillRect(x*c,y*c,c,c)
    ctx.strokeStyle='#ad987b';ctx.lineWidth=.8;ctx.strokeRect(x*c,y*c,c,c)
    for(const side of sides)if(index.solid([x,y,side])){
      const [x1,y1,x2,y2]=edgeLine([x,y,side],c)
      ctx.strokeStyle='#563e29';ctx.lineWidth=2.5;ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke()
    }
  }
  for(const item of index.items)for(const [x,y] of item.cells){
    ctx.fillStyle=item.def.tall?'#5f9d91':'#dda175'
    ctx.fillRect(x*c+2,y*c+2,c-4,c-4)
  }
  return canvas.toDataURL('image/png').split(',')[1]
}
export function publish(draft:Draft) {
  return steam?.<Publication>('publish',{
    id:draft.steamId,level:draft.level,title:draft.title,description:draft.description,goal:draft.goal,preview:thumbnail(draft.level),
  })
}
