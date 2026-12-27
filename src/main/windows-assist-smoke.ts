import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { dirname, join } from 'node:path'
import { readFile, writeFile } from 'node:fs/promises'
import type { OverlayWindow } from './overlay.ts'
import { dialog, shell } from 'electron'

async function until(check: () => Promise<boolean> | boolean, label: string): Promise<void> {
  const deadline = Date.now() + 20_000
  while (!await check()) {
    if (Date.now() > deadline) throw new Error(`Windows reading smoke timed out: ${label}`)
    await new Promise(resolve => setTimeout(resolve, 100))
  }
}

export async function checkWindowsReading(overlay: OverlayWindow): Promise<void> {
  const fixture = process.argv.find(arg => arg.startsWith('--smoke-windows-fixture='))?.slice('--smoke-windows-fixture='.length)
  assert.ok(fixture)
  const remote = overlay.provider.view.webContents
  await until(() => overlay.provider.getState().status === 'ready', 'provider ready')
  await remote.executeJavaScript(`(() => {
    const form=document.createElement('form'); form.innerHTML='<div id="prompt-textarea" contenteditable="true"></div><button type="button" data-testid="send-button">Send</button>';
    document.body.append(form); window.__windowsQuestions=[];
    form.querySelector('button').addEventListener('click',()=>{const editor=form.querySelector('[contenteditable]');window.__windowsQuestions.push(editor.innerText);editor.innerHTML=''});
  })()`)
  assert.equal(overlay.windowsAssist.state().enabled, false)
  const options = { enabled: true, ocr: true, apps: [{ name: 'Synthetic Windows fixture', path: fixture }] }
  const local = overlay.window.webContents
  assert.equal(await local.executeJavaScript("window.contextOverlay.setWindowsAssist('true').then(()=>false,()=>true)"), true)
  overlay.setSettingsOpen(true)
  const previous = dialog.showOpenDialog
  try {
    dialog.showOpenDialog = (async () => ({ canceled: true, filePaths: [] })) as typeof dialog.showOpenDialog
    assert.equal(await local.executeJavaScript('window.contextOverlay.allowWindowsAppFile()'), false)
    assert.equal(overlay.windowsAssist.saved().apps.length, 0, 'cancel does not grant access or enable modes')
    const shortcut = join(dirname(fixture), 'closed-app.lnk')
    assert.equal(shell.writeShortcutLink(shortcut, { target: fixture }), true)
    dialog.showOpenDialog = (async () => ({ canceled: false, filePaths: [shortcut] })) as typeof dialog.showOpenDialog
    await local.executeJavaScript("document.querySelector('#windows-app-browse').click()")
    await until(() => overlay.windowsAssist.state().enabled, 'closed-app picker automatically enables reading')
    assert.equal(overlay.windowsAssist.saved().ocr, true)
    assert.equal(overlay.windowsAssist.saved().apps[0].path.toLowerCase(), fixture.toLowerCase(), 'shortcut grants its executable without launching it')
    await until(async () => await local.executeJavaScript("document.querySelector('#windows-app-browse').disabled") === false, 'file picker operation completes')
    dialog.showOpenDialog = (async () => ({ canceled: false, filePaths: [fixture] })) as typeof dialog.showOpenDialog
    assert.equal(await local.executeJavaScript('window.contextOverlay.allowWindowsAppFile()'), true)
    assert.equal(overlay.windowsAssist.saved().apps.length, 1, 'choosing same executable does not duplicate permission')
    const persisted = JSON.parse(await readFile(join(dirname(fixture), 'window.json'), 'utf8'))
    assert.equal(persisted.windowsAssist.enabled, true)
    assert.equal(persisted.windowsAssist.ocr, true)
  } finally { dialog.showOpenDialog = previous }
  await until(() => overlay.windowsAssist.state().running, 'native helper ready')
  if (process.argv.includes('--smoke-windows-setup-only')) {
    assert.equal(overlay.windowsAssist.state().ocrShortcut, 'Ctrl+Alt+Shift+F11')
    assert.equal(overlay.windowsAssist.state().activeApp, null, 'closed app has not been launched by granting permission')
    overlay.windowsAssist.stop()
    console.log('Closed-app setup passed: real settings button/IPC, executable and shortcut picker callbacks, cancellation, duplicate protection, both modes enabled, saved permission, helper readiness and test shortcut registration. Target app remained closed.')
    return
  }
  overlay.window.show(); overlay.window.focus()
  await until(() => overlay.window.isFocused(), 'test parent has foreground focus before launching fixture')
  const child = spawn(fixture, [dirname(fixture)], { stdio: 'ignore' })
  const count = (): Promise<number> => remote.executeJavaScript('window.__windowsQuestions.length')
  try {
    try { await until(async () => await count() === 1, 'real UI Automation selection automatically submits') }
    catch { const state=overlay.windowsAssist.state(); const focus=await readFile(join(dirname(fixture),'fixture-focus.txt'),'utf8').catch(()=>'unknown'); throw new Error(`Windows fixture selection failed: focus=${focus}; active=${state.activeApp}; running=${state.running}; status=${state.status}; error=${state.error}`) }
    assert.ok(String(await remote.executeJavaScript('window.__windowsQuestions[0]')).includes('What is 2 plus 2?'))
    await until(async () => await readFile(join(dirname(fixture), 'fixture-focus.txt'), 'utf8') === 'focused', 'selection submission preserves native app focus')
    const apps: { path: string }[] = await local.executeJavaScript('window.contextOverlay.listWindowsApps()')
    assert.ok(apps.some(app => app.path.toLowerCase() === fixture.toLowerCase()), 'picker lists the open native fixture')
    await writeFile(join(dirname(fixture), 'fixture-command.txt'), 'password')
    await new Promise(resolve => setTimeout(resolve, 1400))
    assert.equal(await count(), 1, 'password selection is excluded')
    await writeFile(join(dirname(fixture), 'fixture-command.txt'), 'selection')
    await until(async () => await count() === 2, 'second native selection submits')
    await writeFile(join(dirname(fixture), 'fixture-command.txt'), 'clear')
    await new Promise(resolve => setTimeout(resolve, 400))
    assert.equal(overlay.windowsAssist.state().ocrShortcut, 'Ctrl+Alt+Shift+F11', 'test shortcut does not collide with a running personal overlay')
    await assert.rejects(overlay.windowsAssist.previewWindow('C:\\Other\\unapproved.exe'))
    const png = await overlay.windowsAssist.previewWindow(fixture)
    assert.ok(png.startsWith('data:image/png;base64,iVBORw0KGgo'))
    assert.equal(await count(), 2, 'preview never submits content')
    overlay.setSettingsOpen(true)
    await until(async () => await local.executeJavaScript("Boolean(document.querySelector('.visual-frame canvas'))"), 'preview controls mounted')
    await local.executeJavaScript(`(() => {
      const panel=document.querySelector('.visual-frame').parentElement;
      const select=panel.querySelector('select'); select.selectedIndex=1; select.dispatchEvent(new Event('change',{bubbles:true}));
    })()`)
    await until(async () => await local.executeJavaScript("!document.querySelector('.visual-frame').parentElement.querySelector('button').disabled"), 'allowed preview target')
    await local.executeJavaScript("document.querySelector('.visual-frame').parentElement.querySelector('button').click()")
    await until(async () => await local.executeJavaScript("!document.querySelector('.visual-frame').hidden"), 'real preview rendered')
    await local.executeJavaScript(`(() => {
      const frame=document.querySelector('.visual-frame'), canvas=frame.querySelector('canvas');
      canvas.setPointerCapture=()=>{};
      window.__mark=()=>{const rect=canvas.getBoundingClientRect();
        for (const [type,fraction] of [['pointerdown',0.1],['pointermove',0.6],['pointerup',0.6]]) {
          canvas.dispatchEvent(new PointerEvent(type,{bubbles:true,clientX:rect.left+rect.width*fraction,clientY:rect.top+rect.height*fraction}));
        }
      };
      window.__edit=name=>Array.from(frame.parentElement.querySelectorAll('button')).find(button=>button.textContent===name).click();
      window.__width=canvas.width; window.__mark();
    })()`)
    await until(async () => await local.executeJavaScript("!!document.querySelector('.visual-box')"), 'rectangle drawn')
    await local.executeJavaScript("window.__edit('Black out')")
    assert.deepEqual(await local.executeJavaScript("(() => {const c=document.querySelector('canvas');return Array.from(c.getContext('2d').getImageData(c.width/3,c.height/3,1,1).data)})()"), [0,0,0,255])
    await local.executeJavaScript('window.__mark()')
    await until(async () => await local.executeJavaScript("!!document.querySelector('.visual-box')"), 'crop rectangle drawn')
    await local.executeJavaScript("window.__edit('Crop')")
    assert.ok(await local.executeJavaScript("document.querySelector('canvas').width < window.__width"))
    await local.executeJavaScript("window.__edit('Cancel')")
    assert.equal(await local.executeJavaScript("document.querySelector('canvas').width"), 0)
    assert.equal(await count(), 2, 'local edits and cancellation never submit')
    overlay.setSettingsOpen(false)
    await overlay.windowsAssist.readScreen()
    assert.equal(await count(), 3, overlay.windowsAssist.state().error || 'real local Windows OCR automatically submits')
    const question = String(await remote.executeJavaScript('window.__windowsQuestions[2]'))
    assert.ok(question.includes('recognized locally from the active app window'))
    assert.equal(question.includes('SYNTHETIC-PASSWORD-MUST-NOT-BE-SENT'), false)
    await until(async () => await readFile(join(dirname(fixture), 'fixture-focus.txt'), 'utf8') === 'focused', 'OCR submission preserves native app focus')
    await local.executeJavaScript(`window.contextOverlay.setWindowsAssist(${JSON.stringify({ ...options, enabled: false })})`)
    assert.equal(overlay.windowsAssist.state().running, false)
    assert.equal(overlay.windowsAssist.state().ocrShortcut, null)
    await overlay.windowsAssist.readScreen()
    assert.equal(await count(), 3, 'disabled mode cannot capture or send')
    console.log('Windows reading passed: real native selection, app picker metadata, password exclusion, local active-window OCR, automatic submission and disable/shortcut cleanup. Synthetic content only.')
  } finally {
    overlay.windowsAssist.stop()
    child.kill()
  }
}
