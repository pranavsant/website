export type Kind =
  | 'House'
  | 'Tower'
  | 'Trees'
  | 'Bridge'
  | 'Water'
  | 'Erase'
  | 'Beacon'
  | 'Square'
export type City = Record<string, [Kind, number]>
export const key = (x: number, z: number) => x + ',' + z
export function initial() {
  const city: City = {}
  const plan = [
    '  t23t   ',
    ' t2t432t ',
    't22C3t22 ',
    ' 1tS2S1t ',
    ' t21StBBL',
    '   t1t   ',
  ]
  plan.forEach((line, j) =>
    [...line].forEach((v, i) => {
      if (v != ' ')
        city[key(i - 4, j - 2)] = [
          v == 't'
            ? 'Trees'
            : v == 'C'
              ? 'Tower'
              : v == 'B'
                ? 'Bridge'
                : v == 'L'
                  ? 'Beacon'
                  : v == 'S'
                    ? 'Square'
                    : 'House',
          +v || 1,
        ]
    }),
  )
  return city
}
// Bridge tiles store their axis in the second field (1 = east-west, 2 = north-south).
// A pier on the same axis can serve as the landing of a new span.
export function crossing(city: City, id: string) {
  if (city[id]) return
  const [x, z] = id.split(',').map(Number)
  const limit = 5
  let best: { axis: number; cells: string[] } | undefined
  for (const axis of [1, 2]) {
    const at = (i: number) => (axis === 1 ? key(x + i, z) : key(x, z + i))
    const shore = (step: number) => {
      for (let d = 1; d <= limit; d++) {
        const tile = city[at(d * step)]
        if (tile) return tile[0] !== 'Bridge' || tile[1] === axis ? d : Infinity
      }
      return Infinity
    }
    const left = shore(-1)
    const length = left + shore(1) - 1
    if (length > limit || length >= (best?.cells.length ?? Infinity)) continue
    best = { axis, cells: Array.from({ length }, (_, i) => at(i + 1 - left)) }
  }
  return best
}

export function edit(city: City, id: string, tool: Kind) {
  const next = { ...city },
    old = city[id]
  if (tool === 'Bridge') {
    const span = crossing(city, id)
    if (!span) return
    for (const cell of span.cells) next[cell] = ['Bridge', span.axis]
  } else if (tool === 'Water' || tool === 'Erase') {
    if (!old) return
    if (tool === 'Water' || old[0] === 'Square' || old[0] === 'Bridge')
      delete next[id]
    else if (old[1] > 1) next[id] = [old[0], old[1] - 1]
    else next[id] = ['Square', 1]
  } else {
    const height = old?.[0] === tool ? old[1] + 1 : 1
    if (height > (tool === 'Trees' ? 1 : tool === 'Tower' ? 4 : 7)) return
    next[id] = [tool, height]
  }
  return next
}
