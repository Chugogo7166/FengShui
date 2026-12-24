import places from '../../data/toys.json'
import { calm } from '../board/toss'
import { playEffect } from '../effects/audio'
import { el, position } from './dom'

const art = import.meta.glob<string>('../../assets/ui/toys/*.webp',{ eager: true, query: '?url', import: 'default' })
const picture = (id: string) => art[`../../assets/ui/toys/${id}.webp`]
export const toyImages = Object.values(art)

type ToyId = keyof typeof places
type Move = { frames: Keyframe[]; time: number }
const swing = (angle: number): Keyframe[] => [1,-.8,.6,-.42,.26,-.12,0].map(k => ({ rotate: k*angle+'deg' }))
const hop: Keyframe[] = [{ scale: '1 1' },{ scale: '1.05 .92',offset: .18 },{ scale: '.97 1.07',offset: .42 },{ scale: '1.02 .97',offset: .7 },{ scale: '1 1' }]
const roll: Keyframe[] = [{ translate: '0 0' },{ translate: '-9px 0',offset: .1 },{ translate: '74px 0',offset: .5 },{ translate: '74px 0',offset: .62 },{ translate: '0 0' }]
/** There and back again, bouncing at every step. */
const dash: Keyframe[] = Array.from({ length: 17 },(_,i) => {
  const out = i <= 8, along = (out ? i : 16-i)*32
  return { translate: `${along}px ${i%2 ? -16 : 0}px`, scale: out && i < 8 || i === 16 ? '1 1' : '-1 1' }
})
/** What each painted thing does when poked, and which others it sets off. */
const pokes: Record<ToyId,Move & { also?: ToyId }> = {
  chime: { frames: [{ rotate: '0deg' },...swing(11)], time: 2600 },
  dog: { frames: hop, time: 520 },
  cat: { frames: hop, time: 560, also: 'leaf' },
  leaf: { frames: [{ translate: '0 0',rotate: '0deg' },{ translate: '34px -120px',rotate: '80deg',offset: .25 },{ translate: '-46px -70px',rotate: '190deg',offset: .55 },{ translate: '22px -34px',rotate: '300deg',offset: .8 },{ translate: '0 0',rotate: '360deg' }], time: 2100 },
  orange: { frames: hop, time: 620, also: 'train' },
  train: { frames: roll, time: 1700 },
  boat: { frames: [{ translate: '0 0',rotate: '0deg' },{ translate: '-24px 5px',rotate: '-5deg',offset: .3 },{ translate: '-46px 0',rotate: '4deg',offset: .55 },{ translate: '0 0',rotate: '0deg' }], time: 3200 },
  ducks: { frames: [{ translate: '0 0',scale: '1 1' },{ translate: '-70px 6px',scale: '1 1',offset: .44 },{ translate: '-70px 6px',scale: '-1 1',offset: .5 },{ translate: '0 0',scale: '-1 1',offset: .95 },{ translate: '0 0',scale: '1 1' }], time: 3600 },
  runners: { frames: dash, time: 2200 },
}
/** Painted things on a menu picture that answer when poked. They carry no function, so they stay out of the keyboard's way. */
export function toys(ids: ToyId[]) {
  const nodes = Object.fromEntries(ids.map(id => {
    const { x, y, w, h } = places[id], node = position(el('i','toy toy-'+id),x,y,w,h)
    node.setAttribute('aria-hidden','true')
    node.style.backgroundImage = `url("${picture(id)}")`
    return [id,node]
  })) as Record<ToyId,HTMLElement>
  const poke = (id: ToyId) => {
    const node = nodes[id], { frames, time, also } = pokes[id]
    if (node.dataset.busy || calm()) return
    node.dataset.busy = 'yes'
    const done = () => { delete node.dataset.busy }
    node.animate(frames,{ duration: time, easing: 'ease-in-out' }).finished.then(done,done)
    if (also) poke(also)
  }
  for (const id of ids) {
    nodes[id].addEventListener('click',() => { playEffect('toy'); poke(id) })
    if (id === 'chime') nodes[id].addEventListener('pointerenter',() => { if (!nodes[id].dataset.busy) playEffect('toy'); poke(id) })
  }
  return ids.map(id => nodes[id])
}
