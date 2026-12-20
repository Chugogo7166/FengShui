import { createHash, randomUUID } from 'node:crypto'
import { access, mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import type { IncomingMessage, ServerResponse } from 'node:http'
import sharp from 'sharp'
import type { Plugin } from 'vite'
import { layoutSchema } from '../src/layout/schema'

const filename=resolve('src/layout/layout.json')
const assetFolder=resolve('public/layout-art')
const hash=(value: string)=>createHash('sha256').update(value).digest('hex')
const media={png:'png',webp:'webp',jpg:'jpeg'} as const
function reply(response:ServerResponse,status:number,body:unknown) {
  response.setHeader('Content-Type','application/json')
  response.writeHead(status).end(JSON.stringify(body))
}

async function body(request:IncomingMessage) {
  const chunks:Buffer[]=[]
  let size=0
  for await(const chunk of request){
    size+=chunk.length
    if(size>32*1024*1024)throw Error('Request exceeds size limit')
    chunks.push(chunk)
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8')) as {
    layout:unknown; revision:unknown; assets?:Record<string,string>
  }
}

async function save(request:Awaited<ReturnType<typeof body>>,response:ServerResponse) {
  if(request.revision!==hash(await readFile(filename,'utf8'))){reply(response,409,{});return}
  const layout=layoutSchema.parse(request.layout)
  const references=new Set([...Object.values(layout.elements),...Object.values(layout.decorations).flat()].flatMap(item=>item.image?[item.image]:[]))
  const assets=request.assets??{}
  await mkdir(assetFolder,{recursive:true})
  for(const name of references){
    const target=resolve(assetFolder,name)
    const asset=Object.hasOwn(assets,name)?assets[name]:undefined
    if(asset===undefined){await access(target);continue}
    const match=/^([a-f0-9-]{36})\.(png|webp|jpg)$/.exec(name)
    if(!match||typeof asset!=='string')throw Error('Invalid asset name')
    const format=media[match[2] as keyof typeof media]
    const prefix='data:image/'+format+';base64,'
    if(!asset.startsWith(prefix))throw Error('Invalid asset format')
    const image=Buffer.from(asset.slice(prefix.length),'base64')
    if(image.length>8*1024*1024)throw Error('Asset exceeds size limit')
    const decoder=sharp(image,{limitInputPixels:40_000_000})
    if((await decoder.metadata()).format!==format)throw Error('Unexpected asset format')
    const encoded=await decoder.toFormat(format).toBuffer()
    try {await writeFile(target,encoded,{flag:'wx'})}
    catch(error){
      if((error as NodeJS.ErrnoException).code!=='EEXIST'||!(await readFile(target)).equals(encoded))throw error
    }
  }
  const output=JSON.stringify(layout,null,2)+'\n'
  const temporary=filename+'.'+randomUUID()+'.tmp'
  try{
    await writeFile(temporary,output)
    await rename(temporary,filename)
  }finally{await rm(temporary,{force:true})}
  reply(response,200,{revision:hash(output)})
}
export function layoutServer():Plugin {
  let queue=Promise.resolve()
  return {
    name:'fengshui-layout',
    apply:'serve',
    handleHotUpdate({file}) {if(resolve(file)===filename)return []},
    configureServer(server) {
      server.middlewares.use('/__layout',(request,response)=>{
        if(request.method==='GET'){
          void readFile(filename,'utf8').then(text=>reply(response,200,{layout:JSON.parse(text),revision:hash(text)}))
            .catch(()=>reply(response,500,{}))
          return
        }
        if(request.method!=='PUT'){reply(response,405,{});return}
        if(request.headers.origin!=='http://'+request.headers.host||!request.headers['content-type']?.startsWith('application/json')){
          reply(response,403,{});return
        }
        void body(request).then(payload=>{
          queue=queue.then(()=>save(payload,response)).catch(error=>{
            server.config.logger.error('[layout] '+String(error))
            if(!response.headersSent)reply(response,400,{})
          })
        }).catch(()=>{if(!response.headersSent)reply(response,400,{})})
      })
    },
  }
}
