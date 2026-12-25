import { campaigns, furniture, levels, rules } from '../data/loader'
import { t } from '../i18n'
import { button, el } from '../screens/dom'
import { LevelScreen } from '../screens/level'
import { toggle } from '../screens/menu'
import { modal } from '../screens/router'
import { cheats, setUnlocked, unlocked } from '../state/access'
import { Session } from '../state/session'
import './cheats.css'

export interface CheatActions { enter(category: string, level: string): void; changed(): void }

const slides = campaigns.categories.flatMap(({ id: category, levels: ids }) => ids.map((id,index) => ({ category, id, index }))).filter(({ id }) => levels[id])
/** The slide that was looked at last; the next look goes on from there. */
let at = 0

/** Opens the developers' cheats, or closes them when they are open. */
export function toggleCheats(stage: HTMLElement, actions: CheatActions) {
  const open = stage.querySelector<HTMLDialogElement>('dialog.cheats')
  if (open) { open.close(); return }
  modal(stage,'cheat.title',el('div','cheat-list',[
    toggle('cheat.unlock',() => cheats.unlocked,() => { setUnlocked(!cheats.unlocked); actions.changed() }),
    el('p','',[t('cheat.unlockAbout')]),
    button('cheat.browse',() => browse(stage,actions)),
    el('p','',[t('cheat.browseAbout')]),
  ]),'cheats')
}

/** Every level as it is when it is entered for the first time, one after the other. */
function browse(stage: HTMLElement, actions: CheatActions) {
  const frame = el('div','cheat-slide'), caption = el('output','cheat-caption')
  const slider = el('input')
  slider.type = 'range'; slider.min = '1'; slider.max = String(slides.length)
  slider.setAttribute('aria-label',t('cheat.slider'))
  const previous = button('cheat.previous',() => show(at - 1)), next = button('cheat.next',() => show(at + 1))
  const enter = button('cheat.enter',() => actions.enter(slides[at].category,slides[at].id),'primary')
  let screen: LevelScreen | undefined, drawing: number | undefined

  function draw() {
    const level = levels[slides[at].id], shown = screen, nothing = () => {}
    screen = new LevelScreen(stage,level,{ list: nothing, title: nothing, quit: nothing, howto: nothing, settings: nothing, preview: true },new Session(level,furniture,rules))
    const node = screen.render()
    node.inert = true
    frame.replaceChildren(node)
    shown?.dispose()
    screen.openState('letter')
    void screen.ready
  }
  function show(to: number) {
    at = Math.max(0,Math.min(to,slides.length - 1))
    const { category, id, index } = slides[at]
    caption.textContent = t('cheat.caption',{ n: at + 1, total: slides.length, name: t(levels[id].title) })
    slider.value = String(at + 1)
    slider.style.setProperty('--filled',at / (slides.length - 1) * 100 + '%')
    previous.disabled = at === 0
    next.disabled = at === slides.length - 1
    enter.disabled = !unlocked(category,index)
    enter.title = enter.disabled ? t('status.locked') : ''
    // While the slider is on the move only the caption follows it.
    window.clearTimeout(drawing)
    drawing = window.setTimeout(draw,60)
  }
  slider.oninput = () => show(Number(slider.value) - 1)
  const dialog = modal(stage,'cheat.browse',el('div','cheat-show',[frame,el('div','cheat-controls',[previous,el('label','',[caption,slider]),next,enter])]),'cheat-browser',() => {
    window.clearTimeout(drawing)
    screen?.dispose()
  })
  dialog.addEventListener('keydown',event => {
    if (event.target === slider || !['ArrowLeft','ArrowRight'].includes(event.key)) return
    event.preventDefault()
    show(at + (event.key === 'ArrowLeft' ? -1 : 1))
  })
  show(at)
}
