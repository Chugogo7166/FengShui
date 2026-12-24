import { campaigns, rules } from '../../data/loader'
import type { Point } from '../../data/schemas'
import { initialBoard } from '../../engine/board'
import { missingPieces, tips } from '../../engine/checks'
import { t } from '../../i18n'
import type { Session } from '../../state/session'
import { el, position } from '../dom'

export type Lesson = 'move' | 'note' | 'card' | 'send'
export const firstHome = campaigns.categories.flatMap(category => category.levels)[0]

/** What a first-time player has yet to try, judged from how the home stands now. */
export function nextLesson(session: Session, readNote: boolean): Lesson | undefined {
  const { items } = session.save.board, start = Object.entries(initialBoard(session.level).items)
  const checks = tips(session.index,rules,session.results)
  if (start.every(([id,pose]) => items[id]?.x === pose.x && items[id].y === pose.y && items[id].r === pose.r)) return 'move'
  if (!readNote && checks.some(check => check.status === 'bad')) return 'note'
  if (missingPieces(session.index).length) return 'card'
  if (checks.every(check => check.status === 'good')) return 'send'
}

/** Where the paw drags to, and where its note lies, both from the point it touches. */
const gestures: Record<Lesson,{ drag?: Point; note: Point }> = {
  move: { drag: [0,-170], note: [150,60] }, note: { note: [-500,72] }, card: { drag: [420,0], note: [70,150] }, send: { note: [-420,-190] },
}
/** A cat's paw that shows the next thing to do, with a line of writing beside it. */
export function pawHint(lesson: Lesson, [x,y]: Point) {
  const { drag, note } = gestures[lesson]
  const paw = el('i','coach-paw'+(drag ? ' dragging' : ''))
  if (drag) { paw.style.setProperty('--dx',drag[0]+'px'); paw.style.setProperty('--dy',drag[1]+'px') }
  const line = el('p','coach-note',[t('coach.'+lesson)])
  line.style.left = note[0]+'px'; line.style.top = note[1]+'px'
  return position(el('div','coach',[paw,line]),x,y)
}
