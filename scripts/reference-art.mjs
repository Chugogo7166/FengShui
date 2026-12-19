import { mkdir, writeFile } from 'node:fs/promises'
import sharp from 'sharp'

// Crops are provisional pieces from the supplied screen mockup.
const source='docs/design/img/S04-level.jpg'
const crops=[
  ['stove',591,256,126,63,2,1,0],
  ['sink',791,327,132,59,2,1,0],
  ['prep',725,256,130,64,1,2,270],
  ['sofa',523,599,128,262,4,2,90],
  ['tv_stand',860,602,65,260,4,1,270],
  ['dresser',931,324,129,128,2,2,0],
  ['plant',520,254,62,66,1,1,0],
]
const out='assets/reference'
await mkdir(out,{recursive:true})
await mkdir('public/art',{recursive:true})
for(const [id,left,top,width,height,w,h,rotation] of crops){
  const crop=await sharp(source).extract({left,top,width,height}).png().toBuffer()
  const [px,py]=[w*136,h*136]
  const rgba=await sharp(crop).rotate(rotation).resize(px,py,{fit:'fill'}).ensureAlpha().raw().toBuffer()
  for(let y=0;y<py;y++)for(let x=0;x<px;x++){
    const i=(y*px+x)*4
    const edge=Math.min(x,y,px-1-x,py-1-y)
    const corner=Math.hypot(Math.max(0,12-Math.min(x,px-1-x)),Math.max(0,12-Math.min(y,py-1-y)))
    rgba[i+3]=Math.round(255*Math.min(1,edge/5,Math.max(0,(13-corner)/3)))
  }
  await sharp(rgba,{raw:{width:px,height:py,channels:4}}).png({compressionLevel:9}).toFile(out+'/'+id+'.png')
}
await writeFile(out+'/README.md','由 scripts/reference-art.mjs 從 S04 設計圖暫切。正式透明原圖可放進 assets/raw/ 取代它們。\n','utf8')
