import { spawn } from 'node:child_process'
import type { ChildProcessWithoutNullStreams } from 'node:child_process'
import { stat } from 'node:fs/promises'
import { join } from 'node:path'

export const maxSamples = 16_000 * 300

export function audioWave(input: unknown): Buffer {
  if (!(input instanceof Uint8Array) || input.byteLength < 3200 || input.byteLength > maxSamples * 2 || input.byteLength % 2) {
    throw new Error('Expected 0.1 to 300 seconds of mono PCM16.')
  }
  const wave = Buffer.alloc(44 + input.byteLength)
  wave.write('RIFF'); wave.writeUInt32LE(wave.length - 8, 4)
  wave.write('WAVEfmt ', 8); wave.writeUInt32LE(16, 16)
  wave.writeUInt16LE(1, 20); wave.writeUInt16LE(1, 22)
  wave.writeUInt32LE(16000, 24); wave.writeUInt32LE(32000, 28)
  wave.writeUInt16LE(2, 32); wave.writeUInt16LE(16, 34)
  wave.write('data', 36); wave.writeUInt32LE(input.byteLength, 40)
  wave.set(input, 44)
  return wave
}

export class LocalSpeech {
  private directory: string
  private worker?: ChildProcessWithoutNullStreams
  private version = 0

  constructor(directory: string) { this.directory = directory }

  async available(): Promise<boolean> {
    try {
      const [cli, model] = await Promise.all(['whisper-cli.exe', 'ggml-base.en.bin'].map(name => stat(join(this.directory, name))))
      return cli.isFile() && cli.size > 0 && model.isFile() && model.size > 0
    } catch { return false }
  }

  cancel(): void {
    this.version++
    this.worker?.kill()
  }

  async transcribe(input: unknown): Promise<string> {
    const version = this.version
    const wave = audioWave(input)
    try {
      if (this.worker || !await this.available() || this.worker || version !== this.version) throw new Error('Local engine unavailable.')
      const worker = this.worker = spawn(join(this.directory, 'whisper-cli.exe'),
        ['-m', join(this.directory, 'ggml-base.en.bin'), '-nt', '-np', '-f', '-'],
        { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] })
      worker.stderr.resume()
      worker.stdin.on('error', () => {})
      try {
        return await new Promise<string>((resolve, reject) => {
          let output = '', failed = false
          const abort = (): void => { failed = true; worker.kill() }
          const timer = setTimeout(abort, 120_000)
          worker.stdout.setEncoding('utf8')
          worker.stdout.on('data', chunk => {
            if (failed) return
            if (output.length + chunk.length > 64000) { abort(); return }
            output += chunk
          })
          worker.once('error', () => { failed = true })
          worker.once('close', code => {
            clearTimeout(timer)
            if (failed || code !== 0 || version !== this.version || !output.trim()) reject(new Error('Local transcription failed or found no speech.'))
            else resolve(output.trim())
          })
          worker.stdin.end(wave)
        })
      } finally { this.worker = undefined }
    } finally { wave.fill(0) }
  }
}
