import { spawn } from 'node:child_process'
import { resolve, sep } from 'node:path'
import { defineConfig } from 'vite'
import { layoutServer } from './scripts/layout-server'

export default defineConfig({
  base:'./',
  build:{target:'es2022'},
  server:{host:'127.0.0.1',watch:{ignored:['**/public/layout-art/**']}},
  plugins:[layoutServer(),{
    name:'watch-production-art',
    configureServer(server){
      const folders=['assets/raw','assets/reference'].map(folder=>resolve(folder))
      server.watcher.add(folders)
      let timer:ReturnType<typeof setTimeout>|undefined
      let running=false
      let pending=false
      const rebuild=()=>{
        if(running){pending=true;return}
        pending=false;running=true
        const child=spawn(process.execPath,['scripts/assets.mjs'],{stdio:'inherit',windowsHide:true})
        child.once('exit',()=>{running=false;if(pending)rebuild()})
        child.once('error',error=>{running=false;server.config.logger.error(error.message)})
      }
      server.watcher.on('all',(_event,file)=>{
        if(!file.endsWith('.png')||!folders.some(folder=>resolve(file).startsWith(folder+sep)))return
        clearTimeout(timer);timer=setTimeout(rebuild,150)
      })
    },
  }],
})
