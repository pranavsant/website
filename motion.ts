// Animation time is the time displayed on the last rendered frame. Restart
// the wall-clock interval on release, even if no frames ran during the drag.
export class WorldClock {
  time = 0
  paused = false
  private last = 0
  setPaused(paused: boolean, now: number) {
    if (this.paused === paused) return
    this.paused = paused
    this.last = now
  }
  tick(now: number) {
    const elapsed = this.paused ? 0 : Math.max(0, now - this.last)
    this.last = Math.max(now, this.last)
    this.time += elapsed
    return elapsed
  }
}
export const world = new WorldClock()
