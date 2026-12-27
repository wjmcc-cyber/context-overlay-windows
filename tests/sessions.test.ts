import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { emptySession, prepareSession, searchSessions, validateSession } from '../src/shared/sessions.ts'
import { WorkspaceStore } from '../src/main/workspace-store.ts'
import { parseWorkspaceDocument, parseWorkspaceEdit, newWorkspace } from '../src/main/workspace-policy.ts'
import { buildContext } from '../src/main/context-builder.ts'

const draft = { ...emptySession, title: 'Planning', notes: 'Meeting decisions', excerpt: 'Agreed on a date.', consent: true, screenshot: 'Chart.png' }

test('review actions require consent and bounded material, without adding hidden context', () => {
  assert.throws(() => prepareSession({ ...draft, consent: false }, 'study', ''))
  assert.throws(() => prepareSession({ ...emptySession, notes: 'Meeting' }, 'meeting', ''))
  assert.throws(() => prepareSession(draft, 'question', '  '))
  assert.throws(() => prepareSession(draft, 'constructor', ''))
  assert.throws(() => prepareSession({ ...draft, notes: 'A'.repeat(8000), excerpt: 'B'.repeat(12000) }, 'study', ''), /16,000/)
  assert.throws(() => validateSession({ ...draft, audio: 'extra' }))
  assert.throws(() => parseWorkspaceEdit({ sessions: [] }))
  for (const task of ['study', 'meeting', 'followup', 'question']) {
    const prompt = prepareSession(draft, task, 'Which date?')
    assert.ok(prompt.includes(draft.excerpt) && prompt.includes(draft.notes) && prompt.includes('Chart.png'))
    assert.equal(prompt.includes('Which date?'), task === 'question')
    assert.equal(prompt.includes('Planning'), false)
  }
})

test('local history survives restart, stays isolated from automatic context and supports individual deletion', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'workspace-session-'))
  try {
    const store = new WorkspaceStore(directory)
    await store.load()
    const id = store.getState().data.selectedId
    assert.equal(store.getState().data.workspaces[0].sessions, undefined)
    const first = store.saveSession(id, draft).data.workspaces[0].sessions![0]
    store.saveSession(id, { ...emptySession, title: 'Second', notes: 'Other note' })
    store.create('Other workspace')
    assert.throws(() => store.saveSession(id, draft))
    assert.throws(() => store.deleteSession(id, first.id))
    await store.flush()
    const fresh = new WorkspaceStore(directory)
    await fresh.load()
    const workspace = fresh.select(id).data.workspaces[0]
    assert.equal(workspace.sessions?.length, 2)
    assert.equal(searchSessions(workspace.sessions!, 'PLANNING')[0].id, first.id)
    assert.equal(searchSessions(workspace.sessions!, 'chart.png').length, 1)
    assert.equal(searchSessions(workspace.sessions!, 'Agreed').length, 0)
    assert.equal(buildContext(workspace, []).text.includes(draft.excerpt), false)
    fresh.deleteSession(id, first.id)
    await fresh.flush()
    const restored = new WorkspaceStore(directory)
    await restored.load()
    assert.deepEqual(restored.getState().data.workspaces[0].sessions?.map(item => item.title), ['Second'])
  } finally { await rm(directory, { recursive: true, force: true }) }
})

test('invalid history fails validation without accepting extra content or duplicate IDs', () => {
  const workspace = newWorkspace('Example')
  const entry = { ...draft, id: workspace.id, createdAt: Date.now() }
  for (const sessions of [[entry, entry], [{ ...entry, createdAt: -1 }], [{ ...entry, consent: false }], [{ ...entry, imageData: 'invalid' }], Array(101).fill(entry)]) {
    assert.throws(() => parseWorkspaceDocument({ version: 1, selectedId: workspace.id, workspaces: [{ ...workspace, sessions }] }))
  }
})
