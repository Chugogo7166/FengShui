import type { Direction, Level, Opening } from '../../src/data/schemas'

/** Rooms are drawn as letters; `.` lies outside the home. */
const rooms = { L: ['living','room.living'], P: ['living','room.parlor'], C: ['living','room.living_kitchen'], U: ['living','room.studio'],
  K: ['kitchen','room.kitchen'], B: ['bedroom','room.bedroom'], T: ['bathroom','room.bathroom'], S: ['study','room.study'], E: ['entryway','room.entryway'] } as const
type Letter = keyof typeof rooms
type Span = readonly [x: number, y: number, side: Direction, len?: number]
type Beam = readonly [x: number, y: number, w: number, h: number]
export type Plan = { map: readonly string[]; entry: Span; doors: readonly Span[]; windows: readonly Span[]; beams: readonly Beam[] }

const row = (text: string, times: number) => Array.from({ length: times }, () => text)
export const plans = {
  studio: { map: row('UUUUUUUU',7), entry: [3,6,'S',2], doors: [], windows: [[3,0,'N',2],[0,2,'W',2]], beams: [[5,0,1,7]] },
  loft: { map: row('LLLLLLLLLL',8), entry: [4,7,'S',2], doors: [], windows: [[4,0,'N',2],[0,3,'W',2],[9,3,'E',2]], beams: [[6,0,1,8]] },
  suite: { map: [...row('CCCCCCBBBBBBB',6),...row('CCCCCC.......',3)], entry: [3,8,'S',2], doors: [[6,3,'W',2]], windows: [[10,0,'N',2],[0,1,'W',2]], beams: [[12,0,1,6]] },
  twin: { map: row('LLLLLLLBBBBBB',7), entry: [2,6,'S',2], doors: [[7,3,'W',1]], windows: [[2,0,'N',2],[9,0,'N',2],[0,2,'W',2]], beams: [[9,0,1,7]] },
  galley: { map: [...row('LLLLLLLKKKKK',4),...row('LLLLLLLTTTTT',4)], entry: [0,3,'W',2], doors: [[7,2,'W',1],[7,6,'W',1]], windows: [[2,0,'N',2],[9,0,'N',2],[3,7,'S',2],[11,5,'E',2]], beams: [[3,0,1,8]] },
  facing: { map: [...row('KKKKPPPPPTTTT',5),...row('KKKKPPPPP....',3)], entry: [6,7,'S',2], doors: [[3,2,'E',1],[9,2,'W',1]], windows: [[6,0,'N',2],[0,3,'W',2],[12,1,'E',1]], beams: [[0,4,9,1]] },
  opposite: { map: [...row('BBBBBPPPPPTTT',5),...row('BBBBBPPPPP...',3)], entry: [6,7,'S',2], doors: [[4,2,'E',1],[10,2,'W',1]], windows: [[7,0,'N',2],[0,3,'W',2],[12,2,'E',1]], beams: [[2,0,1,8]] },
  ensuite: { map: [...row('PPPPPBBBBBBBB',5),...row('PPPPPTTTT....',4)], entry: [1,8,'S',2], doors: [[5,3,'W',1],[7,4,'S',1]], windows: [[1,0,'N',2],[8,0,'N',2],[0,4,'W',2]], beams: [[9,0,1,5]] },
  scholar: { map: [...row('LLLLLLSSSSSSS',4),...row('LLLLLLTTTT...',4)], entry: [2,7,'S',2], doors: [[6,2,'W',1],[6,5,'W',1]], windows: [[8,0,'N',2],[0,3,'W',2],[2,0,'N',2]], beams: [[10,0,1,4]] },
  family: { map: [...row('KKKKKKBBBBBBB',3),...row('LLLLLLBBBBBBB',2),...row('LLLLLLTTTSSSS',4)], entry: [2,8,'S',2], doors: [[3,2,'S',2],[6,3,'W',1],[6,6,'W',1],[10,4,'S',1]], windows: [[2,0,'N',2],[9,0,'N',2],[0,5,'W',2],[12,6,'E',2]], beams: [[8,0,1,5],[10,5,1,4]] },
  corridor: { map: [...row('PPPPPPBBBBBBB',4),'PPPPPPPPPPPPP',...row('PPPPPPTTTKKKK',4)], entry: [2,8,'S',2], doors: [[7,3,'S',1],[7,5,'N',1],[10,5,'N',1]], windows: [[1,0,'N',2],[9,0,'N',2],[0,5,'W',2],[12,4,'E',1]], beams: [[0,2,6,1]] },
  crossing: { map: [...row('PPPPPPKKKKKKK',3),'PPPPPPPPPPPPP',...row('PPPPPPTTTBBBB',5)], entry: [2,8,'S',2], doors: [[7,2,'S',1],[7,4,'N',1],[10,4,'N',1]], windows: [[2,0,'N',2],[9,0,'N',2],[0,4,'W',2],[12,6,'E',2]], beams: [[4,0,1,9]] },
  open: { map: [...row('CCCCCCCCTTTT',3),...row('CCCCCCCCBBBB',5)], entry: [3,7,'S',2], doors: [[8,1,'W',1],[8,4,'W',1]], windows: [[3,0,'N',2],[0,3,'W',2],[9,0,'N',2],[11,5,'E',2]], beams: [[5,0,1,8]] },
  foyer: { map: row('EEEELLLLLLLL',8), entry: [1,7,'S',2], doors: [[4,3,'W',2]], windows: [[1,0,'N',2],[7,0,'N',2],[11,3,'E',2]], beams: [[8,0,1,8]] },
  courtyard: { map: [...row('KKKKK...BBBBB',5),...row('LLLLLLLLLLLLL',4)], entry: [4,8,'S',2], doors: [[2,4,'S',1],[10,4,'S',1]], windows: [[1,0,'N',2],[10,0,'N',2],[6,5,'N',2],[0,6,'W',2],[12,6,'E',2],[4,1,'E',2]], beams: [[4,5,1,4]] },
  trio: { map: [...row('BBBBTTTKKKK',4),...row('LLLLLLLLLLL',5)], entry: [6,8,'S',2], doors: [[2,3,'S',1],[5,3,'S',1],[8,3,'S',1]], windows: [[1,0,'N',2],[8,0,'N',2],[0,5,'W',2],[10,6,'E',2]], beams: [[7,4,1,5]] },
  dining: { map: [...row('LLLLLLKKKKKK',4),...row('LLLLLLTTTT..',4)], entry: [2,7,'S',2], doors: [[6,1,'W',2],[6,5,'W',1]], windows: [[1,0,'N',2],[8,0,'N',2],[0,4,'W',2]], beams: [[4,0,1,8]] },
  core: { map: [...row('PPPPPPPPPPPPP',2),...row('PPPPTTTTTTTTT',3),...row('PPPPPPPPPPPPP',3)], entry: [2,7,'S',2], doors: [[6,4,'S',1]], windows: [[2,0,'N',2],[8,0,'N',2],[0,3,'W',2],[12,3,'E',1]], beams: [[9,5,1,3]] },
  terrace: { map: row('KKKKPPPPBBBBB',6), entry: [5,5,'S',2], doors: [[3,3,'E',1],[8,3,'W',1]], windows: [[1,0,'N',2],[5,0,'N',2],[9,0,'N',2],[0,3,'W',2]], beams: [[10,0,1,6]] },
  library: { map: [...row('SSSSSPPPPPP',5),...row('TTTTTPPPPPP',4)], entry: [7,8,'S',2], doors: [[4,2,'E',1],[4,7,'E',1]], windows: [[1,0,'N',2],[7,0,'N',2],[10,4,'E',2],[0,2,'W',2]], beams: [[2,0,1,5]] },
  mansion: { map: [...row('KKKKTTTTBBBBB',3),...row('KKKKLLLLBBBBB',2),...row('LLLLLLLLSSSSS',4)], entry: [3,8,'S',2], doors: [[2,4,'S',1],[5,2,'S',1],[8,3,'W',1],[8,6,'W',1]], windows: [[1,0,'N',2],[10,0,'N',2],[0,6,'W',2],[12,6,'E',2]], beams: [[10,0,1,5]] },
} as const satisfies Record<string,Plan>
export type PlanId = keyof typeof plans

/** Mirrors a plan left to right (`x`) or front to back (`y`), so one drawing gives several homes. */
export function flip(plan: Plan, x: boolean, y: boolean): Plan {
  const cols = plan.map[0].length, rows = plan.map.length
  const turned: Record<Direction,Direction> = { N: y ? 'S' : 'N', S: y ? 'N' : 'S', E: x ? 'W' : 'E', W: x ? 'E' : 'W' }
  const span = ([sx,sy,side,len = 1]: Span): Span => {
    const across = 'NS'.includes(side)
    return [x ? cols - sx - (across ? len : 1) : sx, y ? rows - sy - (across ? 1 : len) : sy, turned[side], len]
  }
  const map = (y ? [...plan.map].reverse() : plan.map).map(line => x ? [...line].reverse().join('') : line)
  return { map, entry: span(plan.entry), doors: plan.doors.map(span), windows: plan.windows.map(span),
    beams: plan.beams.map(([bx,by,w,h]) => [x ? cols-bx-w : bx, y ? rows-by-h : by, w, h] as const) }
}

export type Shell = Pick<Level,'grid'|'rooms'|'blocked'|'entry'|'doors'|'windows'|'beams'>
/** `beamRooms` names the rooms that need a beam overhead; other beams are left out. */
export function shell(plan: Plan, beamRooms: string[]): Shell {
  const mask = (letters: string[]) => plan.map.map(line => [...line].map(letter => letters.includes(letter) ? 'X' : '.').join(''))
  const opening = ([x,y,side,len = 1]: Span): Opening => ({ x, y, side, len })
  const letters = [...new Set(plan.map.join(''))].filter((letter): letter is Letter => letter !== '.')
  return {
    grid: { cols: plan.map[0].length, rows: plan.map.length },
    rooms: letters.map(letter => ({ id: rooms[letter][0], label: rooms[letter][1], cells: mask([letter]) })),
    blocked: plan.map.some(line => line.includes('.')) ? mask(['.']) : [],
    entry: opening(plan.entry),
    doors: plan.doors.map((door,i) => ({ ...opening(door), id: 'd'+(i+1), movable: true, swing: 'in' as const })),
    windows: plan.windows.map((window,i) => ({ ...opening(window), id: 'w'+(i+1), movable: true })),
    beams: plan.beams.filter(([x,y]) => beamRooms.includes(rooms[plan.map[y][x] as Letter][0])).map(([x,y,w,h]) => ({ x, y, w, h })),
  }
}
