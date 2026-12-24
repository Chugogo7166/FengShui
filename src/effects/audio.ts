import { preferences } from '../state/progress'

/** Everything is synthesised: a few plucked strings, wood, paper and a stamp. */
let audio: AudioContext | undefined, hiss: AudioBuffer | undefined, timer: number | undefined, last = -1e9

type Tone = { type?: OscillatorType; to?: number; delay?: number; attack?: number }
function envelope(volume: number, length: number, { delay = 0, attack = .004 }: Tone) {
  const gain = audio!.createGain(), at = audio!.currentTime+delay
  gain.gain.setValueAtTime(.0001,at)
  gain.gain.exponentialRampToValueAtTime(Math.max(.0002,volume),at+attack)
  gain.gain.exponentialRampToValueAtTime(.0001,at+length)
  gain.connect(audio!.destination)
  return { gain, at }
}
function tone(hz: number, length: number, volume: number, options: Tone = {}) {
  if (audio?.state !== 'running' || volume <= 0) return
  const { gain, at } = envelope(volume,length,options), source = audio.createOscillator()
  source.type = options.type ?? 'sine'
  source.frequency.setValueAtTime(hz,at)
  if (options.to) source.frequency.exponentialRampToValueAtTime(options.to,at+length)
  source.connect(gain)
  source.start(at)
  source.stop(at+length+.02)
  source.onended = () => gain.disconnect()
}
/** Paper and air: noise through a filter that sweeps from one pitch to another. */
function brush(from: number, to: number, length: number, volume: number, options: Tone = {}) {
  if (audio?.state !== 'running' || volume <= 0) return
  if (!hiss) {
    hiss = audio.createBuffer(1,audio.sampleRate/2,audio.sampleRate)
    const data = hiss.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random()*2-1
  }
  const { gain, at } = envelope(volume,length,options), source = audio.createBufferSource(), filter = audio.createBiquadFilter()
  source.buffer = hiss
  source.loop = true
  filter.type = 'bandpass'
  filter.Q.value = .9
  filter.frequency.setValueAtTime(from,at)
  filter.frequency.exponentialRampToValueAtTime(to,at+length)
  source.connect(filter).connect(gain)
  source.start(at)
  source.stop(at+length+.02)
  source.onended = () => gain.disconnect()
}
function pluck(hz: number, volume: number, delay = 0) {
  tone(hz,1.5,volume,{delay,type:'triangle'})
  tone(hz*2.003,.7,volume*.35,{delay})
}
const scale = [392,440,523.25,587.33,659.25,783.99,880,1046.5]
const effects = {
  tap: (v: number) => { tone(520,.05,v*.5,{type:'triangle',to:300}); brush(2600,1400,.04,v*.35) },
  lift: (v: number) => brush(900,2600,.11,v*.9,{attack:.03}),
  put: (v: number) => { tone(170,.13,v*1.6,{to:82}); brush(700,260,.07,v) },
  turn: (v: number) => { tone(330,.06,v*.7,{type:'triangle',to:250}); tone(392,.06,v*.6,{type:'triangle',delay:.055}) },
  swish: (v: number) => brush(500,3800,.26,v*1.1,{attack:.08}),
  latch: (v: number) => { brush(1800,900,.09,v*.8); tone(240,.07,v,{delay:.07,to:140}) },
  page: (v: number) => { brush(1200,3400,.17,v,{attack:.07}); brush(2600,800,.1,v*.7,{delay:.15}) },
  toy: (v: number) => { pluck(1174.7,v*.5); pluck(1568,v*.35,.09) },
  good: (v: number, step: number) => { const at = Math.min(step,scale.length-1); pluck(scale[at],v*.8); pluck(scale[at]*1.5,v*.3,.07) },
  bad: (v: number) => { tone(196,.3,v*.8,{type:'triangle',to:165}); tone(147,.34,v*.7,{delay:.07}) },
  fortune: (v: number) => [523.25,659.25,783.99,1046.5].forEach((hz,i) => pluck(hz,v*.7,i*.09)),
  approval: (v: number) => { tone(120,.22,v*2.4,{to:52}); brush(900,180,.12,v*1.6); [392,523.25,659.25,783.99].forEach((hz,i) => pluck(hz,v*.75,.26+i*.11)) },
  rejected: (v: number) => { tone(110,.16,v*2,{to:60}); tone(220,.36,v*.7,{type:'triangle',delay:.12,to:174}) },
}
export type Effect = keyof typeof effects
/** `step` is how far along the player is; the good chime climbs with it. */
export function playEffect(id: Effect, step = 0) {
  last = performance.now()
  effects[id](preferences.sound*.09,step)
}
/** A plain button makes a tap, unless pressing it already made a sound of its own. */
export function tapSound(event: MouseEvent) {
  if (performance.now()-last > 40 && event.target instanceof Element && event.target.closest('button:not(:disabled),label,select')) playEffect('tap')
}

/** The tune wanders over a pentatonic scale, with rests, so it never becomes a loop to be tired of. */
let step = 2
function phrase() {
  if (document.hidden) return
  const volume = preferences.music*.03
  if (Math.random() < .22) return
  step = Math.min(6,Math.max(0,step+[-2,-1,-1,1,1,2][Math.floor(Math.random()*6)]))
  pluck(scale[step]/2,volume)
  if (Math.random() < .4) pluck(scale[Math.max(0,step-2)],volume*.6,.39)
  if (Math.random() < .2) pluck(scale[step],volume*.5,.78)
}
export function enableAudio() {
  if (typeof AudioContext === 'undefined') return
  audio ??= new AudioContext()
  if (audio.state === 'suspended') void audio.resume().catch(() => {})
  timer ??= window.setInterval(phrase,1570)
}
