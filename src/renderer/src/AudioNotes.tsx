import React, { useEffect, useRef, useState } from 'react'
import processorUrl from './notes-worklet.js?url&no-inline'

type Mode = 'idle' | 'starting' | 'recording' | 'paused' | 'processing'

export function AudioNotes({ open, onExcerpt }: { open: boolean; onExcerpt: (text: string) => void }): React.JSX.Element {
  const [mode, setMode] = useState<Mode>('idle')
  const [consent, setConsent] = useState(false)
  const [device, setDevice] = useState('')
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([])
  const [seconds, setSeconds] = useState(0)
  const [message, setMessage] = useState('')
  const [notes, setNotes] = useState('')
  const version = useRef(0)
  const chunks = useRef<Int16Array[]>([])
  const length = useRef(0)
  const release = useRef<() => void>(() => {})
  const flush = useRef<((pause: boolean) => void) | null>(null)
  const finishing = useRef(false)
  const panel = useRef<HTMLElement>(null)
  const active = mode === 'recording' || mode === 'starting'
  const locked = mode !== 'idle'

  function discard(reason: string): void {
    version.current++
    release.current()
    chunks.current.forEach(chunk => chunk.fill(0))
    chunks.current = []; length.current = 0; finishing.current = false
    void window.contextOverlay.cancelAudio().catch(() => {})
    setMode('idle'); setConsent(false); setSeconds(0); setMessage(reason)
  }

  useEffect(() => {
    if (!open) return
    const stop = (): void => { if (release.current !== inactive || chunks.current.length || finishing.current) discard('Audio session ended. Temporary audio discarded.') }
    const inactive = release.current
    const visibility = (): void => { if (document.hidden) stop() }
    const unsubscribe = window.contextOverlay.onAudioStop(stop)
    document.addEventListener('visibilitychange', visibility)
    window.addEventListener('pagehide', stop)
    return () => {
      unsubscribe(); document.removeEventListener('visibilitychange', visibility)
      window.removeEventListener('pagehide', stop)
      discard('')
    }
  }, [open])

  async function finish(): Promise<void> {
    if (finishing.current) return
    const request = version.current
    release.current()
    if (length.current < 1600) { discard('Too little audio. Record at least a second of speech.'); return }
    finishing.current = true; setMode('processing'); setMessage('Transcribing on this computer…')
    const pcm = new Int16Array(length.current)
    let offset = 0
    for (const chunk of chunks.current) { pcm.set(chunk, offset); offset += chunk.length; chunk.fill(0) }
    chunks.current = []; length.current = 0
    try {
      const transcript = await window.contextOverlay.transcribeAudio(new Uint8Array(pcm.buffer))
      if (request !== version.current) return
      setNotes(previous => [previous, transcript].filter(Boolean).join('\n\n'))
      discard('Local transcript ready. Review and edit before sharing.')
    } catch { if (request === version.current) discard('Local transcription failed or found no speech. Check the model and audio source.') }
    finally { pcm.fill(0) }
  }

  async function start(): Promise<void> {
    if (!consent || !open || active || finishing.current) return
    const request = ++version.current
    panel.current?.parentElement?.scrollTo({ top: 0 })
    setMode('starting'); setMessage('Checking local engine and audio access…')
    let stream: MediaStream | undefined, context: AudioContext | undefined, node: AudioWorkletNode | undefined
    let timer: ReturnType<typeof setTimeout> | undefined
    function cleanup(): void {
      clearTimeout(timer)
      if (release.current === cleanup) flush.current = null
      if (context) context.onstatechange = null
      if (node) { node.port.onmessage = null; node.port.close(); node.disconnect() }
      stream?.getTracks().forEach(track => track.stop())
      if (context && context.state !== 'closed') void context.close().catch(() => {})
      navigator.mediaDevices?.removeEventListener('devicechange', fail)
      if (release.current === cleanup) release.current = () => {}
    }
    function fail(): void {
      if (request === version.current && release.current === cleanup) discard('Recording ended. Check Windows microphone permissions, your input device and window focus.')
    }
    release.current = cleanup
    try {
      const available = await window.contextOverlay.speechAvailable()
      if (request !== version.current) return
      if (!available) { discard('Local engine missing. Put whisper-cli.exe, its DLLs and ggml-base.en.bin in %APPDATA%\\Context Overlay\\speech.'); return }
      await window.contextOverlay.armAudio(consent)
      if (request !== version.current) return
      timer = setTimeout(fail, 15000)
      stream = await navigator.mediaDevices.getUserMedia({ audio: { deviceId: device ? { exact: device } : undefined,
        channelCount: 1, echoCancellation: false, noiseSuppression: false, autoGainControl: false }, video: false })
      if (request !== version.current) { cleanup(); return }
      const track = stream.getAudioTracks()[0]
      if (!track || track.readyState !== 'live' || track.muted) throw new Error()
      track.onended = fail; track.onmute = fail
      navigator.mediaDevices.addEventListener('devicechange', fail)
      context = new AudioContext({ sampleRate: 16000 })
      if (context.sampleRate !== 16000) throw new Error()
      await context.audioWorklet.addModule(processorUrl)
      if (request !== version.current) { cleanup(); return }
      node = new AudioWorkletNode(context, 'local-notes', { channelCount: 1, channelCountMode: 'explicit' })
      node.onprocessorerror = fail
      let pausing = false
      flush.current = pause => {
        if (!node || !flush.current) return
        flush.current = null
        pausing = pause
        clearTimeout(timer)
        timer = setTimeout(fail, 1500)
        node.port.postMessage('finish')
        track.onended = null; track.onmute = null; track.stop()
      }
      node.port.onmessage = event => {
        if (request !== version.current || release.current !== cleanup) return
        if (event.data === 'done') {
          if (pausing && length.current < 4800000) { cleanup(); setMode('paused'); setMessage('Device released. Resume or stop to transcribe.') }
          else void finish()
          return
        }
        const block = event.data
        if (!(block instanceof Int16Array) || block.length > 4096) { fail(); return }
        const part = block.subarray(0, 4800000 - length.current)
        chunks.current.push(part); length.current += part.length
        setSeconds(Math.floor(length.current / 16000))
        if (length.current >= 4800000) void finish()
      }
      const source = context.createMediaStreamSource(stream)
      source.connect(node).connect(context.destination)
      context.onstatechange = () => { if (context?.state === 'suspended' && release.current === cleanup) fail() }
      await context.resume()
      if (request !== version.current || release.current !== cleanup) { cleanup(); return }
      clearTimeout(timer)
      timer = setTimeout(() => flush.current?.(false), 300000 - length.current / 16)
      setMode('recording'); setMessage(track.label || 'Windows audio input')
    } catch { cleanup(); if (request === version.current) discard('Unable to record. Keep settings focused at 90% opacity or higher and check Windows microphone access.') }
  }

  return <section ref={panel} className="capture-settings notes-panel" data-active={active} data-mode={mode} aria-label="Local audio notes">
    <h2>Audio notes</h2>
    <p>Local English transcription requires whisper.cpp. Closing settings or switching windows discards unfinished audio. Copying a transcript puts it on the Windows clipboard.</p>
    <p>One input at a time, up to five minutes. For system sound choose an enabled Stereo Mix or loopback input. Keep settings in focus. Pausing releases the device.</p>
    <select disabled={locked} aria-label="Audio input" value={device} onChange={event => setDevice(event.currentTarget.value)}>
      <option value="">Default Windows recording input</option>
      {devices.map((item,index) => <option key={item.deviceId} value={item.deviceId}>{item.label || 'Input ' + (index + 1)}</option>)}
    </select>
    <button disabled={locked} onClick={() => { void navigator.mediaDevices.enumerateDevices().then(items => {
      setDevices(items.filter(item => item.kind === 'audioinput' && item.deviceId && item.deviceId !== 'default'))
      setMessage('Windows may hide input names until microphone access is granted.')
    }).catch(() => setMessage('Audio inputs unavailable.')) }}>Refresh inputs</button>
    <label><input type="checkbox" checked={consent} disabled={locked} onChange={event => setConsent(event.currentTarget.checked)} />I have consent from everyone involved to record this audio.</label>
    <div className="notes-controls">
      <strong role="status">{mode === 'starting' ? 'Starting…' : active ? '● Recording' : mode === 'paused' ? 'Paused' : mode === 'processing' ? 'Transcribing' : 'Off'} · {seconds}s</strong>
      <button disabled={!open || !consent || active || finishing.current} onClick={() => { void start() }}>{mode === 'paused' ? 'Resume' : 'Start'}</button>
      <button disabled={mode !== 'recording'} onClick={() => flush.current?.(true)}>Pause</button>
      <button disabled={mode !== 'recording' && mode !== 'paused'} onClick={() => { if (mode === 'paused') void finish(); else flush.current?.(false) }}>Stop</button>
      {locked && <button onClick={() => discard('Session discarded.')}>Discard</button>}
    </div>
    <p role="status">{open ? message : 'Use at least 90% opacity to record.'}</p>
    {notes && <>
      <label htmlFor="local-transcript">Review transcript and edit context</label>
      <textarea id="local-transcript" rows={6} disabled={locked} value={notes} onChange={event => setNotes(event.currentTarget.value)} />
      <button disabled={locked} onClick={() => {
        const input = document.querySelector<HTMLTextAreaElement>('#local-transcript')!
        const passage = notes.slice(input.selectionStart, input.selectionEnd).trim()
        if (!passage || passage.length > 12000) { setMessage('Select 1–12,000 reviewed characters in the transcript first.'); return }
        onExcerpt(passage); setMessage('Excerpt added to the local session draft below.')
      }}>Add selected excerpt to session</button>
      <button disabled={locked} onClick={() => { void window.contextOverlay.copyTranscript(notes).then(() => setMessage('Copied. Paste into ChatGPT and review before sending.')).catch(() => setMessage('Select the transcript and press Ctrl+C.')) }}>Copy for manual sharing</button>
      <button disabled={locked} onClick={() => { setNotes(''); setMessage('Transcript cleared.') }}>Clear transcript</button>
    </>}
  </section>
}
