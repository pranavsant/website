let audio: AudioContext | undefined
let enabled = false

// Filtered surf with slow, overlapping swells. The soundscape has no
// network requests and the context is only created by the sound button.
function ambience(ctx: AudioContext) {
  const buffer = ctx.createBuffer(1, ctx.sampleRate * 6, ctx.sampleRate)
  const samples = buffer.getChannelData(0)
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1
  const noise = ctx.createBufferSource()
  noise.buffer = buffer
  noise.loop = true
  for (const [hz, period, volume] of [
    [450, 8, 0.048],
    [1350, 5.1, 0.013],
  ]) {
    const filter = ctx.createBiquadFilter(),
      gain = ctx.createGain()
    filter.type = 'lowpass'
    filter.frequency.value = hz
    gain.gain.value = volume
    const swell = ctx.createOscillator(),
      depth = ctx.createGain()
    swell.frequency.value = 1 / period
    depth.gain.value = volume * 0.65
    swell.connect(depth).connect(gain.gain)
    swell.start()
    noise.connect(filter).connect(gain).connect(ctx.destination)
  }
  noise.start()
}
export function pauseSound(paused: boolean) {
  if (!audio) return
  if (paused || !enabled) void audio.suspend()
  else void audio.resume()
}
export function toggleSound() {
  enabled = !enabled
  if (enabled && !audio) {
    audio = new AudioContext()
    ambience(audio)
  }
  pauseSound(false)
  if (enabled) chime()
  return enabled
}
export function chime(n = 0) {
  if (!enabled || !audio) return
  const o = audio.createOscillator(),
    g = audio.createGain(),
    t = audio.currentTime
  o.frequency.value = [392, 523, 659, 784, 880][n % 5]
  g.gain.setValueAtTime(0.075, t)
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.36)
  o.connect(g).connect(audio.destination)
  o.start()
  o.stop(t + 0.4)
}
