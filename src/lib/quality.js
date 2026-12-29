// Picks the drawing resolution from the time between frames. A browser can cap the frame rate itself
// (battery saver, for example), so a lower resolution is kept only when it really makes frames faster.
export class Quality {
  constructor(top) { this.top = this.value = top; this.gaps = []; this.before = 0; this.held = 0; this.good = 0; }

  // While the camera travels nothing is judged or changed: a new resolution in the middle of a flight shows as a flicker.
  rest() { this.gaps.length = 0; }

  // Takes the milliseconds since the last frame. Returns true when the resolution should change.
  frame(gap) {
    if (gap > 250) { this.gaps.length = 0; return false; }   // the page was hidden or busy
    this.gaps.push(gap);
    if (this.gaps.length < 30) return false;
    const mid = this.gaps.sort((a, b) => a - b)[15], was = this.value;
    this.gaps.length = 0;
    if (this.before) {                                       // judge the last reduction
      const helped = mid < this.before * 0.85;
      if (!helped) { this.value = this.from; this.held = mid; }
      this.before = 0;
      if (!helped) return true;
    }
    if (mid > 20) {
      this.good = 0;
      if (this.value > 0.6 && !(this.held && mid < this.held * 1.4)) { if (this.rose) { this.rose = false; this.top = Math.max(0.6, this.value * 0.7); }   // more detail was tried and was too much: stay below it
        this.before = mid; this.from = this.value; this.value = Math.max(0.6, this.value * 0.7); }
    } else if (mid < 18 && this.value < this.top && ++this.good > 40) {   // smooth for a long while: try more detail
      this.good = 0; this.held = 0; this.rose = true; this.value = Math.min(this.top, this.value / 0.7);
    }
    return this.value !== was;
  }
}
