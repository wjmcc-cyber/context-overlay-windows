import React, { useEffect, useRef, useState } from 'react'
import type { Workspace, WorkspaceState } from '../../shared/workspaces'
import { emptySession, prepareSession, searchSessions } from '../../shared/sessions'
import type { LocalSession, SessionDraft, sessionTasks } from '../../shared/sessions'

interface Props {
  workspace: Workspace
  receive: (state: WorkspaceState) => void
  disabled: boolean
  excerpt: string
  consume: () => void
}

export function SessionPanel({ workspace, receive, disabled, excerpt, consume }: Props): React.JSX.Element {
  const panel = useRef<HTMLDetailsElement>(null)
  useEffect(() => {
    if (excerpt && panel.current) {
      panel.current.open = true
      panel.current.scrollIntoView({ block: 'nearest' })
    }
  }, [excerpt])
  const [draft, setDraft] = useState<SessionDraft>(emptySession)
  const [filter, setFilter] = useState('')
  const [task, setTask] = useState<keyof typeof sessionTasks>('study')
  const [question, setQuestion] = useState('')
  const [preview, setPreview] = useState('')
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  const [remove, setRemove] = useState('')
  const [loaded, setLoaded] = useState('')
  const entries = searchSessions(workspace.sessions || [], filter)
  const images = workspace.attachments.filter(file => file.mediaType.startsWith('image/'))
  function reset(): void { setPreview(''); setStatus(''); setRemove('') }
  function edit(change: Partial<SessionDraft>): void { reset(); setDraft(current => ({ ...current, ...change })) }
  function clear(): void { reset(); setDraft(emptySession); setQuestion(''); setLoaded(''); consume() }
  function review(item: LocalSession): void {
    if ((draft.notes || draft.excerpt || draft.title || draft.screenshot || question || preview) &&
      !window.confirm('Replace the current unsaved session draft with this saved entry?')) return
    reset(); setQuestion(''); setLoaded(item.id)
    setDraft({ title: item.title, notes: item.notes, excerpt: item.excerpt, screenshot: item.screenshot, consent: false })
  }
  async function saveOrRemove(key?: string): Promise<void> {
    setBusy(true); setStatus('')
    try {
      const api = window.contextOverlay
      const next = key ? await api.deleteSession(workspace.id, key) : await api.saveSession(workspace.id, draft)
      receive(next)
      if (key && key === loaded) clear()
      setRemove('')
      const saved = await api.saveWorkspaces()
      receive(saved)
      if (saved.error || saved.saving) throw new Error()
      setStatus(key ? 'Local entry deleted.' : 'Saved to local history. Nothing was sent.')
    } catch { setStatus('Could not confirm storage. Check the list and workspace warning before retrying. Keep up to 100 entries per workspace.') }
    finally { setBusy(false) }
  }
  return <details id="jump-Sessions" tabIndex={-1} className="workspace-panel session-notes" ref={panel}>
    <summary>Session notes · {workspace.name}</summary>
    <p>Drafts stay in memory until you switch workspaces or quit. Save a local entry to keep it across restarts. ChatGPT history is separate.</p>
    <fieldset disabled={busy}>
      <legend>Review local material</legend>
      <label>Title for local history<input type="text" maxLength={100} value={draft.title} onChange={e => edit({ title: e.currentTarget.value })} /></label>
      <label>Session notes<textarea rows={4} maxLength={8000} value={draft.notes} onChange={e => edit({ notes: e.currentTarget.value })} /></label>
      {excerpt && <div><p>Reviewed selection from Audio notes · {excerpt.length} characters</p>
        <button disabled={draft.excerpt.length + excerpt.length + (draft.excerpt ? 2 : 0) > 12000} onClick={() => {
          edit({ excerpt: [draft.excerpt, excerpt].filter(Boolean).join('\n\n'), consent: false }); consume()
        }}>Append excerpt</button><button onClick={consume}>Discard selection</button></div>}
      <label>Reviewed transcript excerpt<textarea rows={4} maxLength={12000} value={draft.excerpt}
        onChange={e => edit({ excerpt: e.currentTarget.value, consent: false })} /></label>
      <label className="workspace-check"><input type="checkbox" checked={draft.consent} onChange={e => edit({ consent: e.currentTarget.checked })} />I reviewed this material and have consent to use the meeting or transcript.</label>
      <label>Screenshot reference (text only)<input type="text" maxLength={255} list="session-images" placeholder="Image name or description" value={draft.screenshot} onChange={e => edit({ screenshot: e.currentTarget.value })} /></label>
      <datalist id="session-images">{images.map(file => <option key={file.id} value={file.name} />)}</datalist>
      <p>Only the text above goes into the prompt. Attach any reviewed image manually. Entries are saved as plain text in local workspace storage until you delete the entry or workspace and are excluded from automatic chat loading.</p>
      <button disabled={disabled || !draft.title.trim() || !!draft.excerpt.trim() && !draft.consent} onClick={() => { void saveOrRemove() }}>Save local entry</button>
      <button onClick={clear}>Clear draft</button>
      <h3>Prepare a question</h3>
      <select aria-label="Session task" value={task} onChange={e => { reset(); setTask(e.currentTarget.value as keyof typeof sessionTasks) }}>
        <option value="study">Study guide</option><option value="meeting">Meeting summary</option>
        <option value="followup">Follow-up notes</option><option value="question">Ask a question</option>
      </select>
      {task === 'question' && <label>Question<textarea rows={2} maxLength={1500} value={question} onChange={e => { reset(); setQuestion(e.currentTarget.value) }} /></label>}
      <button onClick={() => {
        reset()
        try { setPreview(prepareSession(draft, task, question)) }
        catch (error) { setStatus(error instanceof Error ? error.message : 'Check your material.') }
      }}>Review prompt</button>
      {preview && <>
        <label>Exact text to copy · {preview.length.toLocaleString()} / 16,000<textarea rows={7} readOnly value={preview} /></label>
        <button onClick={() => { void window.contextOverlay.copyTranscript(preview).then(() => setStatus('Copied to Windows clipboard. Paste into ChatGPT, review and send manually.')).catch(() => setStatus('Copy failed. Select the reviewed prompt and use Ctrl+C.')) }}>Copy reviewed prompt</button>
      </>}
      <p role="status">{status}</p>
      <h3>Local history · {workspace.sessions?.length || 0}</h3>
      <label>Search title, date or image reference<input type="search" value={filter} onChange={e => setFilter(e.currentTarget.value)} /></label>
      {!entries.length && <p>{filter ? 'No matching entries.' : 'No sessions saved yet.'}</p>}
      {entries.map(item => <article key={item.id}>
        <strong>{item.title}</strong><p>{new Date(item.createdAt).toISOString().slice(0,10)} UTC · {item.excerpt ? 'Transcript excerpt' : 'Notes'} {item.screenshot && ' · ' + item.screenshot}</p>
        <button onClick={() => review(item)}>Review</button>
        {remove === item.id ? <>
          <button disabled={disabled} onClick={() => { void saveOrRemove(item.id) }}>Confirm deletion</button>
          <button onClick={() => setRemove('')}>Cancel</button>
        </> : <button disabled={disabled} onClick={() => setRemove(item.id)}>Delete</button>}
      </article>)}
    </fieldset>
  </details>
}
