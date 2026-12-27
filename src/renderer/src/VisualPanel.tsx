import React, { useEffect, useRef, useState } from 'react'
import type { AllowedApp } from '../../shared/windows-assist'

export function VisualPanel({ apps }: { apps: AllowedApp[] }): React.JSX.Element {
  const [path, setPath] = useState('')
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  const [ready, setReady] = useState(false)
  const [box, setBox] = useState<number[] | null>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const start = useRef<number[] | null>(null)
  const version = useRef(0)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const target = apps.find(app => app.path === path)
  function clear(): void {
    version.current++
    clearTimeout(timer.current)
    start.current = null
    if (canvas.current) canvas.current.width = 0
    void window.contextOverlay.cancelWindowPreview().catch(() => {})
  }
  useEffect(() => () => clear(), [target?.path])
  function cancel(): void {
    clear(); setReady(false); setBusy(false); setBox(null); setStatus('Preview discarded.')
  }
  async function capture(request: number): Promise<void> {
    try {
      const image = new Image()
      image.src = await window.contextOverlay.previewWindow(path)
      await image.decode()
      const surface = canvas.current
      if (!surface || request !== version.current) return
      surface.width = image.naturalWidth; surface.height = image.naturalHeight
      const context = surface.getContext('2d')
      if (!context) throw new Error()
      context.drawImage(image, 0, 0)
      setReady(true); setStatus('Local preview. Drag a rectangle to crop or cover sensitive text.')
    } catch {
      if (request === version.current) setStatus('Capture unavailable. Keep the chosen app active and check window permissions.')
    } finally { if (request === version.current) setBusy(false) }
  }
  function point(event: React.PointerEvent<HTMLCanvasElement>): number[] {
    const surface = event.currentTarget
    const rect = surface.getBoundingClientRect()
    return [Math.round(Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width)) * surface.width),
      Math.round(Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height)) * surface.height)]
  }
  function apply(crop: boolean): void {
    const surface = canvas.current
    if (!surface || !box) return
    const [x,y,width,height] = box
    const context = surface.getContext('2d')!
    if (crop) {
      const pixels = context.getImageData(x,y,width,height)
      surface.width = width; surface.height = height
      context.putImageData(pixels,0,0)
    } else {
      context.fillStyle = '#000'; context.fillRect(x,y,width,height)
    }
    setBox(null); setStatus('Preview updated. Only the visible result will be copied.')
  }
  async function copy(): Promise<void> {
    if (!canvas.current || box) return
    const request = version.current
    try {
      await window.contextOverlay.copyWindowPreview(canvas.current.toDataURL('image/png'))
      if (request !== version.current) return
      cancel(); setStatus('Image copied. Close settings, paste with Ctrl+V in ChatGPT, add your question and click Send. The image stays on your Windows clipboard until replaced or cleared.')
    } catch { setStatus('Copy failed. Try cropping to a smaller area.') }
  }
  return <section className="capture-settings" aria-label="Visual context">
    <h2>Visual context</h2>
    <p>Choose an allowed app below, then switch to its window within 4 seconds and keep it active. This takes one local image. Automatic selections and OCR are separate.</p>
    <select aria-label="Window to capture" disabled={busy || ready} value={target?.path || ''} onChange={event => setPath(event.currentTarget.value)}>
      <option value="">Choose an allowed app</option>
      {apps.map(app => <option key={app.path} value={app.path}>{app.name}</option>)}
    </select>
    <button type="button" disabled={!target || ready || busy} onClick={() => {
      const request = ++version.current
      setBusy(true); setStatus('Switch to the chosen app now. Reopen the overlay after capture to review.')
      timer.current = setTimeout(() => { void capture(request) }, 4000)
    }}>Capture in 4 seconds</button>
    <p role="status">{status}</p>
    <div className="visual-frame" hidden={!ready}>
      <canvas ref={canvas} aria-label="Local window preview" onPointerDown={event => {
        event.currentTarget.setPointerCapture(event.pointerId); start.current = point(event); setBox(null)
      }} onPointerCancel={() => { start.current = null; setBox(null) }} onPointerMove={event => {
        if (!start.current) return
        const [x,y] = start.current, [right,bottom] = point(event)
        const width = Math.abs(right-x), height = Math.abs(bottom-y)
        setBox(width && height ? [Math.min(x,right), Math.min(y,bottom), width,height] : null)
      }} onPointerUp={() => { start.current = null }} />
      {box && canvas.current && <div className="visual-box" style={{ left: box[0]/canvas.current.width*100+'%', top: box[1]/canvas.current.height*100+'%', width: box[2]/canvas.current.width*100+'%', height: box[3]/canvas.current.height*100+'%' }} />}
    </div>
    {ready && <>
      <button disabled={!box} onClick={() => apply(true)}>Crop</button>
      <button disabled={!box} onClick={() => apply(false)}>Black out</button>
      <button disabled={!box} onClick={() => setBox(null)}>Clear selection</button>
      <button disabled={!!box} onClick={() => { void copy() }}>Copy reviewed image</button>
    </>}
    {(busy || ready) && <button onClick={cancel}>Cancel</button>}
  </section>
}
