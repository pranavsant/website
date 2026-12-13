import '@fontsource-variable/dm-sans/index.css'
import '@fontsource-variable/roboto-slab/index.css'
import './style.css'

if (document.createElement('canvas').getContext('webgl2')) {
  import('./main')
} else {
  document.getElementById('fallback')!.hidden = false
}
