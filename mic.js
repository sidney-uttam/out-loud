// Hands microphone samples to the page in 1/20 second pieces.
registerProcessor("mic", class extends AudioWorkletProcessor {
  constructor() { super(); this.n = Math.round(sampleRate / 20); this.b = new Float32Array(this.n); this.i = 0; }
  process(inputs) {
    const c = inputs[0][0];
    if (c) for (let k = 0; k < c.length; k++) {
      this.b[this.i++] = c[k];
      if (this.i === this.n) { this.port.postMessage(this.b, [this.b.buffer]); this.b = new Float32Array(this.n); this.i = 0; }
    }
    return true;
  }
});
