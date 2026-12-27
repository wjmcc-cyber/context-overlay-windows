/* global AudioWorkletProcessor, registerProcessor */
// Mono samples are resampled by the dedicated 16 kHz AudioContext.
// Transfer a bounded block about four times per second, including the last partial block.
class NotesProcessor extends AudioWorkletProcessor {
  constructor() {
    super()
    this.block = new Int16Array(4096)
    this.used = 0
    this.total = 0
    this.closed = false
    this.port.onmessage = () => this.finish()
  }
  flush() {
    if (!this.used) return
    const samples = this.block.slice(0, this.used)
    this.port.postMessage(samples, [samples.buffer])
    this.used = 0
  }
  finish() {
    if (this.closed) return
    this.closed = true
    this.flush()
    this.port.postMessage('done')
  }
  process(inputs) {
    if (this.closed) return false
    const samples = inputs[0]?.[0]
    if (!samples) return true
    for (const sample of samples) {
      this.block[this.used++] = Math.round(Math.max(-1, Math.min(1, sample)) * 32767)
      if (this.used === this.block.length) this.flush()
      if (++this.total === 4800000) { this.finish(); return false }
    }
    return true
  }
}
registerProcessor('local-notes', NotesProcessor)
