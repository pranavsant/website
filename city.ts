export type Kind =
  | 'House'
  | 'Tower'
  | 'Trees'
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
    ' t21St  L',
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
export function edit(city: City, id: string, tool: Kind) {
  const next = { ...city },
    old = city[id]
  if (tool === 'Water' || tool === 'Erase') {
    if (!old) return
    if (tool === 'Water' || old[0] === 'Square') delete next[id]
    else if (old[1] > 1) next[id] = [old[0], old[1] - 1]
    else next[id] = ['Square', 1]
  } else {
    const height = old?.[0] === tool ? old[1] + 1 : 1
    if (height > (tool === 'Trees' ? 1 : tool === 'Tower' ? 4 : 7)) return
    next[id] = [tool, height]
  }
  return next
}
