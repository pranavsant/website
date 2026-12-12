import '@fontsource-variable/dm-sans/index.css'
import '@fontsource/dm-serif-display/latin-400.css'
import './style.css'

if (document.createElement('canvas').getContext('webgl2')) {
  import('./main')
} else {
  document.getElementById('fallback')!.hidden = false
}
