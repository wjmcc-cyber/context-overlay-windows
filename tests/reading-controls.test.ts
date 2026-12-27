import { test } from 'node:test'
import assert from 'node:assert/strict'
import { normalizeChatZoom, readingAction } from '../src/main/reading-controls.ts'
import { parseWindowState } from '../src/main/window-state.ts'

const key = { type: 'keyDown', key: 'F6', control: false, alt: false, meta: false, shift: false, isAutoRepeat: false, isComposing: false }
test('local reading controls preserve ordinary typing, composition and unrelated shortcuts', () => {
  assert.equal(readingAction(key, false), 'settings')
  assert.equal(readingAction(key, true), 'chat')
  for (const modifier of ['isComposing', 'isAutoRepeat', 'shift', 'control', 'alt', 'meta']) {
    assert.equal(readingAction({ ...key, [modifier]: true }, false), null)
  }
  for (const input of ['+', '=', '-', ',', '0', 'Escape']) assert.equal(readingAction({ ...key, key: input }, true), null)
  const ctrl = { ...key, control: true }
  assert.equal(readingAction({ ...ctrl, key: ',' }, false), 'settings')
  assert.equal(readingAction({ ...ctrl, key: '+', shift: true }, false), 'larger')
  assert.equal(readingAction({ ...ctrl, key: '-' }, true), 'smaller')
  assert.equal(readingAction({ ...ctrl, key: '0' }, true), 'reset')
  assert.equal(readingAction({ ...ctrl, key: '0', type: 'keyUp' }, true), null)
  assert.equal(readingAction({ ...ctrl, key: '=', alt: true }, true), null)
})

test('zoom migration preserves other window preferences and constrains IPC', () => {
  const saved = { version: 1, maximized: false, alwaysOnTop: true, opacity: 0.72 }
  assert.equal(parseWindowState(saved).chatZoom, 100)
  assert.equal(parseWindowState({ ...saved, chatZoom: 'bad' }).opacity, 0.72)
  assert.equal(parseWindowState({ ...saved, chatZoom: 130 }).chatZoom, 130)
  assert.equal(normalizeChatZoom(500), 200)
  assert.equal(normalizeChatZoom(35), 75)
  for (const invalid of [null, {}, '100', Infinity, NaN]) assert.throws(() => normalizeChatZoom(invalid))
})
