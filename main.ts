import { chime, toggleSound } from './sound'
import {
  createIcons,
  Undo2,
  Redo2,
  RotateCcw,
  Sun,
  Moon,
  Sunset,
  ArrowUpLeft,
  Hand,
  Timer,
  Camera,
  Volume2,
  VolumeX,
  ArrowUpRight,
  X,
  CircleHelp,
  MousePointer2,
  MoveHorizontal,
  ZoomIn,
} from 'lucide'
import { frameCity, draw, renderer, hide, home, lighting } from './scene'
import { attachGestures } from './gestures'
import { initial, type City, type Kind } from './city'
import { icons } from './tools'

const tips: Record<string, string> = {
  House:
    'Click for a house. Hold, then drag to draw or extend a residential road (1)',
  Tower:
    'Click for a clock tower. Hold, then drag for a road with towers and gardens (2)',
  Trees: 'Click to plant. Hold, then drag to grow a grove (3)',
  Land: 'Click to add land. Hold, then drag to extend the shore (8)',
  Water: 'Click to dig. Hold, then drag to cut a channel (4)',
  Bridge: 'Click the water between two shores to bridge them (5)',
  Erase: 'Click to remove a layer. Hold, then drag to erase an area (6)',
}
const button = (id: string, title: string, icon: string) =>
  `<button id="${id}" title="${title}" aria-label="${title}"><i data-lucide="${icon}"></i></button>`
document.body.insertAdjacentHTML(
  'beforeend',
  `
<nav>
<button id="about">About me <i data-lucide="arrow-up-right"></i></button>
${button('sound', 'Turn sound on', 'volume-x')}
${button('help', 'How to play', 'circle-help')}
</nav>
<div id="level" role="status"></div>
<div id="build-guide" role="status" hidden></div>
<div id="hold" aria-hidden="true"><svg viewBox="0 0 40 40" fill="none"><circle cx="20" cy="20" r="17"/><circle cx="20" cy="20" r="17" pathLength="1"/></svg></div>
<div id="brush" class="panel" role="group" aria-label="Brush size" hidden>
<span>Brush size</span>
${['Small', 'Medium', 'Large'].map((name, i) => `<button aria-label="${name} brush" title="${name} brush" aria-pressed="${i === 0}"><i style="width:${8 + i * 5}px"></i></button>`).join('')}
</div>
<div id="hint"><span><i data-lucide="mouse-pointer-2"></i><span id="click-hint"></span></span><span><i data-lucide="move-horizontal"></i>Drag to rotate</span><span><i data-lucide="timer"></i><span id="paint-hint"></span></span><span><i data-lucide="zoom-in"></i>Scroll to zoom</span></div>
<div class="panel" id="palette" role="group" aria-label="Building tools">${Object.entries(
    icons,
  )
    .map(
      ([tool, svg], i) =>
        `<button aria-pressed="${!i}" data-tool="${tool}" title="${tips[tool]}"><svg aria-hidden="true" viewBox="0 0 48 48">${svg}</svg>${tool}</button>`,
    )
    .join(
      '',
    )}<button data-tool="Hand" aria-pressed="false" title="Explore without editing (7)"><i data-lucide="hand"></i>Hand</button></div>
<div class="panel" id="history">${button('undo', 'Undo', 'undo-2')}${button('redo', 'Redo', 'redo-2')}<b></b>${button('reset', 'Restore starting city', 'rotate-ccw')}</div>
${button('center', 'Show introduction and return to the starting view (H)', 'arrow-up-left')}
<div class="panel" id="view">${button('light', 'Switch to sunset', 'sun')}<b></b>${button('photo', 'Download city as PNG', 'camera')}</div>
<div role="status" id="toast"></div>
<dialog aria-labelledby="title">${button('close', 'Close', 'x')}<article></article></dialog>`,
)
const $ = (id: string) => document.getElementById(id)!
const refresh = () =>
  createIcons({
    icons: {
      Undo2,
      Redo2,
      RotateCcw,
      Sun,
      Moon,
      Sunset,
      ArrowUpLeft,
      Hand,
      Timer,
      Camera,
      Volume2,
      VolumeX,
      ArrowUpRight,
      X,
      CircleHelp,
      MousePointer2,
      MoveHorizontal,
      ZoomIn,
    },
  })
refresh()
const canvas = renderer.domElement
canvas.setAttribute(
  'aria-label',
  'Interactive coastal city. Open How to play for controls.',
)
const storage = 'pranav.coast.v1'
let city = initial(),
  tool: Kind | 'Hand' = 'House',
  phase = 0
let timer = 0
function toast(message: string) {
  $('toast').textContent = message
  $('toast').classList.add('show')
  clearTimeout(timer)
  timer = window.setTimeout(() => $('toast').classList.remove('show'), 2000)
}
try {
  const saved = localStorage.getItem(storage)
  if (saved) city = JSON.parse(saved)
  draw(city)
} catch {
  city = initial()
  draw(city)
}
frameCity(city, false)
const past: City[] = [],
  future: City[] = []
const undo = $('undo') as HTMLButtonElement,
  redo = $('redo') as HTMLButtonElement
undo.disabled = redo.disabled = true
function apply(next: City, id?: string) {
  city = next
  draw(next, id)
  frameCity(next)
  undo.disabled = !past.length
  redo.disabled = !future.length
  try {
    localStorage.setItem(storage, JSON.stringify(city))
  } catch {
    toast('Storage unavailable. Changes last until reload.')
  }
}
function commit(next: City, id?: string) {
  past.push(city)
  if (past.length > 100) past.shift()
  future.length = 0
  apply(next, id)
}
undo.onclick = () => {
  clearGesture()
  if (past.length) {
    future.push(city)
    apply(past.pop()!)
  }
}
redo.onclick = () => {
  clearGesture()
  if (future.length) {
    past.push(city)
    apply(future.pop()!)
  }
}
$('reset').onclick = () => {
  clearGesture()
  commit(initial())
  recenter()
  toast('Starting city restored · Undo to go back')
}
function toggle(id: string, label: string, icon: string) {
  const b = $(id)
  b.title = label
  b.setAttribute('aria-label', label)
  b.innerHTML = '<i data-lucide="' + icon + '"></i>'
  refresh()
}
function recenter() {
  clearGesture()
  document.body.classList.remove('exploring')
  hide()
  home()
}
$('center').onclick = recenter
const times = ['day', 'sunset', 'night'] as const
$('light').onclick = () => {
  phase = (phase + 1) % times.length
  lighting(times[phase])
  document.body.classList.toggle('night', times[phase] === 'night')
  document.body.classList.toggle('sunset', times[phase] === 'sunset')
  toggle(
    'light',
    'Switch to ' + times[(phase + 1) % times.length],
    ['sun', 'sunset', 'moon'][phase],
  )
}
$('sound').onclick = () => {
  const sound = toggleSound()
  toggle(
    'sound',
    sound ? 'Mute sound' : 'Turn sound on',
    sound ? 'volume-2' : 'volume-x',
  )
}
$('photo').onclick = () => {
  hide()
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      const link = document.createElement('a')
      link.download = 'my-coastal-city.png'
      link.href = canvas.toDataURL()
      link.click()
    }),
  )
}
const dialog = document.querySelector('dialog')!
function modal(title: string, copy: string) {
  dialog.querySelector('article')!.innerHTML =
    '<h2 id="title">' + title + '</h2>' + copy
  dialog.showModal()
}
$('about').onclick = () =>
  modal(
    'I’m Pranav',
    `<p>I study EECS at UC Berkeley.</p>
    <p>Here's an island where you can build your own city.</p>
    <a href="https://github.com/pranavsant/website" target="_blank" rel="noopener noreferrer">GitHub <span aria-hidden="true">↗</span></a>`,
  )
$('help').onclick = () =>
  modal(
    'Build your coast',
    `<p>Tap with <strong>House</strong> or <strong>Tower</strong> to place one building. Tap a matching roof to add a floor. Houses cycle through 7 levels and towers through 4.</p>
    <p><strong>Draw a road.</strong> Hold on open land or water until the first lot appears, then drag. House adds homes, gardens and squares. Tower spaces out clock towers with gardens and plazas. If another tower is too close, drag farther away or tap to place just one tower.</p>
    <p><strong>Extend a road.</strong> Hold either tool at a road end, then drag outward. Undo removes just the last stroke. On a narrow shore, widen the bank with Land first.</p>
    <p>Hold, then drag with <strong>Land</strong> to grow an island or <strong>Trees</strong> to plant a grove. Start near the shore to join it. <strong>Water</strong> cuts channels, even through buildings. <strong>Erase</strong> removes one layer per pass. Use the dots or [ and ] to change brush size.</p>
    <p>Tap the water between two shores with <strong>Bridge</strong> to span a gap of up to five tiles.</p><p>Drag to rotate. Choose <strong>Hand</strong> to explore without editing. Right-drag and Space-drag always rotate. The scene pauses while you rotate and resumes when you let go. Turn on sound to hear the waves. Scroll or pinch to zoom.</p><p>Press 8 for Land, 1–7 for the other tools, Z to undo, Y to redo and H to fit the whole city in view.</p>`,
  )
$('close').onclick = () => dialog.close()
dialog.onclick = (e) => {
  if (e.target === dialog) dialog.close()
}
const sizes: Partial<Record<Kind | 'Hand', number>> = {
  Land: 1,
  Trees: 0,
  Erase: 0,
  Water: 0,
}
const brushButtons = [
  ...document.querySelectorAll<HTMLButtonElement>('#brush button'),
]
function selectSize(index: number) {
  if (sizes[tool] === undefined) return
  const size = Math.max(0, Math.min(index, 2))
  sizes[tool] = size
  brushButtons.forEach((b, i) =>
    b.setAttribute('aria-pressed', String(i === size)),
  )
  hide()
}
brushButtons.forEach((b, i) => (b.onclick = () => selectSize(i)))
const brushActions: Partial<Record<Kind, string>> = {
  Trees: 'plant trees',
  Land: 'add land',
  Water: 'cut a channel',
  Erase: 'erase',
}
function showToolHint() {
  if (tool === 'Hand') return
  const action = brushActions[tool]
  if (action) {
    $('brush').querySelector('span')!.textContent =
      'Hold, then drag to ' + action
    return
  }
  const tower = tool === 'Tower'
  const building = tower ? 'a tower' : 'a house'
  $('click-hint').textContent =
    tool === 'Bridge' ? 'Click a gap to bridge it' : 'Click for ' + building
  $('paint-hint').textContent = 'Hold, then drag to draw or extend a road'
  $('hint').dataset.mobile =
    'Tap for ' + building + ' · Drag to rotate · Hold + drag for roads'
}
showToolHint()
const buttons = [...document.querySelectorAll<HTMLButtonElement>('[data-tool]')]
buttons.forEach(
  (b) =>
    (b.onclick = () => {
      clearGesture()
      tool = b.dataset.tool as typeof tool
      document.body.classList.toggle('hand', tool === 'Hand')
      document.body.classList.toggle('bridge', tool === 'Bridge')
      showToolHint()
      const size = sizes[tool]
      $('brush').hidden = size === undefined
      if (size !== undefined) selectSize(size)
      hide()
      buttons.forEach((el) => el.setAttribute('aria-pressed', String(el === b)))
    }),
)
window.addEventListener('keydown', (e) => {
  if (dialog.open || e.altKey) return
  const k = e.key.toLowerCase()
  if (k === 'z' || k === 'y') {
    e.preventDefault()
    ;(k === 'y' || e.shiftKey ? redo : undo).click()
  } else if (!e.metaKey && !e.ctrlKey) {
    if (k === 'h') recenter()
    if (k === '[' || k === ']')
      selectSize((sizes[tool] ?? 0) + (k === ']' ? 1 : -1))
    const shortcut = [
      'House',
      'Tower',
      'Trees',
      'Water',
      'Bridge',
      'Erase',
      'Hand',
      'Land',
    ][+k - 1]
    if (shortcut) buttons.find((b) => b.dataset.tool === shortcut)?.click()
  }
})

const clearGesture = attachGestures(
  () => ({ city, tool, size: sizes[tool] ?? 0 }),
  (next, id) => {
    commit(next, id)
    chime(id ? next[id]?.[1] : 0)
  },
  toast,
)
