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
import { initial, type City } from './city'
import { actions, icons, type Tool } from './tools'

const tools = Object.keys(actions) as Tool[]
function toolButton(tool: Tool) {
  const { key, label, tap, drag } = actions[tool]
  const description = tap
    ? 'Tap to ' + tap + (drag ? '. Hold, then drag to ' + drag : '')
    : 'Drag to rotate or tilt without editing'
  const [verb, noun] = label.split(' ')
  const caption = noun
    ? `<span><span class="verb">${verb} </span>${noun}</span>`
    : label
  return `<button aria-pressed="${tool === 'House'}" data-tool="${tool}" aria-label="${label}" aria-keyshortcuts="${key}" aria-description="${description}"><svg aria-hidden="true" viewBox="0 0 48 48">${icons[tool]}</svg>${caption}</button>`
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
<div id="hint">
  <kbd></kbd>
  <span id="tap"><i data-lucide="mouse-pointer-2"></i><span id="click-hint"></span></span>
  <span class="camera"><i data-lucide="move-horizontal"></i>Drag to rotate</span>
  <span id="paint"><i data-lucide="timer"></i><span id="paint-hint"></span></span>
  <span class="camera"><i data-lucide="zoom-in"></i>Scroll to zoom</span>
</div>
<div class="panel" id="palette" role="group" aria-label="Building tools">${tools.map(toolButton).join('')}</div>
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
  tool: Tool = 'House',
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
    `<p>Tap with <strong>House</strong> or <strong>Tower</strong> to place one building. Tap a gap with <strong>House</strong> to fit a smaller cottage. Tap a matching roof to add a floor. Houses cycle through 7 levels and towers through 4.</p>
    <p><strong>Draw a road.</strong> Hold on open land or water until the first lot appears, then drag. House adds homes, gardens and squares. Tower spaces out clock towers with gardens and plazas. If another tower is too close, drag farther away or tap to place just one tower.</p>
    <p><strong>Extend a road.</strong> Hold either tool at a road end, then drag outward. Undo removes just the last stroke. On a narrow shore, widen the bank with Add land first.</p>
    <p>Hold, then drag with <strong>Add land</strong> to grow an island or <strong>Plant</strong> to grow a grove. Start near the shore to join it. <strong>Dig canal</strong> cuts channels, even through buildings. <strong>Erase</strong> removes one layer per pass. Use the dots or [ and ] to change brush size.</p>
    <p>Tap the water between two shores with <strong>Bridge</strong> to span a gap of up to five tiles.</p><p>Drag to rotate. Choose <strong>Rotate</strong> to explore without editing. Right-drag and Space-drag always rotate. The scene pauses while you rotate and resumes when you let go. Turn on sound to hear the waves. Scroll or pinch to zoom.</p><p>Press 8 for Add land, 1–7 for the other tools, Z to undo, Y to redo and H to fit the whole city in view.</p>`,
  )
$('close').onclick = () => dialog.close()
dialog.onclick = (e) => {
  if (e.target === dialog) dialog.close()
}
const sizes: Partial<Record<Tool, number>> = {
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
const hint = $('hint')
function showToolHint(name = tool, preview = false) {
  const { tap, drag, key } = actions[name]
  hint.classList.toggle('preview', preview)
  hint.classList.toggle('rotate', name === 'Hand')
  hint.querySelector('kbd')!.textContent = String(key)
  $('tap').hidden = !tap
  $('paint').hidden = !drag
  $('click-hint').textContent = tap ? 'Click to ' + tap : ''
  $('paint-hint').textContent = drag ? 'Hold, then drag to ' + drag : ''
  hint.dataset.mobile =
    !preview && (name === 'House' || name === 'Tower')
      ? 'Tap for a ' +
        name.toLowerCase() +
        ' · Drag to rotate · Hold + drag for roads'
      : tap
        ? 'Tap to ' +
          tap +
          (drag ? ' · Hold + drag to ' + drag : ' · Drag to rotate')
        : 'Drag to rotate or tilt · Pinch to zoom'
}

function selectTool(name: Tool) {
  clearGesture()
  tool = name
  document.body.classList.toggle('hand', tool === 'Hand')
  const size = sizes[tool]
  $('brush').hidden = size === undefined
  if (size !== undefined) {
    selectSize(size)
    $('brush').querySelector('span')!.textContent =
      'Hold, then drag to ' + actions[tool].drag
  }
  showToolHint(tool, size === undefined)
  hide()
  buttons.forEach((b) =>
    b.setAttribute('aria-pressed', String(b.dataset.tool === tool)),
  )
}

showToolHint()
const buttons = [...document.querySelectorAll<HTMLButtonElement>('[data-tool]')]
for (const button of buttons) {
  const name = button.dataset.tool as Tool
  button.onclick = () => selectTool(name)
  button.onpointerenter = (e: PointerEvent) => {
    if (e.pointerType === 'mouse')
      showToolHint(name, name !== tool || sizes[tool] === undefined)
  }
  button.onfocus = () => {
    if (button.matches(':focus-visible')) showToolHint(name, true)
  }
  button.onblur = () => showToolHint()
}
$('palette').onpointerleave = (e) => {
  if (e.pointerType === 'mouse') showToolHint()
}
canvas.addEventListener('pointerdown', () => showToolHint())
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
    const shortcut = tools.find((name) => actions[name].key === Number(k))
    if (shortcut) selectTool(shortcut)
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
