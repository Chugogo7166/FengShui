import { preferences } from '../state/progress'

let audio:AudioContext|undefined
const melody=[392,440,523.25,587.33,523.25,440,392,329.63]
let note=0
let timer:number|undefined

function tone(hz:number,length:number,volume:number,delay=0){
  if(!audio||audio.state!=='running'||volume<=0)return
  const at=audio.currentTime+delay
  const oscillator=audio.createOscillator(),gain=audio.createGain()
  oscillator.type='sine';oscillator.frequency.value=hz
  gain.gain.setValueAtTime(.0001,at)
  gain.gain.exponentialRampToValueAtTime(Math.max(.0001,volume),at+.03)
  gain.gain.exponentialRampToValueAtTime(.0001,at+length)
  oscillator.connect(gain).connect(audio.destination)
  oscillator.start(at);oscillator.stop(at+length+.01)
  oscillator.onended=()=>{oscillator.disconnect();gain.disconnect()}
}
export function enableAudio(){
  if(!audio&&typeof AudioContext!=='undefined')audio=new AudioContext()
  if(!audio)return
  if(audio.state==='suspended')void audio.resume().catch(()=>{})
  if(timer===undefined)timer=window.setInterval(()=>{
    if(document.hidden)return
    tone(melody[note++%melody.length],1.25,preferences.music*.027)
  },1570)
}
export function playEffect(id:string) {
  const volume=preferences.sound*.09
  if(id==='fortune'){tone(523.25,.29,volume);tone(659.25,.38,volume,.11);tone(783.99,.48,volume,.22)}
  if(id==='approval'){tone(195.99,.18,volume);tone(293.66,.31,volume,.08)}
}
