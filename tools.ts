// A strip of asphalt ties the two road brushes to the streets they draw.
const street = `
  <path fill="#719749" d="M1 33 23 23l23 10-21 11z"/>
  <path fill="#526473" d="m1 34 7-3 24 10-7 4z"/>
  <path d="m5 34 21 9" stroke="#fff1bd" stroke-width="1.4" stroke-dasharray="4 3"/>
  <path d="m8 31 24 10" stroke="#fff2da" stroke-width="1.2"/>`

const cypress = `
  <path d="M5 15v8" stroke="#985f39" stroke-width="2"/>
  <path fill="#2f6e50" d="m5 0 4 9 1 7-4 4-5-2-1-7z"/>
  <path fill="#64933e" d="m5 0 1 12-5 6-1-7z"/>`

export const icons = {
  House: `${street}
    <g transform="translate(1 11) scale(.82)">${cypress}</g>
    <path fill="#d29660" d="M10 18h29v14l-13 6-16-7z"/>
    <path fill="#ffedbf" d="M10 17l16 6v15l-16-7z"/>
    <path fill="#aa4231" d="M6 17 16 5l17 5 10 9-18 7z"/>
    <path fill="#f16f3d" d="M6 17 16 5l17 5-8 14z"/>
    <path fill="#cf5331" d="m25 24 8-14 10 9z"/>
    <path fill="#ffd9a3" d="M11 13V5l4 1v8z"/>
    <path fill="#73432c" d="M13 32v-8l5 2v8z"/>
    <path fill="#345961" d="M20 27l4 1v5l-4-1zm9 0 3-1v5l-3 1zm5-2 3-1v5l-3 1z"/>`,
  Tower: `${street}
    <g transform="translate(3 11)">${cypress}</g>
    <g transform="translate(34 16) scale(.78)">${cypress}</g>
    <path fill="#d7a26b" d="M15 13h18v21l-8 4-10-4z"/>
    <path fill="#ffecc6" d="m15 13 10 3v22l-10-4z"/>
    <path fill="#83573e" d="m13 12 12 3 10-3v3l-10 3-12-3z"/>
    <path fill="#2b625f" d="M13 12 24 1l11 11-10 4z"/>
    <path fill="#529786" d="M13 12 24 1l1 15z"/>
    <circle cx="24" cy="2" r="1.7" fill="#f6ad35"/>
    <circle cx="20" cy="23" r="4.2" fill="#fffdf0" stroke="#614b35" stroke-width="1.3"/>
    <path d="M20 20v3l2 1" stroke="#34474a" fill="none" stroke-width="1.5"/>
    <path fill="#805235" d="M18 35v-6l4 1v7zm10-15 3-1v6l-3 1zm0 8 3-1v5l-3 1z"/>`,
  Trees: `<path fill="#aac564" d="M2 37l22-6 22 5-23 9z"/><path d="M15 22v20m17-19v16" stroke="#915639" stroke-width="4"/><path fill="#286c50" d="M31 2L20 30l12 5 11-6z"/><path fill="#489456" d="M31 2L20 30l12 5z"/><path fill="#538635" d="M15 11l10 7 3 12-10 6-12-3-3-10z"/><path fill="#92ba42" d="M15 11l6 9-5 9-10 4-3-10z"/>`,
  Land: `<path fill="#b98452" d="M3 24l5-9 12-3 16 2 9 8v7l-11 9-14 2-13-5z"/><path fill="#f1c68b" d="M3 23l6-8 19-5 11 7 6 5-2 5-9 7-16 3-12-5z"/><path fill="#73a448" d="M6 23l7-7 11-9 10 5 8 12-9 7-13 2-13-5z"/><path fill="#a4c857" d="M6 23l7-7 11-9 4 10 6 6-14 4z"/><path fill="#4e8637" d="M28 17l-4-10 10 5 8 12z"/><path fill="#72847a" d="M10 30l4-6 5 1 4 7-8 1z"/><path fill="#abb5a4" d="M10 30l4-6 5 1-3 4z"/>
    <circle cx="36" cy="13" r="10" fill="#357a56" stroke="#fffae9"/>
    <path d="M36 8v10m-5-5h10" stroke="white" stroke-width="3" stroke-linecap="round"/>`,
  Water: `
    <path fill="#3499ae" d="M2 20 24 9l22 11v8L24 41 2 30z"/>
    <path fill="#55c6d4" d="M2 22 24 11l22 10-22 13z"/>
    <path fill="#be8556" d="M2 15 24 5l7 4v10L10 29l-8-4zm15 17 22-12 7 3v10L24 45l-7-4z"/>
    <path fill="#ffdb98" d="m10 18 21-9v5l-21 9zm7 18v-5l7 3v6z"/>
    <path fill="#8fba53" d="M2 15 24 5l8 4-22 10zm14 16 22-12 8 4-22 12z"/>
    <path d="m15 25 9-4m1 5 9-5" stroke="#fffdf3" stroke-width="2" stroke-linecap="round"/>`,
  Bridge: `<path fill="#60b6c0" d="M2 33l27-10 17 8-27 12z"/><path fill="#be7548" d="M4 22q13-17 30-10l10 5v14l-7 3Q29 14 20 38l-7 3-9-5z"/><path fill="#ffdaa2" d="M13 27q14-18 31-10v14l-6 2q-4-20-18 5l-7 3z"/><path fill="#ffe7bf" d="M4 22q13-17 30-10l10 5q-17-6-31 10z"/><path d="M5 22v-6Q18 0 34 7v5M14 28v-6Q29 5 44 12v5M28 13v5" stroke="#754d38" stroke-width="2.2" stroke-linecap="round" fill="none"/>`,
  Erase: `<g transform="rotate(36 24 24)"><rect x="12" y="5" width="24" height="37" rx="4" fill="#d77966"/><rect x="12" y="5" width="18" height="37" rx="4" fill="#ffa590"/><path fill="#506875" d="M12 8q0-4 4-4h16q4 0 4 4v17H12z"/><path fill="#81989e" d="M12 8q0-4 4-4h11q3 0 3 4v17H12z"/></g>`,
  Hand: `
    <path fill="#ce9259" d="m11 24 13-6 13 6v4l-13 6-13-6z"/>
    <path fill="#91b754" d="m11 24 13-6 13 6-13 6z"/>
    <g transform="translate(20 9) scale(.75)">${cypress}</g>
    <g fill="none" stroke="#3a9292" stroke-width="3.8" stroke-linecap="round">
      <path d="M4 25C0 9 27 4 39 13M44 24c4 16-25 20-36 10"/>
    </g>
    <path fill="#26676b" d="m41 6 3 14-14-3zM6 42 3 28l14 3z"/>`,
}

// Keep the labels, keyboard bindings and gesture descriptions together.
export type Tool = keyof typeof icons
type Action = { label: string; key: number; tap?: string; drag?: string }
export const actions: Record<Tool, Action> = {
  House: {
    label: 'House',
    key: 1,
    tap: 'place a house',
    drag: 'draw a street of homes',
  },
  Tower: {
    label: 'Tower',
    key: 2,
    tap: 'place a clock tower',
    drag: 'draw a road with towers',
  },
  Trees: { label: 'Plant', key: 3, tap: 'plant trees', drag: 'grow a grove' },
  Land: {
    label: 'Add land',
    key: 8,
    tap: 'add land',
    drag: 'extend the shore',
  },
  Water: {
    label: 'Dig canal',
    key: 4,
    tap: 'dig a pond',
    drag: 'cut a channel',
  },
  Bridge: { label: 'Bridge', key: 5, tap: 'connect two shores' },
  Erase: {
    label: 'Erase',
    key: 6,
    tap: 'remove a layer',
    drag: 'erase an area',
  },
  Hand: { label: 'Rotate', key: 7 },
}
