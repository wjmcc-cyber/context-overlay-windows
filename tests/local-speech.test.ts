import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { runInNewContext } from 'node:vm'
import { audioWave, LocalSpeech, maxSamples } from '../src/main/local-speech.ts'

test('local audio validates bounded mono PCM and builds an in-memory WAV', () => {
  for (const invalid of [null, '', [], new Uint8Array(3199), new Uint8Array(3201), new Uint8Array(maxSamples * 2 + 2)]) assert.throws(() => audioWave(invalid))
  const wave = audioWave(new Uint8Array(32000))
  assert.equal(wave.readUInt32LE(24), 16000)
  assert.equal(wave.readUInt16LE(22), 1)
  assert.equal(wave.readUInt32LE(40), 32000)
  assert.equal(wave.length, 32044)
})

test('missing engine and canceled jobs fail without sending audio', async () => {
  const speech = new LocalSpeech('missing-synthetic-speech')
  assert.equal(await speech.available(), false)
  const job = speech.transcribe(new Uint8Array(3200))
  speech.cancel()
  await assert.rejects(job)
})

test('worklet clips synthetic samples, flushes the final partial block and stops at five minutes', async () => {
  const source = await readFile(new URL('../src/renderer/src/notes-worklet.js', import.meta.url), 'utf8')
  let create!: () => { process(input: Float32Array[][]): boolean; port: { onmessage: () => void } }
  const output: (Int16Array | string)[] = []
  class Base { port = { postMessage: (data: Int16Array | string) => output.push(data) } }
  runInNewContext(source, { AudioWorkletProcessor: Base, registerProcessor: (_name: string, Processor: new () => ReturnType<typeof create>) => { create = () => new Processor() }, Int16Array })
  const processor = create()
  processor.process([[new Float32Array([-2,0,2])]])
  processor.port.onmessage()
  assert.deepEqual(Array.from(output[0] as Int16Array), [-32767,0,32767])
  assert.equal(output[1], 'done')
  assert.equal(processor.process([]), false)
  output.length = 0
  const bounded = create()
  const block = new Float32Array(4096)
  for (let i = 0; i < 1200; i++) if (!bounded.process([[block]])) break
  assert.equal(output.reduce((total, item) => total + (typeof item === 'string' ? 0 : item.length), 0), maxSamples)
  assert.equal(output.at(-1), 'done')
})
