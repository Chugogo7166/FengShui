import { copyFile, mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import { watch } from 'node:fs'
import { basename, extname, join } from 'node:path'
import sharp from 'sharp'

const output = 'assets/build'
const raw = 'assets/raw'
const reference = 'assets/reference'
const publicTarget = 'public/art'
// Art is drawn at 1× (1920×1080 screen, 68 px a cell). Art delivered at 2× is scaled down to 1×.
const tile = 68
const parse = async path=>JSON.parse((await readFile(path,'utf8')).replace(/^\uFEFF/,''))
const furniture = (await Promise.all((await readdir('data/furniture')).filter(f=>f.endsWith('.json')).map(f=>parse(join('data/furniture',f)))))
const valid = /^[a-z][a-z0-9_]*(?:_r[0-3])?$/
async function build() {
  const notes=[]
  const sprites=[]
  const backgrounds=[]
  const names=new Set()
  const list=async dir => (await readdir(dir,{withFileTypes:true}).catch(()=>[])).filter(f=>f.isFile()&&f.name.endsWith('.png')).map(f=>f.name).sort()
  const primary=await list(raw), provisional=(await list(reference)).filter(f=>!primary.includes(f))
  const files=[...primary,...provisional]
  for(const filename of files) {
    const id=basename(filename,extname(filename))
    if(!valid.test(id)){notes.push(id+': invalid file name');continue}
    const file=join(primary.includes(filename)?raw:reference,filename)
    const meta=await sharp(file).metadata()
    if(!meta.width||!meta.height){notes.push(id+': missing dimensions');continue}
    if(id.startsWith('bg_')){
      const double=id==='bg_desk'&&meta.width===5200&&meta.height===2880
      backgrounds.push({id,file,width:meta.width,height:meta.height,ratio:double?.5:1})
      if(id==='bg_desk'&&!double&&(meta.width!==2600||meta.height!==1440))notes.push(id+': expected 2600 × 1440')
      continue
    }
    const def=furniture.find(def=>def.sprite===id.replace(/_r[0-3]$/,''))
    if(!def&&!/^(board|note|ui)_/.test(id))notes.push(id+': no matching asset id')
    let ratio=1
    if(def){
      if(provisional.includes(filename))notes.push(id+': using a provisional design crop')
      const rotated=/_r[13]$/.test(id), width=def.cells[0].length,height=def.cells.length
      const expected=[(rotated?height:width)*tile,(rotated?width:height)*tile]
      const factor=[1,2].find(k=>meta.width===expected[0]*k&&meta.height===expected[1]*k)
      if(!factor)notes.push(id+': furniture outside its expected footprint')
      else ratio=1/factor
      names.add(def.sprite)
    }
    if(!meta.hasAlpha)notes.push(id+': missing transparency')
    else if((await sharp(file).stats()).isOpaque)notes.push(id+': alpha channel contains no transparent pixels')
    sprites.push({id,file,width:meta.width,height:meta.height,ratio})
  }
  for(const def of furniture)if(!names.has(def.sprite))notes.push(def.sprite+': no production sprite')
  await mkdir(output,{recursive:true})
  await mkdir(publicTarget,{recursive:true})
  const manifest={warnings:notes,scales:{}}
  for(const scale of [1]){
    const atlases=[]
    const max=4096,padding=2
    let width=0,height=0,x=0,y=0,rowHeight=0,frames={},layers=[]
    const flush=async()=>{
      if(!layers.length)return
      const name='sheet-'+atlases.length+'@'+scale+'x'
      await sharp({create:{width,height,channels:4,background:'#00000000'}}).composite(layers).png({compressionLevel:9}).toFile(join(output,name+'.png'))
      const meta={image:name+'.png',scale:String(scale),size:{w:width,h:height},format:'RGBA8888'}
      await writeFile(join(output,name+'.json'),JSON.stringify({frames,meta},null,2)+'\n')
      atlases.push(name+'.json')
      width=height=x=y=rowHeight=0;frames={};layers=[]
    }
    for(const sprite of sprites){
      const fullW=Math.round(sprite.width*sprite.ratio),fullH=Math.round(sprite.height*sprite.ratio)
      if(fullW+padding*2>max||fullH+padding*2>max){
        notes.push(sprite.id+': exceeds atlas size at @'+scale+'x');continue
      }
      const scaled=await sharp(sprite.file).ensureAlpha().resize(fullW,fullH,{kernel:'lanczos3'}).png().toBuffer()
      const alpha=await sharp(scaled).raw().toBuffer()
      let left=fullW,top=fullH,right=-1,bottom=-1
      for(let yy=0;yy<fullH;yy++)for(let xx=0;xx<fullW;xx++)if(alpha[(yy*fullW+xx)*4+3]){
        left=Math.min(left,xx);top=Math.min(top,yy);right=Math.max(right,xx);bottom=Math.max(bottom,yy)
      }
      if(right<0){notes.push(sprite.id+': fully transparent');continue}
      const w=right-left+1,h=bottom-top+1
      if(x+w+padding*2>max){x=0;y+=rowHeight;rowHeight=0}
      if(y+h+padding*2>max)await flush()
      const frame={x:x+padding,y:y+padding,w,h}
      const input=await sharp(scaled).extract({left,top,width:w,height:h}).png().toBuffer()
      layers.push({input,left:frame.x,top:frame.y})
      frames[sprite.id]={frame,rotated:false,trimmed:w!==fullW||h!==fullH,spriteSourceSize:{x:left,y:top,w,h},sourceSize:{w:fullW,h:fullH}}
      x+=w+padding*2;rowHeight=Math.max(rowHeight,h+padding*2);width=Math.max(width,x);height=y+rowHeight
    }
    await flush()
    const pictures={}
    for(const art of backgrounds){
      const filename=art.id+'@'+scale+'x.webp'
      await sharp(art.file).resize(Math.round(art.width*art.ratio),Math.round(art.height*art.ratio),{kernel:'lanczos3'}).webp({quality:91}).toFile(join(output,filename))
      pictures[art.id]=filename
    }
    manifest.scales[scale]={atlases,backgrounds:pictures}
  }
  await writeFile(join(output,'manifest.json'),JSON.stringify(manifest,null,2)+'\n')
  const generated=new Set(['manifest.json'])
  for(const data of Object.values(manifest.scales)){
    for(const filename of data.atlases){generated.add(filename);generated.add(filename.replace(/\.json$/,'.png'))}
    for(const filename of Object.values(data.backgrounds))generated.add(filename)
  }
  await Promise.all([...generated].map(file=>copyFile(join(output,file),join(publicTarget,file))))
  console.log('Assets: '+sprites.length+' sprites, '+backgrounds.length+' backgrounds, '+notes.length+' warnings')
  for(const note of notes)console.log(note)
}
await build()
if(process.argv.includes('--watch')){
  let timer
  let pending=Promise.resolve()
  watch(raw,()=>{clearTimeout(timer);timer=setTimeout(()=>{pending=pending.then(build).catch(error=>console.error(error.message))},150)})
}
