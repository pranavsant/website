if (document.createElement('canvas').getContext('webgl2')) {
  import('./main')
} else {
  document.getElementById('fallback')!.hidden = false
}
